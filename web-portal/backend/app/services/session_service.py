from uuid import UUID, uuid4
from sqlalchemy import func
from sqlalchemy.orm import Session
from datetime import datetime, timedelta, timezone
from typing import Callable, Optional, Any, TypeVar
import io
import os
import re
import shlex
import sky
import time
from sky.exceptions import ApiServerConnectionError, ClusterDoesNotExist
from sky.skylet.autostop_lib import AutostopWaitFor

from app.adapters.ecr_adapter import get_ecr_token
from app.configs.settings import settings
from app.services.kubernetes_service import get_kubernetes_service
from app.services.warm_pod_service import (DIRECT_POD_PREFIX, LAB_LABEL, WARM_POD_PREFIX, WarmPodService,
                                           build_lab_pod, direct_pod_name, is_ready, pod_problem,
                                           warm_endpoints)

from app.models.session import Session as SessionModel, SessionStatus, SessionEndReason, ServiceType
from app.models.class_slot import ClassSlot, ClassSlotStatus
from app.services import admin_billing_service, admin_log_service
from app.services import lab_gateway_service as lab_gateway
from app.models.user import User
from app.models.lab import Lab, LabStatus, RunTarget
from app.models.lab_image import ImageStatus, LabImage
from app.models.enrollment import Enrollment, RoleInCourse
from app.repositories.session_repository import SessionRepository
from app.repositories.lab_repository import LabRepository
from app.repositories.lab_image_repository import LabImageRepository
from app.exceptions.domain import (
    SessionNotFoundError,
    UserNotFoundError,
    LabNotFoundError,
    LabImageNotFoundError,
    LabImageMissingError,
    SessionAlreadyExistsError,
    ClusterOperationError,
    ForbiddenError,
    CloudBurstDisabledError,
    LabImageNotReadyError,
)
from app.utils.aws_instance import pick_instance
from app.utils.logger import logger

# session ที่ PENDING นานกว่านี้ถือว่าค้าง (launch จริง: K3s ~5 นาที, AWS ~2.5 นาที)
PENDING_TIMEOUT = timedelta(minutes=20)

# รอ job ของ lab ผ่าน setup จนเป็น RUNNING (AWS: docker login + pull ~10 วินาที + รอ app พร้อม ≤ AWS_LAB_READY_TIMEOUT)
JOB_START_TIMEOUT = timedelta(minutes=10)
JOB_POLL_SECONDS = 5
JOB_STARTING_STATUSES = {None, "INIT", "PENDING", "SETTING_UP"}

# ชื่อ container ของ lab บน VM ของ AWS (เครื่องละ 1 lab)
AWS_LAB_CONTAINER = "lab"
# เพดาน process + thread ของ container เท่ากับ k3s_pod_max_pids ของห้องแลป (ansible/roles/k3s-agent/defaults)
# fork bomb ใน lab ต้องไม่ทำให้ agent ของ SkyPilot บน VM ค้าง ไม่งั้น autostop ไม่ทำงานแล้ว EC2 คิดเงินต่อ
AWS_LAB_PIDS_LIMIT = 4096


def _aws_wait_ready_script(ports: list, timeout_seconds: int) -> str:
    """bash ท้าย setup ของ AWS: รอจนทุก port ของ lab รับ TCP ได้ (docs/LAB_IMAGE_UPLOAD.md P2-5)

    - ต่อที่ IP ของ container ไม่ใช่ 127.0.0.1:<port> ของ VM เพราะ docker-proxy รับ TCP บน host port
      ได้ทันทีแม้ app ข้างในยังไม่ฟัง เช็ก localhost จึงผ่านตลอด
    - container ตายระหว่างรอ = ล้มทันที (ไม่ต้องรอจนหมดเวลา) พร้อมพิมพ์ log ท้าย ๆ ของ container
      ลง log ของ setup (create_session เก็บท้าย log ไว้ก่อนลบเครื่อง ดู FAILED_LOG_TAIL_LINES)
    - ไม่มี port = เช็กแค่ว่า container ยังไม่ตายใน 3 วินาทีแรก (คำสั่งที่จบเองจะถูกจับได้ตรงนี้)
    exit 1 = setup ล้ม -> job เป็น FAILED_SETUP -> _wait_job_running raise -> session FAILED + ลบเครื่อง
    """
    name = AWS_LAB_CONTAINER
    port_list = " ".join(str(int(p)) for p in ports)
    # template ของ docker inspect ({{.State.Running}}) ใน f-string ต้องเขียนเป็น {{{{ }}}}
    return (
        "# ---- wait for the lab to be ready\n"
        "vlab_fail() {\n"
        '  echo "vlab: $1" >&2\n'
        f"  sudo docker logs --tail 50 {name} >&2 2>&1 || true\n"
        "  exit 1\n"
        "}\n"
        "vlab_running() {\n"
        f"  [ \"$(sudo docker inspect -f '{{{{.State.Running}}}}' {name} 2>/dev/null)\" = true ]\n"
        "}\n"
        f"vlab_ip=$(sudo docker inspect -f '{{{{range .NetworkSettings.Networks}}}}{{{{.IPAddress}}}}{{{{end}}}}' {name})\n"
        f"vlab_deadline=$((SECONDS + {int(timeout_seconds)}))\n"
        f"for vlab_port in {port_list}; do\n"
        "  until timeout 1 bash -c \"</dev/tcp/$vlab_ip/$vlab_port\" 2>/dev/null; do\n"
        '    vlab_running || vlab_fail "lab container exited before port $vlab_port was ready"\n'
        f'    [ "$SECONDS" -lt "$vlab_deadline" ] || vlab_fail "port $vlab_port not ready after {int(timeout_seconds)}s"\n'
        "    sleep 2\n"
        "  done\n"
        '  echo "vlab: port $vlab_port ready"\n'
        "done\n"
        "sleep 3\n"
        'vlab_running || vlab_fail "lab container exited right after start"\n'
    )

# ตอน launch พัง เก็บท้าย log ของ job ไว้ก่อนลบ cluster (ลบแล้ว sky logs ดูไม่ได้อีก)
FAILED_LOG_TAIL_LINES = 50

# pod ตรง / รอ warm pod: เช็กสถานะ pod ทุกกี่วินาที
POD_POLL_SECONDS = 2

# SDK ของ SkyPilot บางครั้งโยน ApiServerConnectionError ทันที (0 วินาที) ทั้งที่ API server ยังดีอยู่
# เทสบน VM 2026-11-01: เรียก sky.status ทุก 5 วินาที พัง 4/24 ครั้ง ขณะที่ curl /api/health ผ่าน 60/60
# และ server ไม่เห็น request ที่พังเลย
# ต้นเหตุ: ก่อนทุก request SDK เช็ก /api/health และ cache ผลไว้ 5 วินาที (sky/server/common.py
# get_api_server_status_response, TTLCache ttl=5) — cache ผลที่ "ต่อไม่ได้" ด้วย health check พลาดครั้งเดียว
# (connection keep-alive ที่ server ปิดไปแล้ว) ทุก request ใน 5 วินาทีถัดไปจึงพังทันที ลองใหม่เร็ว ๆ ก็โดน cache เดิม
# ถ้าไม่ลองใหม่: launch สำเร็จแต่ job_status พัง → ตั้ง FAILED แล้ว sky.down ก็พังอีก → EC2 ค้างจน autostop
SKY_RETRY_ATTEMPTS = 3
SKY_RETRY_SECONDS = 1
# ล้าง cache ของ SDK ไม่ได้ (SDK เวอร์ชันอื่นเปลี่ยนชื่อ) → รอให้ cache หมดอายุเองแทน
SKY_HEALTH_CACHE_SECONDS = 5
# reconciler ตามลบเครื่องของ session ที่ FAILED ย้อนหลังกี่ชั่วโมง (เครื่องที่เก่ากว่า autostop ลบไปแล้ว)
LEAK_LOOKBACK = timedelta(hours=2)

T = TypeVar("T")


def _forget_failed_health_check() -> bool:
    """ล้าง cache ผล /api/health ของ SDK (ฟังก์ชันภายในของ SkyPilot 0.12) คืน False ถ้าทำไม่ได้"""
    try:
        from sky.server import common as sky_server_common
        sky_server_common.get_api_server_status_response.cache_clear()
        return True
    except Exception:
        return False


def sky_call(fn: Callable[[], T]) -> T:
    """เรียก SkyPilot (เช่น lambda: sky.get(sky.down(name))) ลองใหม่เมื่อต่อ API server ไม่ได้ชั่วคราว

    ไม่ใช้กับ sky.launch — ถ้า request ไปถึง server แล้วแต่ตอบกลับไม่ถึง การลองใหม่จะ launch ซ้ำ
    """
    for attempt in range(1, SKY_RETRY_ATTEMPTS + 1):
        try:
            return fn()
        except ApiServerConnectionError as e:
            if attempt == SKY_RETRY_ATTEMPTS:
                raise
            cleared = _forget_failed_health_check()
            logger.warning(f"[sky] cannot reach API server (attempt {attempt}/{SKY_RETRY_ATTEMPTS}), "
                           f"retrying{'' if cleared else ' after health cache expires'}: {e}")
            time.sleep(SKY_RETRY_SECONDS if cleared else SKY_HEALTH_CACHE_SECONDS + 1)
    raise AssertionError("unreachable")


def get_warm_pod_service() -> WarmPodService:
    # แยกเป็นฟังก์ชันให้เทสแทนด้วย FakeK8s ได้
    return WarmPodService(get_kubernetes_service())


def resolve_run_target(client_node: Optional[tuple[str, str]]) -> RunTarget:
    """กฎเดียวทุก lab (docs/archive/LAB_DIRECT_POD.md): กดจากเครื่องแลป → KUBERNETES, ที่อื่น / เช็กไม่ได้ → AWS

    client_node = ผลของ _client_node (None = ไม่ใช่เครื่องแลป หรือเช็กไม่ได้) ไม่ดู labs.run_target แล้ว
    """
    if client_node is not None:
        return RunTarget.KUBERNETES
    target = getattr(settings, "DEFAULT_RUN_TARGET", "aws")
    try:
        return RunTarget(target.lower())
    except ValueError:
        return RunTarget.AWS


def _is_pod_session(session) -> bool:
    """session ที่ได้ pod ของเราเอง (warm pod / pod ตรง) ไม่มี cluster ของ SkyPilot — ลบ / ดูแลด้วย k8s API

    แยกจาก seed ที่มี k8s_pod_name แต่ไม่มี pod จริง ด้วย prefix ของชื่อ pod
    """
    return not session.sky_cluster_name and (session.k8s_pod_name or "").startswith(
        (WARM_POD_PREFIX, DIRECT_POD_PREFIX))


class SessionService:
    """Service สำหรับ business logic ของ Session"""

    def __init__(
        self,
        db: Session,
        session_repository: SessionRepository,
        lab_repository: LabRepository,
        lab_image_repository: LabImageRepository,
    ):
        self.db = db
        self.session_repository = session_repository
        self.lab_repository = lab_repository
        self.lab_image_repository = lab_image_repository

    def get_all_sessions(
        self, user_id: Optional[UUID] = None, status: Optional[SessionStatus] = None
    ) -> list[SessionModel]:
        """ดึง sessions ทั้งหมด"""
        return self.session_repository.get_all(user_id=user_id, status=status)

    def get_session_by_id(self, session_id: UUID) -> SessionModel:
        """ดึง session ตาม ID"""
        session = self.session_repository.get_by_id(session_id)
        if not session:
            raise SessionNotFoundError(f"Session with id {session_id} not found")
        return session


    def create_fastapi_task(
        self,
        lab_image: LabImage,
        app_name: str,
        env: str = "production",
        run_target: RunTarget = RunTarget.KUBERNETES,
        pin_node: Optional[str] = None,
        autostop_minutes: Optional[int] = None,
        gateway_token: Optional[str] = None,
    ) -> dict:
        """สร้าง SkyPilot task config (dict) จาก LabImage ตาม run_target ของ lab

        pin_node = ชื่อ node ที่ต้องให้ pod ลง (K3s เท่านั้น ดู LAB_ISOLATION_ENABLED)
        autostop_minutes = อายุเครื่องแทน lifespan_minutes (AWS เท่านั้น — เครื่องที่ prelaunch เปิดรอไว้)
        gateway_token = token ของ lab gateway (AWS เท่านั้น) ใส่ env ลิงก์ public เข้า container

        คืนเป็น dict แล้วส่งเข้า sky.Task.from_yaml_config ตรง ๆ แทนการต่อ YAML ด้วย
        f-string แบบเดิม ซึ่งพังเมื่อค่า env มี ':' หรือ '#' และเมื่อ entrypoint มีหลายบรรทัด
        """
        if run_target == RunTarget.AWS:
            return self._build_aws_task(lab_image, app_name, env, autostop_minutes, gateway_token)
        # K3s ไม่ผ่าน gateway (เปิดจากเครื่องแลปผ่าน localhost) ไม่ส่ง token ต่อ
        return self._build_k8s_task(lab_image, app_name, env, pin_node)

    def _lab_envs(self, lab_image: LabImage, env: str) -> dict[str, str]:
        envs = {k: str(v) for k, v in (lab_image.env_vars or {}).items()}
        envs["APP_ENV"] = env
        return envs

    def _autostop(self, lab_image: LabImage, minutes: Optional[int] = None) -> dict:
        # wait_for: none = ลบ cluster เมื่อครบ idle_minutes โดยไม่รอ job หรือ SSH
        # lifespan_minutes จึงเป็นอายุสูงสุดของ lab ไม่ใช่เวลานับหลังเลิกใช้
        return {
            "idle_minutes": minutes or lab_image.lifespan_minutes or 60,
            "down": True,
            "wait_for": "none",
        }

    def _build_k8s_task(self, lab_image: LabImage, app_name: str, env: str,
                        pin_node: Optional[str] = None) -> dict:
        """K3s on-prem: SkyPilot รัน image เป็น pod ตรง ๆ (container mode)

        pin_node: บังคับ pod ลงเครื่องที่กด Start และติด label vlab/lab ให้ NetworkPolicy
        vlab-lab-isolation ปิดขาเข้าจากเครื่องอื่น (kubernetes.pod_config เป็น override ที่ task ตั้งได้)
        """
        docker_registry_host = os.getenv("DOCKER_REGISTRY_HOST") or settings.DOCKER_REGISTRY_HOST or "100.127.74.48:5001"
        resources_req = lab_image.get_skypilot_resources()

        resources: dict[str, Any] = {
            "infra": "kubernetes",
            "cpus": resources_req["cpus"],
            "memory": resources_req["memory"],
            "disk_size": resources_req.get("disk_size", 50),
            "image_id": f"docker:{docker_registry_host}/{lab_image.full_image_name}",
            "autostop": self._autostop(lab_image),
        }
        if resources_req.get("ports"):
            resources["ports"] = resources_req["ports"]

        task: dict[str, Any] = {
            "name": app_name,
            "resources": resources,
            "envs": self._lab_envs(lab_image, env),
            "run": lab_image.entrypoint_script or "/bin/bash /run.sh",
        }
        if lab_image.workdir:
            task["workdir"] = lab_image.workdir
        if pin_node:
            task["config"] = {"kubernetes": {"pod_config": {
                "metadata": {"labels": {LAB_LABEL: "true"}},
                "spec": {"nodeSelector": {"kubernetes.io/hostname": pin_node}},
            }}}
        return task

    def _build_aws_task(self, lab_image: LabImage, app_name: str, env: str,
                        autostop_minutes: Optional[int] = None,
                        gateway_token: Optional[str] = None) -> dict:
        """AWS: VM mode บน EC2 ใน private subnet

        ไม่ใช้ image_id: docker: เพราะแบบนั้น SkyPilot ต้องลง runtime ลงใน container ใหม่
        ทุกครั้ง (~5 นาที) และ image ของ lab ไม่ได้ตั้ง HOME ไว้ ใช้ AMI ที่ bake runtime
        ไว้แล้ว แล้ว docker run image จาก ECR เองแทน (~1 นาที)

        ECR_TOKEN ไม่ได้ใส่ตรงนี้ create_session ส่งเข้าเป็น secret ตอน launch
        """
        if not settings.ECR_REGISTRY_HOST or not settings.AWS_LAB_AMI:
            raise ClusterOperationError(
                "AWS launch is not configured: set ECR_REGISTRY_HOST and AWS_LAB_AMI"
            )

        image = f"{settings.ECR_REGISTRY_HOST}/{lab_image.full_image_name}"
        ports = lab_image.get_skypilot_resources().get("ports") or []

        # -d: เปิด container ใน setup แล้วรอ port ก่อน (ดู _aws_wait_ready_script) ไม่ใช้ --rm เพื่อให้ยังอ่าน
        # log ของ container ที่ล้มได้ (VM ถูกลบเมื่อ session จบอยู่แล้ว)
        docker_args = ["-d", "--name", AWS_LAB_CONTAINER, "--pids-limit", str(AWS_LAB_PIDS_LIMIT)]
        docker_args += [arg for port in ports for arg in ("-p", f"{port}:{port}")]
        # env ของ lab ต้องส่งเข้า container ไม่ใช่ VM เลยแปลงเป็น -e ของ docker run
        envs = self._lab_envs(lab_image, env)
        if gateway_token:
            # lab gateway: Vite allowed hosts + VLAB_PUBLIC_URL_<port> (ไม่แตะ _lab_envs ที่ K3s / warm pod ใช้ร่วม)
            envs.update(lab_gateway.gateway_envs(gateway_token, ports))
        for key, value in envs.items():
            docker_args += ["-e", f"{key}={value}"]
        if lab_image.workdir:
            docker_args += ["-w", lab_image.workdir]
        # entrypoint ว่าง = ใช้ ENTRYPOINT/CMD ของ image เอง เช่น code-server ที่ตั้ง ENTRYPOINT ไว้
        # มีค่า = --entrypoint /bin/sh ... -c "<entrypoint>" ทับ ENTRYPOINT ของ image จริง แบบเดียวกับ
        # command: ["/bin/sh", "-c", ...] ของ pod ในห้องแลป (เดิมต่อ "/bin/bash -c ..." ท้าย image ซึ่งกลายเป็น
        # argument ของ ENTRYPOINT เดิม image ที่ตั้ง ENTRYPOINT ไว้จึงเปิดในห้องแลปได้แต่บน AWS พัง)
        entrypoint = (lab_image.entrypoint_script or "").strip()
        if entrypoint:
            docker_args += ["--entrypoint", "/bin/sh"]
        docker_args.append(image)
        if entrypoint:
            docker_args += ["-c", entrypoint]
        docker_run = "sudo docker run " + " ".join(shlex.quote(a) for a in docker_args)

        instance_type = settings.AWS_INSTANCE_TYPE
        if not instance_type:
            picked = pick_instance(lab_image)
            if picked is None:
                raise ClusterOperationError(
                    f"No AWS machine is big enough for this lab image "
                    f"(CPU {lab_image.cpu_requirement}, RAM {lab_image.memory_requirement} GB)"
                )
            instance_type = picked.name

        resources: dict[str, Any] = {
            "infra": f"aws/{settings.AWS_REGION}",
            "instance_type": instance_type,
            "disk_size": settings.AWS_DISK_SIZE,
            "image_id": settings.AWS_LAB_AMI,
            "autostop": self._autostop(lab_image, autostop_minutes),
        }
        if ports:
            resources["ports"] = ports

        registry = shlex.quote(settings.ECR_REGISTRY_HOST)
        return {
            "name": app_name,
            "resources": resources,
            # setup จบ = app พร้อมแล้ว: _wait_job_running รอจน job เป็น RUNNING ซึ่งเกิดหลัง setup จบเท่านั้น
            # app ไม่ขึ้น = setup ล้ม (FAILED_SETUP) -> create_session ตั้ง FAILED แล้วลบเครื่องเอง
            # entrypoint ถูก shlex.quote เป็นก้อนเดียว ถึงจะมีหลายบรรทัดก็อยู่ใน -c ของ container ไม่หลุดไปรันบน VM
            "setup": (
                f'echo "$ECR_TOKEN" | sudo docker login -u AWS --password-stdin {registry}\n'
                f"sudo docker pull {shlex.quote(image)}\n"
                # setup รันซ้ำได้ (sky launch เข้า cluster เดิม) ชื่อ container ต้องไม่ชนของรอบก่อน
                f"sudo docker rm -f {AWS_LAB_CONTAINER} >/dev/null 2>&1 || true\n"
                f"{docker_run} >/dev/null\n"
                f"{_aws_wait_ready_script(ports, settings.AWS_LAB_READY_TIMEOUT)}"
            ),
            # foreground: job อยู่ใน RUNNING ตลอดที่ lab เปิด (_wait_job_running ใช้สถานะนี้)
            # log ของ container ไหลเข้า log ของ job, exit code ของ job = exit code ของ container
            "run": (
                f"sudo docker logs -f {AWS_LAB_CONTAINER} &\n"
                f'exit "$(sudo docker wait {AWS_LAB_CONTAINER})"\n'
            ),
        }

    def _cluster_name(self, lab_image: LabImage, unique: bool = False) -> str:
        # ชื่อ cluster ของ SkyPilot ต้องเป็นตัวเล็ก ตัวเลข และ '-' ขึ้นต้นด้วยตัวอักษร
        slug = re.sub(r"[^a-z0-9-]+", "-", lab_image.repository.split("/")[-1].lower()).strip("-")
        if not slug[:1].isalpha():
            # เช่น repo "2048-game" SkyPilot ไม่รับชื่อที่ขึ้นต้นด้วยตัวเลข
            slug = f"lab-{slug}".rstrip("-")
        name = f"{slug}-{int(time.time())}"
        # unique: prelaunch เปิดหลายเครื่องในวินาทีเดียวกัน ชื่อซ้ำ = sky launch ใช้ cluster เดิมซ้ำแทนเปิดเครื่องใหม่
        return f"{name}-{uuid4().hex[:4]}" if unique else name

    def create_session(self, user_id: UUID, lab_id: UUID, client_ip: Optional[str] = None) -> dict:
        """สร้าง session ใหม่ - launch pod และบันทึกลง database

        client_ip = IP ของเครื่องที่ส่ง request มา ใช้หา warm pod บนเครื่องที่นักศึกษานั่งอยู่
        """
        
        user = self.db.query(User).filter(User.id == user_id).first()
        if not user:
            raise UserNotFoundError(f"User with id {user_id} not found")
        
        lab = self.lab_repository.find_by_id(lab_id)
        if not lab or lab.deleted_at is not None or lab.status != LabStatus.PUBLISHED or lab.course.deleted_at is not None:
            raise LabNotFoundError(f"Lab with id {lab_id} not found")

        enrollment = (
            self.db.query(Enrollment.user_id)
            .filter(
                Enrollment.user_id == user_id,
                Enrollment.course_id == lab.course_id,
                Enrollment.role_in_course == RoleInCourse.STUDENT,
            )
            .first()
        )
        if enrollment is None:
            raise ForbiddenError("ต้องลงทะเบียนในวิชานี้ก่อนเริ่ม lab")

        # คาบ online: มีเครื่องที่ scheduler เปิดรอไว้ให้คนนี้ → รับเครื่องนั้นเลย (docs/AWS_PRELAUNCH.md)
        # ต้องมาก่อนเช็ก existing_session ไม่งั้นจะเจอเครื่องที่เปิดรอไว้แล้วตอบว่ามี session อยู่แล้ว
        prelaunched = self._prelaunched_for(user_id, lab_id)
        if prelaunched is not None:
            claimed = self._claim_prelaunched(prelaunched, lab)
            if claimed is not None:
                return claimed
        
        existing_session = (
            self.db.query(SessionModel)
            .filter(
                SessionModel.user_id == user_id,
                SessionModel.lab_id == lab_id,
                # PENDING ด้วย กันกด Start ซ้ำระหว่างที่ launch รอบแรกยังไม่เสร็จ
                SessionModel.status.in_([SessionStatus.RUNNING, SessionStatus.PENDING]),
                SessionModel.deleted_at.is_(None),
                # preview ของผู้สอนแยกจาก Start ปกติ (ผู้สอนที่ลงทะเบียนเป็นนักศึกษาด้วยจะไม่ถูกบล็อก)
                SessionModel.is_preview.is_(False),
            )
            .first()
        )

        # PENDING = launch รอบก่อนยังไม่จบ ห้ามไปถาม sky.status เพราะช่วงไม่กี่วินาทีแรก
        # SkyPilot ยังไม่มี record ของ cluster โค้ดข้างล่างจะเข้าใจว่า cluster หายแล้ว
        # ตั้ง STOPPED แล้วปล่อย launch ซ้อน (เทสกับ K3s จริงได้ 2 pod ของ user เดียวกัน)
        if existing_session and existing_session.status == SessionStatus.PENDING:
            if not self._is_stale_pending(existing_session):
                raise SessionAlreadyExistsError(
                    f"Session is still starting. Session ID: {existing_session.id}, Cluster: {existing_session.sky_cluster_name}"
                )
            # ค้างเกิน timeout = backend ตายกลาง launch ไม่มีใครมาอัปเดต record นี้แล้ว
            self._end_session(existing_session, SessionStatus.FAILED, SessionEndReason.STALE_PENDING)
            self._cleanup_quietly(existing_session)
            existing_session = None

        if existing_session and _is_pod_session(existing_session):
            # warm pod ไม่มี sky.status ให้ถาม ดู pod เอง หายแล้ว = ปิด session เดิมแล้วเปิดใหม่ได้
            try:
                if not get_warm_pod_service().pod_exists(existing_session.k8s_pod_name):
                    self._end_session(existing_session, SessionStatus.STOPPED,
                                      self._gone_reason(existing_session))
                    existing_session = None
            except Exception as e:
                # ต่อ K3s ไม่ได้ ไม่รู้ว่า pod ยังอยู่ไหม ถือว่ายังอยู่ (ตอบ 409) ดีกว่าเปิดซ้อน
                logger.warning(f"[warm pod] cannot check {existing_session.k8s_pod_name}: {e}")

        if existing_session and existing_session.sky_cluster_name:

            try:
                cluster_records = sky_call(lambda: sky.get(
                    sky.status(cluster_names=[existing_session.sky_cluster_name])))

                if not cluster_records:

                    self._end_session(existing_session, SessionStatus.STOPPED,
                                      self._gone_reason(existing_session))

                    existing_session = None
                else:

                    cluster_status = cluster_records[0].get('status')
                    from sky import ClusterStatus

                    if cluster_status in [ClusterStatus.STOPPED, ClusterStatus.AUTOSTOPPING]:
                        # Cluster หยุดแล้ว → อัพเดท status เป็น STOPPED
                        self._end_session(existing_session, SessionStatus.STOPPED,
                                          self._gone_reason(existing_session))

                        existing_session = None

            except Exception as e:
                # ถาม SkyPilot ไม่ได้ (เช่น "Could not connect to SkyPilot API server") = ไม่รู้ว่า cluster
                # เดิมยังอยู่ไหม เดิมเดาว่าหยุดแล้ว ตั้ง STOPPED แล้ว launch ต่อ → cluster เดิมไม่ถูก down
                # (ลบ session ทีหลังก็ข้ามเพราะเห็นว่า STOPPED) ค้างกินเครื่องจน autostop และเปิดซ้อนได้
                # ไม่แตะ session เดิม ให้กดใหม่ทีหลัง เหมือน warm pod ที่ต่อ K3s ไม่ได้
                logger.warning(f"[session] cannot check cluster {existing_session.sky_cluster_name}: {e}")
                raise ClusterOperationError(
                    f"Cannot verify existing session {existing_session.id} "
                    f"(cluster {existing_session.sky_cluster_name}), please try again: {e}"
                )
        
        if existing_session:
            raise SessionAlreadyExistsError(
                f"User already has a running session for this lab. Session ID: {existing_session.id}, Cluster: {existing_session.sky_cluster_name}"
            )
        
        if not lab.image_id:
            raise LabImageMissingError(f"Lab {lab_id} does not have an image assigned")
        
        lab_image = self.lab_image_repository.find_by_id(lab.image_id)
        if (
            not lab_image
            or lab_image.status != ImageStatus.APPROVED
            or lab_image.course_id != lab.course_id
        ):
            raise LabImageNotFoundError(f"LabImage with id {lab.image_id} not found")
        
        # กฎเดียวทุก lab: เครื่องแลป → K8s (warm pod / pod ตรง), ที่อื่น → EC2 (docs/archive/LAB_DIRECT_POD.md)
        # ต้องรู้เสมอว่ากดจากเครื่องแลปไหม ไม่ขึ้นกับ WARM_POD / LAB_ISOLATION
        node = self._client_node(client_ip, always=True)
        if node is not None and self._in_online_class(lab):
            # คาบ online แยกจากห้องแลปเด็ดขาด: กดจากเครื่องแลปก็ได้ EC2 (ไม่ใช้ warm pod ของคาบ on-site)
            logger.info(f"[auto] Start from lab machine {node[0]} during online class -> aws")
            node = None
        run_target = resolve_run_target(node)
        where = f"lab machine {node[0]}" if node else f"outside ({client_ip or 'unknown ip'})"
        logger.info(f"[auto] Start from {where} -> {run_target.value}")
        if node is not None:
            # นั่งอยู่ที่เครื่องแลปที่มี warm pod ว่าง → ใช้เลย ไม่ต้องรอ
            warm = self._try_warm_pod(user_id, lab, lab_image, node)
            if warm is None and self._wait_starting_warm_pod(node[0], lab_image):
                warm = self._try_warm_pod(user_id, lab, lab_image, node)
            if warm is not None:
                return warm
            if settings.LAB_MACHINE_LAUNCH == "pod":
                return self._launch_direct_pod(user_id, lab, lab_image, node)
            # LAB_MACHINE_LAUNCH=skypilot: ทางเดิม SkyPilot in-cluster pin เครื่องนั้น (ข้างล่าง)

        if run_target == RunTarget.AWS and not admin_billing_service.is_burst_enabled(self.db):
            raise CloudBurstDisabledError(
                "ปิดการเปิด lab บน AWS ชั่วคราว (admin ปิด burst เช่นใช้เกิน budget) — ใช้เครื่องในห้องแลปแทน"
            )

        pin_node = node[0] if node is not None and settings.LAB_ISOLATION_ENABLED else None
        new_session, task = self._new_sky_session(user_id, lab, lab_image, run_target, pin_node,
                                                  class_slot_id=self._current_slot_id(lab))
        self._run_sky_launch(new_session, task, lab_image)
        return self._sky_result(new_session, lab, lab_image, run_target)

    def _new_sky_session(self, user_id: UUID, lab: Lab, lab_image: LabImage, run_target: RunTarget,
                         pin_node: Optional[str], class_slot_id: Optional[UUID],
                         prelaunched_at: Optional[datetime] = None,
                         autostop_minutes: Optional[int] = None,
                         is_preview: bool = False) -> tuple[SessionModel, Any]:
        """สร้าง task ของ SkyPilot + record PENDING (ยังไม่ launch) คืน (session, task)

        แยกจาก _run_sky_launch ให้ prelaunch scheduler สร้าง record ทุกคนก่อน แล้วค่อย launch ใน thread
        """
        cluster_name = self._cluster_name(lab_image, unique=prelaunched_at is not None)
        is_cloud = run_target == RunTarget.AWS
        # lab gateway: token ต้องรู้ก่อนสร้าง task (env ลิงก์ public อยู่ใน docker run) จึงสุ่มตรงนี้
        # แล้วใส่ทั้ง task และ record — prelaunch เรียกฟังก์ชันนี้ด้วย จึงได้ token ตั้งแต่ PENDING
        gateway_token = lab_gateway.new_token() if settings.LAB_GATEWAY_ENABLED and is_cloud else None

        task_config = self.create_fastapi_task(
            lab_image=lab_image,
            app_name=cluster_name,
            env="staging",
            run_target=run_target,
            pin_node=pin_node,
            autostop_minutes=autostop_minutes,
            gateway_token=gateway_token,
        )
        # ขอ token ก่อนสร้าง record จะได้ไม่มี session ค้างถ้าแค่ขอ token ไม่ผ่าน
        secrets = None
        if run_target == RunTarget.AWS:
            try:
                secrets = [("ECR_TOKEN", get_ecr_token(settings.AWS_REGION))]
            except Exception as e:
                raise ClusterOperationError(f"Failed to get ECR token: {e}")
        task = sky.Task.from_yaml_config(task_config, secrets_overrides=secrets)

        # บันทึกเป็น PENDING ก่อน launch ถ้า launch พังกลางทางจะยังรู้ชื่อ cluster ไว้ตามลบ
        # (บน AWS cluster ที่ไม่มี record คือ EC2 ที่เปิดค้างเสียเงินโดยไม่มีใครเห็น)
        new_session = SessionModel(
            user_id=user_id,
            lab_id=lab.id,
            lab_image_id=lab_image.id,
            service_type=ServiceType.LAB,
            sky_cluster_name=cluster_name,
            status=SessionStatus.PENDING,
            started_at=datetime.utcnow(),
            is_remote=False,
            is_cloud=is_cloud,

            class_slot_id=class_slot_id,
            prelaunched_at=prelaunched_at,
            gateway_token=gateway_token,
            is_preview=is_preview,
        )
        self.db.add(new_session)
        self.db.commit()
        self.db.refresh(new_session)
        return new_session, task

    def _run_sky_launch(self, new_session: SessionModel, task: Any, lab_image: LabImage,
                        lifetime_minutes: Optional[int] = None) -> None:
        """sky launch + รอ job RUNNING + endpoints แล้วตั้ง session เป็น RUNNING (พัง = FAILED + down แล้ว raise)"""
        cluster_name = new_session.sky_cluster_name
        job_id = None
        try:
            request_id = sky.launch(task, cluster_name=cluster_name)
            job_id, handle = sky.stream_and_get(request_id)
            # เครื่องพร้อมแล้ว เริ่มโหลด image: บันทึกทันที หน้าเว็บใช้ค่านี้บอกนักศึกษาว่าผ่านขั้นจองเครื่องแล้ว
            new_session.sky_job_id = job_id
            self.db.commit()
            self._wait_job_running(cluster_name, job_id)
            endpoints = sky_call(lambda: sky.get(sky.endpoints(cluster=cluster_name)))
        except Exception as e:
            self._end_session(new_session, SessionStatus.FAILED, SessionEndReason.LAUNCH_FAILED)
            if job_id is not None:
                logger.warning(
                    f"[launch failed] {cluster_name} job {job_id} log tail:\n"
                    f"{self._job_log_tail(cluster_name, job_id)}"
                )
            self._down_quietly(cluster_name)
            raise ClusterOperationError(f"Failed to launch cluster {cluster_name}: {e}")

        formatted_endpoints = {
            str(port): f"http://{url}" if not url.startswith("http") else url
            for port, url in endpoints.items()
        }

        if new_session.gateway_token:
            # lab gateway: IP ภายในเก็บไว้ให้ Traefik (upstreams) นักศึกษาเห็นลิงก์ public (endpoints)
            new_session.upstreams = formatted_endpoints
            new_session.endpoints = lab_gateway.public_endpoints(new_session.gateway_token,
                                                                 formatted_endpoints.keys())
            dropped = sorted(set(formatted_endpoints) - set(new_session.endpoints))
            if dropped:
                # พอร์ตนอก LAB_GATEWAY_PORT_MIN–MAX เปิดผ่าน gateway ไม่ได้ ปุ่มของพอร์ตนั้นจะไม่แสดง (docs/AWS_LAB_GATEWAY.md ข้อ 4.6)
                logger.warning(f"[gateway] {cluster_name}: ports {dropped} outside "
                               f"{settings.LAB_GATEWAY_PORT_MIN}-{settings.LAB_GATEWAY_PORT_MAX}, no public link")
        else:
            new_session.endpoints = formatted_endpoints
        new_session.status = SessionStatus.RUNNING
        # autostop เริ่มนับตอน launch เสร็จ (wait_for: none) หน้าเว็บใช้นับถอยหลังได้
        new_session.expires_at = datetime.utcnow() + timedelta(
            minutes=lifetime_minutes or lab_image.lifespan_minutes or 60
        )
        self.db.commit()
        self.db.refresh(new_session)

    def _sky_result(self, session: SessionModel, lab: Lab, lab_image: LabImage, run_target: RunTarget) -> dict:
        return {
            "session_id": session.id,
            "cluster_name": session.sky_cluster_name,
            "launch_mode": "skypilot",
            "run_target": run_target.value,
            "lab_id": lab.id,
            "lab_title": lab.title,
            "image_repository": lab_image.repository,
            "image_tag": lab_image.tag,
            "endpoints": session.endpoints,
            "status": "running",
            "started_at": session.started_at,
            "expires_at": session.expires_at,
        }

    # ------------------------------------------------------------ Preview (docs/LAB_IMAGE_UPLOAD.md Phase 5)
    #
    # ผู้สอนของวิชา / admin ทดลองเปิด lab (แม้ยังเป็น draft) ก่อนให้นักศึกษาใช้
    # - สิทธิ์: กติกาเดียวกับการแก้ lab (LabService.ensure_can_manage) ไม่ต้องลงทะเบียนเป็นนักศึกษา
    # - image ต้อง APPROVED (ด่านความปลอดภัยไม่ถูกข้าม preview ข้ามแค่ "lab ยังเป็น draft")
    # - เปิด AWS เสมอ (ได้ลิงก์ผ่าน lab gateway ไม่ยึดเครื่องแลป) อายุ LAB_PREVIEW_MINUTES
    # - 1 คนมี preview ได้ทีละตัวต่อ lab กดซ้ำได้ตัวเดิม
    # - endpoint แยกจาก Start ของนักศึกษา (create_session ไม่ถูกแตะ กติกาเดิมยังครบ)
    # หลัง Phase 2 session จะ RUNNING ก็ต่อเมื่อทุก port ตอบแล้ว preview ที่สำเร็จจึงแปลว่า image เปิดได้จริง

    def _preview_lab(self, user: User, lab_id: UUID) -> Lab:
        lab = self.lab_repository.find_by_id(lab_id)
        if not lab or lab.deleted_at is not None:
            raise LabNotFoundError(f"Lab with id {lab_id} not found")
        # import ในฟังก์ชัน: lab_service ไม่ได้พึ่ง session_service แต่กันวงจร import ในอนาคต
        from app.services.lab_service import LabService
        LabService(self.db, self.lab_repository).ensure_can_manage(user, lab.course_id)
        return lab

    def _active_preview(self, user_id: UUID, lab_id: UUID) -> Optional[SessionModel]:
        return (
            self.db.query(SessionModel)
            .filter(
                SessionModel.user_id == user_id,
                SessionModel.lab_id == lab_id,
                SessionModel.is_preview.is_(True),
                SessionModel.status.in_([SessionStatus.PENDING, SessionStatus.RUNNING]),
                SessionModel.deleted_at.is_(None),
            )
            .order_by(SessionModel.started_at.desc())
            .first()
        )

    def _settle_preview(self, session: SessionModel) -> Optional[SessionModel]:
        """preview ที่ค้าง (backend ตายกลาง launch) หรือหมดอายุแล้ว -> ปิดให้ แล้วคืน None"""
        if session.status == SessionStatus.PENDING and self._is_stale_pending(session):
            self._end_session(session, SessionStatus.FAILED, SessionEndReason.STALE_PENDING)
            self._cleanup_quietly(session)
            return None
        if session.status == SessionStatus.RUNNING and session.expires_at is not None:
            expires_at = session.expires_at
            if expires_at.tzinfo is None:
                expires_at = expires_at.replace(tzinfo=timezone.utc)
            if datetime.now(timezone.utc) >= expires_at:
                # autostop ลบเครื่องเองอยู่แล้ว down ซ้ำเผื่อไว้ (ไม่มี = ไม่เป็นไร)
                self._end_session(session, SessionStatus.STOPPED, SessionEndReason.EXPIRED)
                if session.sky_cluster_name:
                    self._down_quietly(session.sky_cluster_name)
                return None
        return session

    def _last_preview_ok(self, lab: Lab) -> Optional[datetime]:
        """ครั้งล่าสุดที่ preview ของ image ปัจจุบันของ lab นี้เปิดสำเร็จ (ใครก็ได้ที่มีสิทธิ์)

        สำเร็จ = เคยได้ endpoints (ตั้งตอน RUNNING เท่านั้น) นับแม้ถูกลบ / หมดอายุไปแล้ว
        เปลี่ยน image ของ lab = ต้อง preview ใหม่ (เทียบ lab_image_id)
        """
        if lab.image_id is None:
            return None
        return (
            self.db.query(func.max(SessionModel.started_at))
            .filter(
                SessionModel.lab_id == lab.id,
                SessionModel.lab_image_id == lab.image_id,
                SessionModel.is_preview.is_(True),
                SessionModel.endpoints.isnot(None),
            )
            .scalar()
        )

    @staticmethod
    def _preview_session_dict(session: SessionModel) -> dict:
        return {
            "session_id": session.id,
            "status": session.status.value,
            "endpoints": session.endpoints if session.status == SessionStatus.RUNNING else None,
            "started_at": session.started_at,
            "expires_at": session.expires_at,
        }

    def get_preview(self, user: User, lab_id: UUID) -> dict:
        """สถานะ preview ของคนที่ถาม + ครั้งล่าสุดที่ image ปัจจุบัน preview สำเร็จ (หน้าอาจารย์ใช้เตือนตอน publish)"""
        lab = self._preview_lab(user, lab_id)
        active = self._active_preview(user.id, lab.id)
        if active is not None:
            active = self._settle_preview(active)
        return {
            "lab_id": lab.id,
            "image_id": lab.image_id,
            "active": self._preview_session_dict(active) if active is not None else None,
            "last_success_at": self._last_preview_ok(lab),
            "minutes": settings.LAB_PREVIEW_MINUTES,
        }

    def start_preview(self, user: User, lab_id: UUID) -> dict:
        """เปิด preview บน AWS แล้วรอจนพร้อม (~3 นาที เหมือน Start ปกติ) มีอยู่แล้ว = คืนตัวเดิม ไม่เปิดเครื่องซ้อน"""
        lab = self._preview_lab(user, lab_id)

        active = self._active_preview(user.id, lab.id)
        if active is not None and self._settle_preview(active) is not None:
            return self.get_preview(user, lab_id)

        if not lab.image_id:
            raise LabImageMissingError(f"Lab {lab_id} does not have an image assigned")
        lab_image = self.lab_image_repository.find_by_id(lab.image_id)
        if not lab_image or lab_image.course_id != lab.course_id:
            raise LabImageNotFoundError(f"LabImage with id {lab.image_id} not found")
        if lab_image.status != ImageStatus.APPROVED:
            raise LabImageNotReadyError("Lab image has not passed the security scan yet")
        if not admin_billing_service.is_burst_enabled(self.db):
            raise CloudBurstDisabledError(
                "ปิดการเปิด lab บน AWS ชั่วคราว (admin ปิด burst เช่นใช้เกิน budget) จึงทดลองเปิดไม่ได้"
            )

        minutes = settings.LAB_PREVIEW_MINUTES
        new_session, task = self._new_sky_session(
            user.id, lab, lab_image, RunTarget.AWS, pin_node=None, class_slot_id=None,
            autostop_minutes=minutes, is_preview=True,
        )
        logger.info(f"[preview] {user.id} previews lab {lab.id} on {new_session.sky_cluster_name}")
        # launch พัง = FAILED + down + raise ClusterOperationError (ข้อความมีเหตุผล เช่น port ไม่ตอบ)
        self._run_sky_launch(new_session, task, lab_image, lifetime_minutes=minutes)
        return self.get_preview(user, lab_id)

    def stop_preview(self, user: User, lab_id: UUID) -> dict:
        """ปิด preview ของคนที่ถาม (ไม่มี = ไม่ต้องทำอะไร)"""
        lab = self._preview_lab(user, lab_id)
        active = self._active_preview(user.id, lab.id)
        if active is not None:
            self.delete_session(active.id)
        return self.get_preview(user, lab_id)

    def _prelaunched_for(self, user_id: UUID, lab_id: UUID) -> Optional[SessionModel]:
        """เครื่องที่ prelaunch เปิดรอไว้ให้ user นี้ใน lab นี้ และยังไม่มีใครรับ (PENDING / RUNNING)"""
        return (
            self.db.query(SessionModel)
            .filter(
                SessionModel.user_id == user_id,
                SessionModel.lab_id == lab_id,
                SessionModel.prelaunched_at.isnot(None),
                SessionModel.claimed_at.is_(None),
                SessionModel.status.in_([SessionStatus.PENDING, SessionStatus.RUNNING]),
                SessionModel.deleted_at.is_(None),
            )
            .order_by(SessionModel.started_at.desc())
            .first()
        )

    def _claim_prelaunched(self, session: SessionModel, lab: Lab) -> Optional[dict]:
        """รับเครื่องที่เปิดรอไว้ คืน dict เหมือน launch เสร็จ — เครื่องใช้ไม่ได้ (launch พัง) คืน None ให้ launch ใหม่

        ยัง PENDING = thread ของ scheduler กำลัง launch อยู่ รอจนเสร็จแทนการเปิดเครื่องซ้อน
        รับแล้วตั้ง autostop ใหม่ตาม lifespan ของ image (ตอนเปิดรอตั้งไว้สั้น ๆ แค่กันตก)
        """
        deadline = time.monotonic() + JOB_START_TIMEOUT.total_seconds()
        while session.status == SessionStatus.PENDING and time.monotonic() < deadline:
            time.sleep(JOB_POLL_SECONDS)
            # thread ของ scheduler commit ผ่าน DB session ของมันเอง ต้องอ่านใหม่จาก DB
            self.db.expire(session)
            self.db.refresh(session)
        if session.status != SessionStatus.RUNNING:
            logger.info(f"[prelaunch] {session.sky_cluster_name} not usable ({session.status.name}), launching new")
            return None

        lab_image = self.lab_image_repository.find_by_id(session.lab_image_id)
        lifespan = (lab_image.lifespan_minutes if lab_image else None) or 60
        try:
            sky_call(lambda: sky.get(sky.autostop(session.sky_cluster_name, idle_minutes=lifespan,
                                                  wait_for=AutostopWaitFor.NONE, down=True)))
        except Exception as e:
            # ไม่ตั้งใหม่ = เครื่องจะลบตัวเองตาม autostop สั้น ๆ ตอนเปิดรอ (กลางคาบ) ให้กดใหม่ดีกว่า
            raise ClusterOperationError(f"ตั้งเวลาเครื่องที่เปิดรอไว้ไม่สำเร็จ ลองกด Start อีกครั้ง: {e}")

        session.claimed_at = datetime.now(timezone.utc)
        session.expires_at = datetime.utcnow() + timedelta(minutes=lifespan)
        self.db.commit()
        self.db.refresh(session)
        logger.info(f"[prelaunch] user {session.user_id} claimed {session.sky_cluster_name}")
        return self._sky_result(session, lab, lab_image, RunTarget.AWS)

    def _in_online_class(self, lab: Lab) -> bool:
        """วิชานี้กำลังมีคาบ online อยู่ตอนนี้ไหม (slot run_target AWS)"""
        now = datetime.now(timezone.utc)
        return (
            self.db.query(ClassSlot.id)
            .filter(
                ClassSlot.course_id == lab.course_id,
                ClassSlot.run_target == RunTarget.AWS,
                ClassSlot.starts_at <= now,
                ClassSlot.ends_at > now,
                ClassSlot.status != ClassSlotStatus.CANCELLED,
                ClassSlot.deleted_at.is_(None),
            )
            .first()
        ) is not None

    def _current_slot_id(self, lab: Lab) -> Optional[UUID]:
        """คาบของวิชานี้ที่กำลังเรียนอยู่ตอนนี้ (หน้า admin ใช้บอกว่าห้องไหนใช้โดยคาบอะไร) ไม่มี = None

        วิชาเดียวกันเวลาทับกันไม่ได้ (ex_class_slots_no_overlap) จึงมีอย่างมากคาบเดียว
        """
        now = datetime.now(timezone.utc)
        slot = (
            self.db.query(ClassSlot.id)
            .filter(
                ClassSlot.course_id == lab.course_id,
                ClassSlot.starts_at <= now,
                ClassSlot.ends_at > now,
                ClassSlot.status != ClassSlotStatus.CANCELLED,
                ClassSlot.deleted_at.is_(None),
            )
            .first()
        )
        return slot.id if slot else None

    def _client_node(self, client_ip: Optional[str], always: bool = False) -> Optional[tuple[str, str]]:
        """(ชื่อ node, IP) ถ้า IP ของ request ตรงกับ InternalIP ของ worker ที่ Ready (= นั่งเครื่องนั้นจริง)

        หาเฉพาะตอนเปิด WARM_POD_ENABLED หรือ LAB_ISOLATION_ENABLED (always = หาเสมอ ใช้กับ lab AUTO)
        ต่อ K3s ไม่ได้ = None (launch ต่อได้ — lab AUTO จึงไป AWS แทน)
        """
        if not client_ip:
            return None
        if not always and not (settings.WARM_POD_ENABLED or settings.LAB_ISOLATION_ENABLED):
            return None
        try:
            return get_warm_pod_service().node_for_ip(client_ip)
        except Exception as e:
            logger.warning(f"[lab node] cannot look up node for {client_ip}: {e}")
            return None

    def _try_warm_pod(self, user_id: UUID, lab: Lab, lab_image: LabImage,
                      node: tuple[str, str]) -> Optional[dict]:
        """แจก warm pod บนเครื่องที่กด Start คืน None ถ้าใช้ไม่ได้ (ให้ไป SkyPilot ต่อ)

        เงื่อนไขทั้งหมดต้องจริง:
        1. เปิด WARM_POD_ENABLED
        2. IP ของ request ตรงกับ InternalIP ของ worker ที่ Ready (_client_node หาให้แล้ว)
        3. เครื่องนั้นมี warm pod ของ lab image นี้ที่ว่าง และ Running + Ready
        4. แย่ง pod สำเร็จ (ไม่มีคนอื่นได้ไปก่อน)
        K3s ต่อไม่ได้หรือพังตรงไหนก็ไป SkyPilot แทน ไม่ให้นักศึกษาเปิด lab ไม่ได้เพราะ warm pod
        """
        if not settings.WARM_POD_ENABLED:
            return None
        node_name, node_ip = node
        try:
            warm = get_warm_pod_service()
            pod = warm.find_free_pod(node_name, lab_image.id)
            if pod is None:
                logger.info(f"[warm pod] no free pod for {lab_image.full_image_name} on {node_name}")
                return None
            session_id = uuid4()
            if not warm.claim(pod, session_id):
                logger.info(f"[warm pod] {pod.metadata.name} was claimed by someone else")
                return None
        except Exception as e:
            logger.warning(f"[warm pod] lookup failed, falling back to SkyPilot: {e}")
            return None

        now = datetime.utcnow()
        session = SessionModel(
            id=session_id,
            user_id=user_id,
            lab_id=lab.id,
            lab_image_id=lab_image.id,
            service_type=ServiceType.LAB,
            k8s_pod_name=pod.metadata.name,
            node_name=node_name,
            endpoints=warm_endpoints(node_ip, lab_image),
            status=SessionStatus.RUNNING,
            started_at=now,
            # ไม่มี autostop ของ SkyPilot reconciler ลบ pod เองเมื่อถึงเวลานี้
            expires_at=now + timedelta(minutes=lab_image.lifespan_minutes or 60),
            is_remote=False,
            is_cloud=False,
            class_slot_id=self._current_slot_id(lab),
        )
        try:
            self.db.add(session)
            self.db.commit()
        except Exception:
            self.db.rollback()
            # pod ถูก claim ไปแล้วแต่ไม่มี session ชี้ ลบทิ้งให้ DaemonSet สร้างตัวใหม่ ไม่งั้นค้างตลอด
            warm.delete_pod(pod.metadata.name)
            raise
        self.db.refresh(session)
        logger.info(f"[warm pod] {pod.metadata.name} on {node_name} -> session {session.id}")

        return {
            "session_id": session.id,
            "cluster_name": None,
            "launch_mode": "warm_pod",
            "run_target": RunTarget.KUBERNETES.value,
            "node_name": node_name,
            "lab_id": lab.id,
            "lab_title": lab.title,
            "image_repository": lab_image.repository,
            "image_tag": lab_image.tag,
            "endpoints": session.endpoints,
            "status": "running",
            "started_at": session.started_at,
            "expires_at": session.expires_at,
        }

    def _wait_starting_warm_pod(self, node_name: str, lab_image: LabImage) -> bool:
        """warm pod ของ image นี้บนเครื่องนี้กำลังขึ้น (DaemonSet เพิ่งสร้างแทนตัวที่คนก่อนปิด) → รอจน Ready

        คืน True ถ้ารอแล้วมีตัวพร้อม (ให้ _try_warm_pod อีกรอบ) ไม่รอ = สร้าง pod ตรงชนกับ warm pod ที่จองที่ไว้
        → เครื่องเต็ม (เทสหน้าเว็บ 2026-10-21 กด Start ซ้ำทันทีหลังปิด)
        """
        if not settings.WARM_POD_ENABLED or settings.WARM_POD_WAIT_SECONDS <= 0:
            return False
        try:
            warm = get_warm_pod_service()
            if not warm.has_starting_pod(node_name, lab_image.id):
                return False
            logger.info(f"[warm pod] waiting for starting pod on {node_name}")
            deadline = time.monotonic() + settings.WARM_POD_WAIT_SECONDS
            while time.monotonic() < deadline:
                time.sleep(POD_POLL_SECONDS)
                if warm.find_free_pod(node_name, lab_image.id) is not None:
                    return True
                if not warm.has_starting_pod(node_name, lab_image.id):
                    return False
        except Exception as e:
            logger.warning(f"[warm pod] wait failed: {e}")
        return False

    def _launch_direct_pod(self, user_id: UUID, lab: Lab, lab_image: LabImage,
                           node: tuple[str, str]) -> dict:
        """pod ตรงบนเครื่องที่กด Start (ไม่มี warm pod) — ไม่ผ่าน SkyPilot (docs/archive/LAB_DIRECT_POD.md)

        บันทึก PENDING ก่อนสร้าง pod: backend ตายกลางทาง reconciler ยังตามลบ pod ได้ (STALE_PENDING)
        เครื่องไม่มีที่ว่าง → error บอกตรง ๆ ไม่ส่งไป EC2 (เครื่องแลปเป็นของ lab อย่างเดียว)
        """
        node_name, node_ip = node
        session_id = uuid4()
        pod_name = direct_pod_name(session_id)
        session = SessionModel(
            id=session_id,
            user_id=user_id,
            lab_id=lab.id,
            lab_image_id=lab_image.id,
            service_type=ServiceType.LAB,
            k8s_pod_name=pod_name,
            node_name=node_name,
            status=SessionStatus.PENDING,
            started_at=datetime.utcnow(),
            is_remote=False,
            is_cloud=False,
            class_slot_id=self._current_slot_id(lab),
        )
        self.db.add(session)
        self.db.commit()

        warm = get_warm_pod_service()
        try:
            warm.create_pod(build_lab_pod(lab_image, node_name, session_id))
            problem = None
            deadline = time.monotonic() + settings.DIRECT_POD_READY_TIMEOUT
            while True:
                pod = warm.read_pod(pod_name)
                if is_ready(pod):
                    break
                problem = pod_problem(pod)
                if problem is not None or time.monotonic() >= deadline:
                    break
                time.sleep(POD_POLL_SECONDS)
        except Exception as e:
            problem = f"{type(e).__name__}: {e}"

        if problem is not None or not is_ready(pod):
            problem = problem or f"not ready after {settings.DIRECT_POD_READY_TIMEOUT}s"
            # ลบแล้ว log หาย — เก็บท้าย log ไว้ก่อน (EC2 ใช้ _job_log_tail เหมือนกัน)
            logger.warning(f"[pod failed] {pod_name} on {node_name}: {problem}\n{warm.pod_log_tail(pod_name)}")
            self._end_session(session, SessionStatus.FAILED, SessionEndReason.LAUNCH_FAILED)
            self._cleanup_quietly(session)
            if problem.startswith("Unschedulable"):
                raise ClusterOperationError(
                    f"เครื่อง {node_name} ไม่มีที่ว่างสำหรับ lab นี้ ({problem})")
            raise ClusterOperationError(f"Failed to start lab pod {pod_name}: {problem}")

        session.endpoints = warm_endpoints(node_ip, lab_image)
        session.status = SessionStatus.RUNNING
        # ไม่มี autostop ของ SkyPilot reconciler ลบ pod เองเมื่อถึงเวลานี้ (เหมือน warm pod)
        session.expires_at = datetime.utcnow() + timedelta(minutes=lab_image.lifespan_minutes or 60)
        self.db.commit()
        self.db.refresh(session)
        logger.info(f"[pod] {pod_name} on {node_name} -> session {session.id}")

        return {
            "session_id": session.id,
            "cluster_name": None,
            "launch_mode": "pod",
            "run_target": RunTarget.KUBERNETES.value,
            "node_name": node_name,
            "lab_id": lab.id,
            "lab_title": lab.title,
            "image_repository": lab_image.repository,
            "image_tag": lab_image.tag,
            "endpoints": session.endpoints,
            "status": "running",
            "started_at": session.started_at,
            "expires_at": session.expires_at,
        }

    def _cleanup_quietly(self, session: SessionModel) -> None:
        """ลบเครื่องของ session ที่พัง / ค้าง: cluster ของ SkyPilot หรือ pod ของเรา ลบไม่ได้แค่ log"""
        if session.sky_cluster_name:
            self._down_quietly(session.sky_cluster_name)
        elif _is_pod_session(session):
            try:
                get_warm_pod_service().delete_pod(session.k8s_pod_name)
            except Exception as e:
                logger.warning(f"Failed to clean up pod {session.k8s_pod_name}: {e}")

    def _wait_job_running(self, cluster_name: str, job_id: int) -> None:
        """sky.launch คืนตั้งแต่ส่ง job ส่วน setup ไปรันต่อเองทีหลัง ถ้าไม่รอ setup ที่พัง
        (เช่น docker pull tag ที่ไม่มี) จะถูกบันทึกเป็น RUNNING ทั้งที่ job เป็น FAILED_SETUP
        และเครื่องค้างอยู่ (เทสกับ AWS จริงแล้ว) raise แล้ว create_session จะลบ cluster ให้เอง
        """
        deadline = time.monotonic() + JOB_START_TIMEOUT.total_seconds()
        while True:
            status = sky_call(lambda: sky.get(sky.job_status(cluster_name, [job_id]))).get(job_id)
            status = getattr(status, "value", status)
            if status == "RUNNING":
                return
            if status not in JOB_STARTING_STATUSES:
                raise ClusterOperationError(f"Lab job {job_id} did not start: {status}")
            if time.monotonic() > deadline:
                raise ClusterOperationError(f"Lab job {job_id} still {status} after {JOB_START_TIMEOUT}")
            time.sleep(JOB_POLL_SECONDS)

    def _is_stale_pending(self, session: SessionModel) -> bool:
        if not session.started_at:
            return True
        started_at = session.started_at
        if started_at.tzinfo is None:
            started_at = started_at.replace(tzinfo=timezone.utc)
        return datetime.now(timezone.utc) - started_at > PENDING_TIMEOUT

    def _end_session(
        self,
        session: SessionModel,
        status: SessionStatus,
        reason: Optional[SessionEndReason],
    ) -> None:
        session.status = status
        session.ended_at = datetime.utcnow()
        session.end_reason = reason
        # ชั่วโมงที่ใช้ + ค่า AWS ประมาณ (หน้า admin billing) commit พร้อมสถานะ
        admin_billing_service.record_usage(self.db, session)
        admin_log_service.log_session_end(self.db, session, reason)
        self.db.commit()

    def _gone_reason(self, session: SessionModel) -> SessionEndReason:
        """cluster หายหลัง expires_at = autostop ตามเวลา ก่อนหน้านั้น = เครื่อง/pod ตายเอง"""
        expires_at = session.expires_at
        if expires_at is None:
            return SessionEndReason.LOST
        if expires_at.tzinfo is None:
            expires_at = expires_at.replace(tzinfo=timezone.utc)
        if datetime.now(timezone.utc) >= expires_at:
            return SessionEndReason.EXPIRED
        return SessionEndReason.LOST

    def _job_log_tail(self, cluster_name: str, job_id: int) -> str:
        buf = io.StringIO()
        try:
            sky.tail_logs(cluster_name, job_id, follow=False,
                          tail=FAILED_LOG_TAIL_LINES, output_stream=buf)
        except Exception as e:
            return f"(cannot fetch job log: {e})"
        # ตัดรหัสสีของ terminal ที่ SkyPilot ใส่มา ไม่งั้นอ่านใน log file ลำบาก
        return re.sub(r"\x1b\[[0-9;]*m", "", buf.getvalue())

    def _down_quietly(self, cluster_name: str) -> None:
        """ลบ cluster ที่ launch พัง ถ้าลบไม่ได้ก็แค่ log ไว้ ไม่ทับ error ของ launch"""
        try:
            sky_call(lambda: sky.get(sky.down(cluster_name)))
        except ClusterDoesNotExist:
            pass
        except Exception as e:
            logger.warning(f"Failed to clean up cluster {cluster_name}: {e}")

    def reconcile_sessions(self) -> dict:
        """ปิด session ที่เครื่องหายไปแล้วแต่ DB ยังไม่รู้ (autostop, pod/EC2 ตายเอง) และ
        PENDING ที่ค้างเกิน timeout ให้ session_reconciler เรียกเป็นระยะ

        เรียก sky.status ครั้งเดียวต่อรอบ ถ้าเรียกไม่ได้ (API server ล่ม) จะไม่แตะ session
        RUNNING เลย เพราะไม่รู้จริงว่าเครื่องยังอยู่ไหม
        """
        active = (
            self.db.query(SessionModel)
            .filter(
                SessionModel.status.in_([SessionStatus.RUNNING, SessionStatus.PENDING]),
                SessionModel.deleted_at.is_(None),
            )
            .all()
        )
        result = {"checked": len(active), "stopped": [], "failed": []}

        for session in active:
            if session.status == SessionStatus.PENDING and self._is_stale_pending(session):
                self._end_session(session, SessionStatus.FAILED, SessionEndReason.STALE_PENDING)
                self._cleanup_quietly(session)
                result["failed"].append(session.sky_cluster_name or session.k8s_pod_name)

        warm = [s for s in active if s.status == SessionStatus.RUNNING and _is_pod_session(s)]
        if warm:
            self._reconcile_warm(warm, result)

        self._down_leaked_failed(result)

        # ไม่มีชื่อ cluster = record ที่ไม่ได้มาจาก launch จริง (เช่น seed) ไม่ใช่งานของ reconciler
        running = [
            s for s in active
            if s.status == SessionStatus.RUNNING and s.sky_cluster_name
        ]
        if not running:
            return result

        # AUTO = refresh เฉพาะ cluster ที่ตั้ง autostop ไว้ ซึ่ง lab ทุกตัวตั้ง ไม่ refresh
        # แล้ว API server จะยังเห็นเครื่องที่ skylet ลบตัวเองไปแล้วเป็น UP อยู่
        records = sky_call(lambda: sky.get(sky.status(
            cluster_names=[s.sky_cluster_name for s in running],
            refresh=sky.StatusRefreshMode.AUTO,
        )))
        alive = {r.get("name"): r.get("status") for r in records}
        for session in running:
            # AUTOSTOPPING ยังไม่นับว่าหาย เคยเห็นค้างสถานะนี้ตอน autostop ลบเครื่องไม่สำเร็จ
            if alive.get(session.sky_cluster_name) in (None, sky.ClusterStatus.STOPPED):
                self._end_session(session, SessionStatus.STOPPED, self._gone_reason(session))
                result["stopped"].append(session.sky_cluster_name)
        return result

    def _down_leaked_failed(self, result: dict) -> None:
        """session ที่ launch พังแต่ sky.down ตอนนั้นไม่สำเร็จ (ต่อ API server ไม่ได้) → เครื่องยังอยู่ ลบซ้ำ

        ดูเฉพาะที่จบภายใน LEAK_LOOKBACK เครื่องที่เก่ากว่านั้น autostop ลบไปแล้ว
        ถาม sky.status ไม่ได้ = ข้ามรอบนี้ (รอบหน้าลองใหม่)
        """
        since = datetime.utcnow() - LEAK_LOOKBACK
        failed = [
            s.sky_cluster_name for s in self.db.query(SessionModel).filter(
                SessionModel.status == SessionStatus.FAILED,
                SessionModel.sky_cluster_name.isnot(None),
                SessionModel.ended_at >= since,
            )
        ]
        result["leaked_downed"] = []
        if not failed:
            return
        try:
            records = sky_call(lambda: sky.get(sky.status(cluster_names=failed,
                                                          refresh=sky.StatusRefreshMode.NONE)))
        except Exception as e:
            logger.warning(f"[reconcile] cannot check failed clusters: {e}")
            return
        for record in records:
            name = record.get("name")
            logger.warning(f"[reconcile] cluster {name} of a failed session is still up, downing")
            self._down_quietly(name)
            result["leaked_downed"].append(name)

    def _reconcile_warm(self, sessions: list[SessionModel], result: dict) -> None:
        """session ของ warm pod: ไม่มี autostop ของ SkyPilot ต้องลบ pod เองเมื่อถึง expires_at
        และปิด session ที่ pod หายไปเอง (เครื่องดับ / มีคนลบ)

        ต่อ K3s ไม่ได้ = ไม่แตะ session เลยรอบนี้ (เหมือนตอน SkyPilot ล่ม)
        """
        try:
            warm = get_warm_pod_service()
        except Exception as e:
            logger.warning(f"[warm pod] reconcile skipped, K3s unavailable: {e}")
            return
        now = datetime.now(timezone.utc)
        for session in sessions:
            try:
                expires_at = session.expires_at
                if expires_at is not None and expires_at.tzinfo is None:
                    expires_at = expires_at.replace(tzinfo=timezone.utc)
                if expires_at is not None and now >= expires_at:
                    warm.delete_pod(session.k8s_pod_name)
                    self._end_session(session, SessionStatus.STOPPED, SessionEndReason.EXPIRED)
                    result["stopped"].append(session.k8s_pod_name)
                elif not warm.pod_exists(session.k8s_pod_name):
                    self._end_session(session, SessionStatus.STOPPED, SessionEndReason.LOST)
                    result["stopped"].append(session.k8s_pod_name)
            except Exception as e:
                logger.warning(f"[warm pod] reconcile {session.k8s_pod_name} failed: {e}")

    def delete_session(self, session_id: UUID) -> dict:
        """ลบ session - stop cluster (ถ้ายังรัน) และ soft delete"""
        
        session = self.session_repository.get_by_id(session_id)
        if not session:
            raise SessionNotFoundError(f"Session with id {session_id} not found")
        
        cluster_stopped = False
        if session.status in (SessionStatus.RUNNING, SessionStatus.PENDING):
            # RUNNING แต่ไม่มี sky_cluster_name = record ค้าง ไม่ใช่ cluster ที่รันอยู่จริง
            # เกิดได้จาก seed, จาก create ที่พังกลางทางก่อนบันทึกชื่อ cluster, หรือ
            # จากการแก้ DB ตรง ๆ
            #
            # เดิมโยน error ทิ้งตรงนี้ ทำให้ลบไม่ได้เลย แต่ create_session ก็ยังนับว่า
            # ผู้ใช้มี session RUNNING อยู่แล้วเลยตอบ 409 กลับมา ติดตายทั้งสองทาง
            # ทางเดียวที่ออกได้คือไปแก้ DB เอง ซึ่งไม่ควรเป็นคำตอบของ API
            #
            # ไม่มี cluster ก็แค่ไม่มีอะไรให้ปิด ปล่อยให้ไปลบต่อได้ตามปกติ
            if _is_pod_session(session):
                # ลบ pod แล้ว DaemonSet จะสร้างตัวใหม่ที่สะอาดให้คนถัดไปที่นั่งเครื่องนี้
                try:
                    get_warm_pod_service().delete_pod(session.k8s_pod_name)
                    cluster_stopped = True
                except Exception as e:
                    raise ClusterOperationError(
                        f"Failed to delete warm pod {session.k8s_pod_name}: {str(e)}"
                    )
            elif session.sky_cluster_name:
                try:
                    # sky.down คืน request_id ต้อง sky.get ถึงจะรู้ว่าลบเสร็จหรือพังจริง
                    sky_call(lambda: sky.get(sky.down(session.sky_cluster_name)))
                    cluster_stopped = True
                except ClusterDoesNotExist:
                    # autostop ลบไปเองแล้ว ไม่มีอะไรให้ปิด
                    pass
                except Exception as e:
                    raise ClusterOperationError(
                        f"Failed to stop cluster {session.sky_cluster_name}: {str(e)}"
                    )

            self._end_session(session, SessionStatus.STOPPED, SessionEndReason.USER_DELETE)

        self.session_repository.soft_delete(session)
        
        return {
            "session_id": session_id,
            "cluster_name": session.sky_cluster_name,
            "cluster_stopped": cluster_stopped,
        }