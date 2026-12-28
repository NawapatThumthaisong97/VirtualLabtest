"""
Application Settings
Load environment variables and configuration
"""
import ipaddress
import os
from datetime import datetime
from pydantic import BaseModel, field_validator, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict
from pydantic import Field
from typing import Literal, Optional


class PrewarmTarget(BaseModel):
    """image ที่ต้องมีอยู่บนทุก worker ในช่วง start_at ถึง end_at"""
    image: str
    start_at: datetime
    end_at: datetime

    @field_validator("start_at", "end_at")
    @classmethod
    def require_timezone(cls, value: datetime) -> datetime:
        # ไม่มี timezone จะไม่รู้ว่าเป็นเวลาไทยหรือ UTC ห่างกัน 7 ชม.
        if value.tzinfo is None:
            raise ValueError("ต้องใส่ timezone เช่น 2026-10-17T14:00:00+07:00")
        return value


class Settings(BaseSettings):
    """Application settings loaded from environment variables"""
    
    # App Settings
    APP_NAME: str = "FastAPI Backend"
    APP_VERSION: str = "1.0.0"
    DEBUG: bool = False
    ENVIRONMENT: str = "development"  # "development" or "production"
    API_PREFIX: str = "/api"
    
    # Database
    DATABASE_URL: str = "postgresql://user:password@localhost:5432/dbname"
    
    # Security
    SECRET_KEY: str = Field(min_length=32)
    ADMIN_SESSION_SECRET_KEY: str = Field(min_length=32)
    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 15
    REFRESH_TOKEN_EXPIRE_DAYS: int = 7
    # token ของตัวส่ง log SIEM (Vector / Falco / Sigma ใน namespace siem-system) ใช้ได้กับ POST /api/v1/logs อย่างเดียว
    # ว่าง = ปิด (ส่งได้เฉพาะ JWT admin) ต้องยาว ≥ 32 ตัว ไม่ใช่ SECRET_KEY — หลุดไปแย่สุดคือยิง log ปลอม
    SIEM_COLLECTOR_TOKEN: Optional[str] = None
    # ไฟล์ security log ของเว็บ (JSON ต่อบรรทัด) ให้ Vector ส่งเข้า SIEM ว่าง = ปิด ไม่ใส่ middleware เลย
    SECURITY_LOG_PATH: str = ""

    # Cookie Security Settings
    AUTH_COOKIE_SECURE: bool = False  # True ใน Production (HTTPS) / False ใน Dev (HTTP/Tailscale)
    AUTH_COOKIE_SAMESITE: str = "lax"  # "lax", "strict", "none"
    AUTH_COOKIE_DOMAIN: Optional[str] = None
    ACCESS_TOKEN_COOKIE_NAME: str = "access_token"
    REFRESH_TOKEN_COOKIE_NAME: str = "refresh_token"

    # University SSO (Google OAuth2 / OIDC) & Allowed Email Domains
    ALLOWED_EMAIL_DOMAINS_STR: str = "dome.tu.ac.th,tu.ac.th"
    GOOGLE_CLIENT_ID: Optional[str] = None
    GOOGLE_CLIENT_SECRET: Optional[str] = None
    GOOGLE_REDIRECT_URI: str = "http://localhost:8000/api/auth/sso/callback"
    GOOGLE_AUTH_URI: str = "https://accounts.google.com/o/oauth2/v2/auth"
    GOOGLE_TOKEN_URI: str = "https://oauth2.googleapis.com/token"
    GOOGLE_USERINFO_URI: str = "https://openidconnect.googleapis.com/v1/userinfo"
    GOOGLE_TOKENINFO_URI: str = "https://oauth2.googleapis.com/tokeninfo"

    # Thammasat University REST API (Active Directory Verify)
    TU_API_ENABLED: bool = True
    TU_API_URL: str = "https://restapi.tu.ac.th/api/v1/auth/Ad/verify"
    TU_API_APP_KEY: Optional[str] = None
    TAILSCALE_TRUSTED_PROXY_CIDRS_STR: str = ""
    
    # CORS - เก็บเป็น string คั่นด้วย comma แล้ว parse ใน code
    CORS_ORIGINS_STR: str = "http://localhost:3000,http://localhost:5173"

    # Storage - โฟลเดอร์ราก (relative กับที่รัน uvicorn) ที่เก็บไฟล์เอกสารแลป
    # ใช้ object key แบบเดียวกับ bucket (labs/{lab_id}/doc.pdf) ตั้งแต่ตอนนี้
    # วันที่ย้ายขึ้น S3/R2 จะได้ก๊อปไฟล์ขึ้นไปเฉย ๆ ไม่ต้องแตะ DB
    STORAGE_ROOT: str = "storage"
    # ไฟล์ของเว็บ (รูปปกวิชา / เอกสาร lab / เอกสารวิชา): local = disk ใต้ STORAGE_ROOT, s3 = bucket ของ terraform/storage
    STORAGE_BACKEND: str = "local"
    STORAGE_S3_BUCKET: Optional[str] = None
    # ว่าง = ใช้ AWS_REGION
    STORAGE_S3_REGION: Optional[str] = None
    # อายุ presigned GET ที่ backend ออกหลังเช็กสิทธิ์ (สั้นไว้ ลิงก์หลุดไปก็ใช้ได้ไม่นาน)
    STORAGE_PRESIGN_SECONDS: int = 300
    
    # Cloudflare R2
    R2_ACCOUNT_ID: Optional[str] = None
    R2_ACCESS_KEY_ID: Optional[str] = None
    R2_SECRET_ACCESS_KEY: Optional[str] = None
    R2_BUCKET_NAME: Optional[str] = None
    # ไม่ตั้ง = https://{R2_ACCOUNT_ID}.r2.cloudflarestorage.com
    R2_ENDPOINT_URL: Optional[str] = None
    # อายุ presigned PUT URL ของไฟล์ lab image (.tar) — R2 รับได้ 1 วินาทีถึง 7 วัน
    R2_PRESIGN_EXPIRES_SECONDS: int = Field(default=3600, ge=60, le=604800)
    # ต้องตรงกับ webhook_secret ใน terraform/cloudflare/r2-event-pipeline (Worker ส่งมาใน header Webhook-Secret)
    # ไม่ตั้ง = webhook ปฏิเสธทุก request
    R2_WEBHOOK_SECRET: Optional[str] = None
    # presigned URL เป็น PUT ครั้งเดียว R2 รับได้สูงสุด 5 GiB - 5 MiB ต่อ request (ใหญ่กว่านี้ต้อง multipart)
    LAB_IMAGE_MAX_ARCHIVE_BYTES: int = 5 * 1024**3 - 5 * 1024**2

    @property
    def r2_endpoint_url(self) -> Optional[str]:
        if self.R2_ENDPOINT_URL:
            return self.R2_ENDPOINT_URL
        if self.R2_ACCOUNT_ID:
            return f"https://{self.R2_ACCOUNT_ID}.r2.cloudflarestorage.com"
        return None
    
    # Redis (Optional)
    REDIS_URL: Optional[str] = "redis://localhost:6379/0"
    
    # Kubernetes Configuration (Optional)
    K8S_ENABLED: bool = True
    KUBECONFIG_PATH: Optional[str] = None
    K8S_DEFAULT_NAMESPACE: str = "default"
    K8S_TIMEOUT: int = 30
    
    # Docker Registry for SkyPilot
    DOCKER_REGISTRY_HOST: Optional[str] = None
    DOCKER_REGISTRY_PREFIX: Optional[str] = None

    # AWS (lab ที่ run_target = aws) ค่าตาม VPC vlab-ecr-pull ใน infra/ecr-pull-experiment
    AWS_REGION: str = "ap-southeast-1"
    AWS_LAB_AMI: Optional[str] = None          # AMI bake เช่น vlab-bake-0.12.3.post1-r2
    # ว่าง = เลือกเครื่องตาม CPU / RAM ของ lab image (app/utils/aws_instance.py) ใส่ชื่อ = ทุก lab ใช้ชนิดนี้
    AWS_INSTANCE_TYPE: Optional[str] = None
    AWS_DISK_SIZE: int = 30                    # ไม่ใส่ SkyPilot จะใช้ 256 GB
    # ใช้เฉพาะตอนตั้ง AWS_INSTANCE_TYPE: ค่า EC2 (on-demand) + ดิสก์ ต่อชั่วโมงของชนิดนั้น สำหรับหน้า admin billing
    # 0.1236 = m7i-flex.large $0.1197 + gp3 30 GB $0.0039
    AWS_HOURLY_PRICE_USD: float = 0.1236
    # budget AWS ต่อเดือน (USD) และเกณฑ์เตือน (%)
    AWS_MONTHLY_BUDGET_USD: float = 200.0
    AWS_BUDGET_ALERT_PCT: int = 80
    # ยอดจริงจาก Cost Explorer (วันละครั้ง ครั้งละ $0.01) แทนค่าประมาณของวันที่ผ่านไปแล้ว — ปิดไว้เป็นค่าเริ่มต้น
    # (เทส / dev ไม่ยิง AWS) prod เปิดผ่าน ansible บัญชีรวม → นับเฉพาะ resource ที่มี tag นี้
    AWS_COST_EXPLORER_ENABLED: bool = False
    AWS_COST_TAG_KEY: str = "skypilot-user"
    AWS_COST_TAG_VALUE: str = "vlab-backend"
    AWS_COST_LOOKBACK_DAYS: int = 62

    # เมลแจ้งผลจองห้อง (หน้า /admin/scheduler) — Gmail: บัญชีที่เปิด 2FA + App Password, smtp.gmail.com:587 STARTTLS
    # ไม่ตั้ง SMTP_USER = ไม่ส่ง (mail_status = skipped) — เปลี่ยนบัญชีผู้ส่งแก้แค่ค่าพวกนี้ใน group_vars/all.yml
    SMTP_HOST: str = "smtp.gmail.com"
    SMTP_PORT: int = 587
    SMTP_USER: Optional[str] = None
    SMTP_PASSWORD: Optional[str] = None
    MAIL_FROM_NAME: str = "Virtual Lab Team"
    # ช่วงเทส: ส่งทุกฉบับไปที่อยู่นี้แทนผู้รับจริง (บอกผู้รับจริงในเนื้อเมล) — prod ปล่อยว่าง
    MAIL_REDIRECT_TO: Optional[str] = None
    # ส่งได้เฉพาะผู้รับในรายการ (คั่นด้วย , : เมลเต็ม หรือ @โดเมน) — ว่าง = ไม่ส่งให้ใครเลยนอกจาก MAIL_REDIRECT_TO
    # "*" = ทุกคน (ใช้เมื่อบัญชีอาจารย์ใน DB เป็นของจริงทั้งหมดแล้ว — seed มีเมล @dome.tu.ac.th สมมติที่อาจเป็นของคนจริง)
    MAIL_ALLOWED_RECIPIENTS: str = ""
    # ต้องเป็นแบบ dual-stack (...dkr-ecr.<region>.on.aws) เพราะ private subnet ออกได้แค่ IPv6
    ECR_REGISTRY_HOST: Optional[str] = None
    # credential ที่ใช้ลบ image บน ECR (ไม่ตั้ง = ใช้ credential chain ของ AWS: env / profile / IAM role)
    # ต้องมีสิทธิ์ ecr:BatchDeleteImage, ecr:ListImages, ecr:DeleteRepository บน repository/vlab/*
    AWS_ECR_ACCESS_KEY_ID: Optional[str] = None
    AWS_ECR_SECRET_ACCESS_KEY: Optional[str] = None

    # ทุกกี่วินาทีให้ backend เช็กว่าเครื่องของ session ที่ RUNNING ยังอยู่ไหม (0 = ปิด)
    SESSION_RECONCILE_INTERVAL_SECONDS: int = 60

    # Default Run Target
    DEFAULT_RUN_TARGET: str = "aws"
    DEV_DEFAULT_NODE: Optional[str] = None
    # Sensorstream (docs/SENSORSTREAM_API.md) stack ที่ยังไม่ลบต่อคน (admin ไม่จำกัด)
    SENSORSTREAM_MAX_STACKS: int = 3
    # ของที่ JSON ของ FaaSr ชี้ไป (ไม่มี key) ค่าเริ่มต้น = ของที่ Phase 3 รันผ่านแล้ว (sensorstream/workflows/)
    SENSORSTREAM_S3_BUCKET: str = "sensorstream-568318158381"
    SENSORSTREAM_S3_REGION: str = "us-east-1"
    SENSORSTREAM_LAMBDA_REGION: str = "us-east-1"
    SENSORSTREAM_LAMBDA_IMAGE: str = "568318158381.dkr.ecr.us-east-1.amazonaws.com/sensorstream-faasr-lambda"
    SENSORSTREAM_OW_ENDPOINT: str = "http://172.17.0.1:3233"
    SENSORSTREAM_GH_USER: str = "Petewresker"
    SENSORSTREAM_GH_REPO: str = "sensorstream-faasr"
    SENSORSTREAM_GH_BRANCH: str = "main"
    # โค้ด R ที่ FaaSr ดึงไปรัน ปักไว้ที่ commit (ต้องเป็นตัวที่รับ prefix แล้ว PR 4-1)
    SENSORSTREAM_FUNCTIONS_REPO: str = "https://github.com/NawapatThumthaisong97/VirtualLabtest"
    SENSORSTREAM_FUNCTIONS_REF: str = "7c641fb543b9767aa1207d7d58c40861503d7e96"

    # Deploy (PR 4-6, docs/SENSORSTREAM_DEPLOY.md) ปิดไว้ = deploy / ออกรหัสตอบ 503 ไม่แตะ cloud
    SENSORSTREAM_ENABLED: bool = False
    # key ของ IAM user sensorstream-backend (ไม่ใช่ key ของ R2 / AWS ตัวอื่นของเว็บ)
    SENSORSTREAM_AWS_ACCESS_KEY_ID: str = ""
    SENSORSTREAM_AWS_SECRET_ACCESS_KEY: str = ""
    # token sensorstream-backend: Contents + Workflows write บน sensorstream-stacks / sensorstream-faasr
    SENSORSTREAM_GH_TOKEN: str = ""
    SENSORSTREAM_STACKS_REPO: str = "Petewresker/sensorstream-stacks"
    SENSORSTREAM_LAMBDA_IMAGE_TAG: str = "2.1.0-2"
    SENSORSTREAM_LAMBDA_ROLE_ARN: str = "arn:aws:iam::568318158381:role/sensorstream-lambda"
    SENSORSTREAM_LAMBDA_MEMORY_MB: int = 512
    # image ของ GitHub Actions ล็อกด้วย digest (เหมือน sensorstream/actions/sensorstream-bear-report.yml)
    SENSORSTREAM_ACTIONS_IMAGE: str = (
        "ghcr.io/faasr/github-actions-r@sha256:dd40dc9dd7dba3e69283ffe3cce0c13ffc5da9699f2d14aabaee6b689a978bdb"
    )
    SENSORSTREAM_CONTROL_KEY: str = "control/stacks.json"
    # ทุกกี่วินาทีให้ reconciler หยิบ job deploy ที่รออยู่ (0 = ปิด)
    SENSORSTREAM_RECONCILE_INTERVAL_SECONDS: int = 5

    # Lab image scan (docs/LAB_IMAGE_SCAN_ARCHITECTURE.md) ปิดไว้เป็นค่าเริ่มต้น
    # เปิดแล้ว backend จะรัน scan reconciler (ต้องมี K8S_ENABLED ด้วย)
    LAB_IMAGE_SCAN_ENABLED: bool = False
    SCAN_NAMESPACE: str = "vlab-scan"
    # ทุกกี่วินาทีให้ reconciler เก็บผล / เปิด Job ใหม่ / เก็บกวาด (0 = ปิด)
    SCAN_RECONCILE_INTERVAL_SECONDS: int = 15
    # Job สแกนที่รันพร้อมกันได้สูงสุด ที่เหลือรอเป็น QUEUED
    SCAN_MAX_CONCURRENT: int = 2
    # เปิด Job ได้กี่ครั้งต่อไฟล์หนึ่งไฟล์ ก่อนเป็น ERROR (Job ล้ม / หาย / ERROR ชั่วคราว)
    SCAN_MAX_ATTEMPTS: int = 2
    # RUNNING นานกว่านี้โดยที่ Job ยังไม่จบ ถือว่าค้าง (ควร >= activeDeadlineSeconds ของ Job + เผื่อ)
    SCAN_JOB_DEADLINE_SECONDS: int = 1800
    # FAILED / ERROR เก็บไว้กี่วันให้อาจารย์ดูเหตุผล ก่อน reject_image (ลบแถว + tar) 0 = ลบในรอบถัดไป
    SCAN_FAILED_RETENTION_DAYS: int = 7
    # image ของ runner (docs/SCAN_RUNNER_IMAGE.md) ปกติไม่ต้องตั้ง: ใช้ <DOCKER_REGISTRY_HOST>/vlab/scan-runner:<VERSION>
    # ที่ role Ansible scan-runner-image push ไว้ (tag นั้น immutable) ตั้งเองได้ถ้าอยากอ้างด้วย digest
    SCAN_RUNNER_IMAGE: Optional[str] = None
    SCAN_RUNNER_VERSION: str = "1.2.0"  # ต้องตรงกับ scan_runner_version ใน ansible/roles/scan-runner-image/defaults
    # camp registry แยก pull (DOCKER_REGISTRY_HOST, ไม่มี auth) กับ push (ต้อง login)
    # ไม่ตั้ง REGISTRY_PUSH_HOST = host ของ DOCKER_REGISTRY_HOST + REGISTRY_PUSH_PORT
    REGISTRY_PUSH_HOST: Optional[str] = None
    REGISTRY_PUSH_PORT: int = 5002
    # Secret (kubernetes.io/basic-auth) ใน SCAN_NAMESPACE ที่ Ansible role k3s-server สร้าง backend ไม่ต้องรู้รหัส
    SCAN_PUSH_SECRET: str = "registry-push"
    # Pod สแกนต้องรันบน master: ACL ของ Tailscale ให้แค่ master push เข้า registry ได้
    # (traffic ของ Pod ออกไปด้วย IP ของ node) ว่าง {} = ไม่บังคับ
    SCAN_NODE_SELECTOR: dict[str, str] = {"node-role.kubernetes.io/control-plane": "true"}
    # อายุ presigned GET ที่ Pod ใช้โหลด tar (ต้อง > เวลารอ schedule + เวลาโหลด)
    SCAN_DOWNLOAD_URL_TTL_SECONDS: int = 3600
    # ช่องโหว่ระดับนี้ขึ้นไปที่มีเวอร์ชันแก้แล้ว = FAIL (CRITICAL / HIGH / MEDIUM / LOW)
    SCAN_FAIL_SEVERITY: str = "CRITICAL"
    # พื้นที่ /work ของ Pod (tar + Trivy DB) ควรประมาณ 2 เท่าของ tar ใหญ่สุด
    SCAN_WORK_SIZE_LIMIT: str = "15Gi"
    # PriorityClass ต่ำ ให้ Job ถูกเบียดก่อน lab ของนักศึกษา (ไม่ตั้ง = ไม่ใส่)
    # (สร้างโดย k8s/scan-namespace.yaml ที่ Ansible apply ให้ตอนรัน role k3s-server)
    SCAN_PRIORITY_CLASS: Optional[str] = "vlab-scan"
    # หน้า admin การ์ด System status: ตรวจ backend / k8s / registry / SkyPilot / AWS ทุกกี่วินาที (0 = ปิด)
    HEALTH_CHECK_INTERVAL_SECONDS: int = 300
    # เก็บผลตรวจย้อนหลังกี่วัน (job ลบของเก่าทุกรอบ ตารางไม่บวม)
    HEALTH_CHECK_RETENTION_DAYS: int = 7
    # เก็บ Log ในตาราง infrastructure_logs ย้อนหลังกี่วัน (job ช่วยเคลียร์ของเก่าทุกรอบ)
    INFRASTRUCTURE_LOG_RETENTION_DAYS: int = 30
    # ตอบช้ากว่านี้ (ms) = degraded
    HEALTH_CHECK_SLOW_MS: int = 2000

    # Pre-pull image ลงทุก worker ก่อนคาบ (DaemonSet) ปิดไว้เป็นค่าเริ่มต้น ต้องสั่งเปิดเองเท่านั้น
    # เพราะเครื่องในห้องแลปจริงยังไม่รู้ว่าจะเปิดเครื่องตอนไหน (boot อัตโนมัติ / Deep Freeze ล้างดิสก์)
    # ถ้า scheduler รันเองตลอดจะ pull ใส่เครื่องที่ไม่พร้อม หรือ pull ทิ้งเปล่า ๆ
    PREWARM_ENABLED: bool = False
    # ทุกกี่วินาทีให้ scheduler เทียบ (มีผลเมื่อ PREWARM_ENABLED=true)
    PREWARM_INTERVAL_SECONDS: int = 60
    # เริ่ม pull ก่อน class_slots.starts_at กี่นาที (ลบ DaemonSet ตอน ends_at)
    PREWARM_LEAD_MINUTES: int = 30
    # worker ที่หลุด (NotReady) ไม่เกินกี่นาทียังนับว่าต้องมี image (slot จะยังไม่ READY จนกว่าจะกลับมา)
    # หลุดนานกว่านี้ถือว่าปิดเครื่องไปแล้ว ไม่นับ (เช่น workerfilm ที่ NotReady มาหลายสัปดาห์)
    PREWARM_NODE_GRACE_MINUTES: int = 5

    # Warm pod: รัน lab จริงรอไว้บนเครื่องแลปช่วงคาบ (1 เครื่อง = 1 pod) กด Start จากเครื่องนั้นได้ pod ทันที
    # ปิดไว้เป็นค่าเริ่มต้นแยกจาก PREWARM_ENABLED เพราะกิน CPU / RAM จริงทุกเครื่องตลอดคาบ
    # scheduler สร้าง / ลบ DaemonSet ให้เมื่อเปิดทั้ง PREWARM_ENABLED และตัวนี้ ส่วน launch ใช้ตัวนี้ตัวเดียว
    WARM_POD_ENABLED: bool = False
    # กด Start ตอนที่ warm pod ตัวใหม่ยังไม่ Ready (DaemonSet เพิ่งสร้างแทนตัวที่คนก่อนปิด) รอตัวนั้นกี่วินาที
    # ไม่รอ = ไปสร้าง pod อีกตัวชนกับ warm pod ที่จองที่ไว้ → เครื่องเต็ม (docs/archive/LAB_DIRECT_POD.md)
    WARM_POD_WAIT_SECONDS: int = 60

    # กดจากเครื่องแลปแต่ไม่มี warm pod: "pod" = สร้าง pod ตรงด้วย k8s API บนเครื่องนั้น (ไม่ต้องลงของ ไม่กี่วินาที)
    # "skypilot" = ทางเดิม SkyPilot in-cluster pin เครื่องนั้น (ลง apt / runtime / Ray ทุกครั้ง 3–5 นาที) เก็บไว้เป็นทางสำรอง
    LAB_MACHINE_LAUNCH: Literal["pod", "skypilot"] = "pod"
    # รอ pod ตรง Ready สูงสุดกี่วินาที (รวม pull image ตอนไม่มีคาบ ~700 MB จาก registry ในบ้าน)
    DIRECT_POD_READY_TIMEOUT: int = 180
    # AWS: หลัง docker run รอให้ทุก port ของ lab ตอบได้นานสุดกี่วินาที ไม่ทัน = setup ล้ม, session FAILED, เครื่องถูกลบ
    # (docs/LAB_IMAGE_UPLOAD.md P2-5) ต้องรวมกับเวลา pull แล้วไม่เกิน JOB_START_TIMEOUT (10 นาที)
    AWS_LAB_READY_TIMEOUT: int = 180
    # Preview: อาจารย์ / admin ทดลองเปิด lab (แม้ยังเป็น draft) บน AWS เครื่องอยู่ได้กี่นาทีแล้วถูกลบเอง
    # (docs/LAB_IMAGE_UPLOAD.md Phase 5) เปิดเครื่อง + pull ~3 นาที เหลือให้ลองใช้ ~7 นาที
    LAB_PREVIEW_MINUTES: int = 10

    # คาบ online (docs/AWS_PRELAUNCH.md): เปิด EC2 รอไว้ให้นักศึกษาทุกคนที่ลงทะเบียนก่อนคาบ
    # ปิดไว้เป็นค่าเริ่มต้น เพราะเปิดแล้วเสียเงิน AWS จริงทุกคาบ online ทำงานใน scheduler รอบเดียวกับ prewarm
    PRELAUNCH_ENABLED: bool = False
    # เปิด EC2 ก่อน class_slots.starts_at กี่นาที (launch ใช้ ~1.5–2 นาที เผื่อพลาดแล้วลองใหม่ได้)
    PRELAUNCH_LEAD_MINUTES: int = 10
    # หลังคาบเริ่มกี่นาที ใครยังไม่กด Start → sky down คืนเครื่อง (กดทีหลังได้ Sky launch ปกติ)
    PRELAUNCH_CLAIM_MINUTES: int = 15
    # launch พร้อมกันได้กี่เครื่อง (SkyPilot API server รับงานยาวพร้อมกันได้จำกัด)
    PRELAUNCH_MAX_PARALLEL: int = 5

    # lab gateway (docs/AWS_LAB_GATEWAY.md): lab AWS ได้ลิงก์ https://l-<token>-<port>.<domain>
    # Traefik บน vlab-ts-router ดึงตาราง route จาก /api/internal/v1/gateway/routes
    # ปิด = endpoint ของ lab AWS เป็น private IP (http://10.10.2.x) แบบเดิม
    LAB_GATEWAY_ENABLED: bool = False
    LAB_GATEWAY_DOMAIN: str = ""                      # เช่น bell-lab.space
    # Traefik ส่งมาใน header X-Gateway-Token ต้อง ≥ 32 ตัวเมื่อเปิด (หลุด = เห็น token ในลิงก์ lab ของทุกคน)
    LAB_GATEWAY_TOKEN: str = ""
    # เปิดผ่าน gateway ได้เฉพาะพอร์ตในช่วงนี้ (กัน 22 ฯลฯ ออกอินเทอร์เน็ต) ต้องตรงกับ SG ของ router
    LAB_GATEWAY_PORT_MIN: int = 3000
    LAB_GATEWAY_PORT_MAX: int = 9999
    # upstream ที่ Traefik ส่งต่อได้ = subnet ของเครื่อง lab บน AWS เท่านั้น (กัน router ถูกใช้ไปที่อื่น)
    LAB_GATEWAY_UPSTREAM_CIDRS_STR: str = "10.10.2.0/24,10.10.3.0/24"

    # กันเครื่องอื่นเปิด lab ของเรา (นักศึกษาเครื่องข้าง ๆ เปิด IDE ผ่าน Tailscale IP ได้)
    # - warm pod: hostPort ผูกกับ 127.0.0.1 → เปิดได้แค่ http://localhost:<port> บนเครื่องนั้น
    # - launch ผ่าน SkyPilot จากเครื่องแลป: บังคับ pod ลงเครื่องที่กด Start (nodeSelector)
    # - pod ของ lab ทั้งสองแบบติด label vlab/lab=true ให้ NetworkPolicy vlab-lab-isolation ปิดขาเข้า
    #   (k8s/lab-isolation-networkpolicy.yaml) กันการเข้าทาง pod IP จากเครื่องอื่นผ่าน flannel
    # ปิดไว้เป็นค่าเริ่มต้นจนกว่าจะทดลองครบ (docs/archive/DaemonSetsExperiment.md หัวข้อ Exp4)
    LAB_ISOLATION_ENABLED: bool = False
    # root ใน lab ไม่ใช่ root ของเครื่อง (docs/LAB_IMAGE_UPLOAD.md Phase 6 ชั้น 2) kernel ของ worker ต้อง >= 6.3
    # มีผลกับ warm pod และ pod ตรง ไม่รวม pod ที่ SkyPilot สร้าง ปิดไว้จนกว่าจะลองบนเครื่องแลปจริง
    LAB_USER_NAMESPACES: bool = False
    # กำหนดเวลาเองเพิ่มจาก class_slots เป็น JSON ใน .env (ไว้ทดลอง) เวลาต้องมี timezone เช่น
    # PREWARM_TARGETS=[{"image":"100.127.74.48:5001/vlab/hello:v1","start_at":"2026-10-17T14:00:00+07:00","end_at":"2026-10-17T15:00:00+07:00"}]
    PREWARM_TARGETS: list[PrewarmTarget] = []

    # SkyPilot API server กลาง (helm บน master เช่น https://skypilot.bell-lab.space) + token ของ service account
    # ไม่ตั้ง = ใช้ API server ในเครื่อง (127.0.0.1:46580) เหมือนเดิม
    # sky SDK อ่านค่าจาก os.environ เท่านั้น ดู export_skypilot_env ข้างล่าง
    SKYPILOT_API_SERVER_ENDPOINT: Optional[str] = None
    SKYPILOT_SERVICE_ACCOUNT_TOKEN: Optional[str] = None

    @field_validator("AUTH_COOKIE_DOMAIN", mode="before")
    @classmethod
    def clean_cookie_domain(cls, v):
        if not v or not isinstance(v, str):
            return None
        v = v.split("#")[0].strip()
        return v if v else None

    @field_validator("ENVIRONMENT", mode="before")
    @classmethod
    def clean_environment(cls, v):
        if isinstance(v, str):
            return v.split("#")[0].strip()
        return v

    @field_validator("AUTH_COOKIE_SAMESITE", mode="before")
    @classmethod
    def clean_cookie_samesite(cls, v):
        if isinstance(v, str):
            v = v.split("#")[0].strip().lower()
            return v or "lax"
        return v

    @field_validator("LAB_GATEWAY_DOMAIN", mode="before")
    @classmethod
    def clean_lab_gateway_domain(cls, v):
        # ".bell-lab.space" / "Bell-Lab.Space # comment" → "bell-lab.space"
        if isinstance(v, str):
            return v.split("#")[0].strip().strip(".").lower()
        return v

    @model_validator(mode="after")
    def check_lab_gateway(self):
        # ตั้งผิดตอนเปิด = backend ไม่ start ดีกว่ารันต่อแบบไม่ปลอดภัย (แนวเดียวกับ SECRET_KEY)
        # ตรวจข้ามหลาย field จึงใช้ model_validator ไม่ใช่ Field(min_length) — ตอนปิด token ต้องว่างได้
        if not self.LAB_GATEWAY_ENABLED:
            return self
        if not self.LAB_GATEWAY_DOMAIN:
            raise ValueError("LAB_GATEWAY_DOMAIN is required when LAB_GATEWAY_ENABLED=true")
        if len(self.LAB_GATEWAY_TOKEN) < 32:
            raise ValueError("LAB_GATEWAY_TOKEN must be at least 32 characters when LAB_GATEWAY_ENABLED=true")
        if not (1 <= self.LAB_GATEWAY_PORT_MIN <= self.LAB_GATEWAY_PORT_MAX <= 65535):
            raise ValueError("LAB_GATEWAY_PORT_MIN/MAX must satisfy 1 <= MIN <= MAX <= 65535")
        if not self.lab_gateway_upstream_cidrs:
            raise ValueError("LAB_GATEWAY_UPSTREAM_CIDRS_STR must contain at least one CIDR")
        return self

    model_config = SettingsConfigDict(
        env_file=os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))), ".env"),
        env_file_encoding="utf-8",
        case_sensitive=True,
        extra="ignore",
    )
    
    @property
    def scan_runner_image(self) -> Optional[str]:
        """image ที่ Pod สแกนใช้: ค่าที่ตั้งเอง หรือสร้างจาก registry + เวอร์ชัน (None = ยังไม่มี registry)"""
        if self.SCAN_RUNNER_IMAGE:
            return self.SCAN_RUNNER_IMAGE
        if self.DOCKER_REGISTRY_HOST:
            return f"{self.DOCKER_REGISTRY_HOST}/vlab/scan-runner:{self.SCAN_RUNNER_VERSION}"
        return None

    @property
    def registry_push_host(self) -> Optional[str]:
        """host:port ที่ Pod สแกน push ผลที่ผ่าน (None = ยังไม่มี registry)"""
        if self.REGISTRY_PUSH_HOST:
            return self.REGISTRY_PUSH_HOST
        if self.DOCKER_REGISTRY_HOST:
            host = self.DOCKER_REGISTRY_HOST.rsplit(":", 1)[0]
            return f"{host}:{self.REGISTRY_PUSH_PORT}"
        return None

    @property
    def cors_origins(self) -> list:
        """Parse CORS origins from comma-separated string"""
        return [origin.strip() for origin in self.CORS_ORIGINS_STR.split(",")]

    @property
    def allowed_email_domains(self) -> list[str]:
        """Parse allowed university email domains from comma-separated string"""
        return [
            domain.strip().lower().lstrip("@")
            for domain in self.ALLOWED_EMAIL_DOMAINS_STR.split(",")
            if domain.strip()
        ]

    @property
    def tailscale_trusted_proxy_cidrs(self) -> list[str]:
        return [
            cidr.strip()
            for cidr in self.TAILSCALE_TRUSTED_PROXY_CIDRS_STR.split(",")
            if cidr.strip()
        ]

    @property
    def lab_gateway_upstream_cidrs(self) -> list[ipaddress.IPv4Network | ipaddress.IPv6Network]:
        """subnet ที่ Traefik ส่งต่อได้ CIDR ผิดรูปแบบ → ValueError (validator ตอน start จับให้เมื่อเปิด gateway)"""
        return [
            ipaddress.ip_network(cidr.strip())
            for cidr in self.LAB_GATEWAY_UPSTREAM_CIDRS_STR.split(",")
            if cidr.strip()
        ]
    
    @property
    def is_production(self) -> bool:
        """Check if running in production environment"""
        return self.ENVIRONMENT.lower() == "production"
    
    @property
    def is_development(self) -> bool:
        """Check if running in development environment"""
        return self.ENVIRONMENT.lower() == "development"


SKYPILOT_ENV_KEYS = ("SKYPILOT_API_SERVER_ENDPOINT", "SKYPILOT_SERVICE_ACCOUNT_TOKEN")


def export_skypilot_env(s: Settings) -> None:
    """ส่งค่า SkyPilot จาก .env ไปที่ os.environ ให้ sky SDK เห็น

    pydantic อ่าน .env เข้า settings แต่ไม่ export ออก process env และ sky SDK cache endpoint
    ไว้ตั้งแต่เรียกครั้งแรก จึงต้องทำตอนโหลด settings (ก่อนโค้ดไหนเรียก sky)
    ค่าที่อยู่ใน environ แล้วชนะ (เช่น docker compose env_file หรือ export เองใน shell)
    """
    for key in SKYPILOT_ENV_KEYS:
        value = getattr(s, key)
        if value:
            os.environ.setdefault(key, value)


# Global settings instance
settings = Settings()
export_skypilot_env(settings)
