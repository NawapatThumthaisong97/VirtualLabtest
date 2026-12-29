# ARCHITECTURE.md: Virtual Lab

> **Last updated:** 2026-12-30, checked against `main` at commit `e88bc24`
> **Scope:** what the code in this repository builds and configures. It does not prove what is running on the real machines today.
> **Maintainer:** Platform Team

How to read the status words in this file:

| Word | Meaning |
|---|---|
| **Built** | The code is in `main` and is part of the normal deployment |
| **Built, off by default** | The code is in `main`, but a setting must be turned on first |
| **Manual** | The files are in the repository, but nothing in `ansible/site.yml` applies them |
| **Planned** | Only a design document exists |

## Contents

1. [What the system does](#1-what-the-system-does)
2. [System overview](#2-system-overview)
3. [Technology stack](#3-technology-stack)
4. [Web portal](#4-web-portal)
5. [Starting a lab](#5-starting-a-lab)
6. [Class schedules and warm-up](#6-class-schedules-and-warm-up)
7. [Lab image pipeline](#7-lab-image-pipeline)
8. [On-premises cluster](#8-on-premises-cluster)
9. [AWS](#9-aws)
10. [Networking](#10-networking)
11. [Authentication and credentials](#11-authentication-and-credentials)
12. [Monitoring and SIEM](#12-monitoring-and-siem)
13. [Sensorstream](#13-sensorstream)
14. [Deployment](#14-deployment)
15. [CI](#15-ci)
16. [Architectural constraints](#16-architectural-constraints)
17. [Not built or not deployed](#17-not-built-or-not-deployed)
18. [Repository structure](#18-repository-structure)

---

## 1. What the system does

Virtual Lab is a web platform for hands-on classes. An instructor uploads a container image and publishes it as a lab. A student presses Start and gets a private running copy of it, opened in the browser.

A lab runs in one of two places:

- **On the lab computer the student is sitting at.** Lab computers are workers in an on-premises K3s cluster.
- **On an AWS EC2 instance**, when the student is anywhere else or the class is online.

| Role | Main tasks |
|---|---|
| Student | Join courses, start and stop labs, read lab documents |
| Instructor | Manage courses, upload images, build and preview labs, request class bookings |
| Admin | Approve bookings, manage schedules, watch machines, cost, logs and security |

Every signed-in role can also open Sensorstream, a separate module for sensor data workflows ([section 13](#13-sensorstream)).

---

## 2. System overview

```mermaid
flowchart TB
    LabPC["Student at a lab computer"]
    Remote["Student elsewhere"]
    Staff["Instructor or admin"]

    subgraph TS["Tailscale network"]
        subgraph WEB["Web service VM (Docker Compose)"]
            FE["Frontend<br/>nginx :80"]
            BE["Backend<br/>FastAPI :8000"]
            DB[("PostgreSQL 17")]
        end
        subgraph K3S["K3s cluster"]
            MASTER["Master<br/>K3s server, SkyPilot API server,<br/>image scan Jobs, SIEM (optional)"]
            WORKER["Workers = lab computers<br/>lab pods"]
        end
        REG["Registry machine<br/>pull :5001, push :5002"]
    end

    subgraph AWS["AWS ap-southeast-1, VPC 10.10.0.0/16"]
        ROUTER["Router EC2<br/>Tailscale subnet router,<br/>lab gateway (optional)"]
        EC2["Lab EC2 instances<br/>private subnets"]
        ECR["ECR"]
    end

    subgraph CF["Cloudflare"]
        R2["R2 upload bucket"]
        TUN["Tunnels"]
    end

    LabPC --> FE
    LabPC --> BE
    LabPC -->|"localhost"| WORKER
    Remote --> FE
    Remote --> BE
    Staff --> FE
    Staff --> BE
    Staff -->|"presigned upload"| R2
    BE --> DB
    BE -->|"Kubernetes API"| MASTER
    BE -->|"SkyPilot :30880"| MASTER
    MASTER --- WORKER
    MASTER -->|"SSH through the router"| ROUTER
    ROUTER --> EC2
    MASTER -->|"scan Job reads"| R2
    MASTER -->|"push approved images"| REG
    WORKER -->|"pull"| REG
    REG -->|"ecr-sync"| ECR
    EC2 -->|"pull"| ECR
    Remote -->|"HTTPS, when the lab gateway is on"| TUN
    TUN --> ROUTER
```

The web portal is published on the web VM's Tailscale address only. A student outside the lab room must therefore be able to reach that address. A public portal is planned, not built. The lab gateway makes the *labs* public, not the portal.

---

## 3. Technology stack

| Layer | Technology | Notes |
|---|---|---|
| Frontend | React 19, TypeScript 6, Vite 8, Tailwind CSS 4 | Static single-page app served by nginx. React Router 7, TanStack Query 5, Zustand 5 |
| Backend | Python 3.12, FastAPI, SQLAlchemy 2, Alembic, Pydantic 2 | One process that also runs the background loops |
| Database | PostgreSQL 17 | Application data, session state, locks between backends |
| Orchestration | K3s v1.35.5+k3s1 | One server, lab computers as agents |
| Cloud launch | SkyPilot 0.12.3 (client `0.12.3.post1`) | Central API server on the K3s master, installed with Helm |
| Cloud compute | AWS EC2 on-demand | Private subnets in `ap-southeast-1` |
| Private network | Tailscale (WireGuard) | Between all machines, and into the AWS VPC through one router |
| Image storage | Docker Registry 2.8.3 on-premises, Amazon ECR | ECR is a copy for AWS labs |
| Upload storage | Cloudflare R2 | Holds image archives until they are scanned |
| Image scan | skopeo, Trivy 0.76.1 | Kubernetes Jobs in namespace `vlab-scan` |
| Public access to labs | Cloudflare Tunnel, Traefik 3.7.16 | Built, off by default |
| Security monitoring | Falco, Vector, NATS JetStream, VictoriaLogs, Grafana, Sigma rules | Built, off by default |
| Provisioning | Ansible, Terraform | Terraform is run by hand |
| CI | GitHub Actions | Tests and checks only. No workflow deploys |

There is no Redis, Celery or other job broker. The `redis` and `slowapi` packages and a `REDIS_URL` setting exist, but the application code does not use them. NATS is used only inside the SIEM.

---

## 4. Web portal

Code: `web-portal/`

### 4.1 Frontend

The browser loads the app from nginx and calls the backend directly at the address in `VITE_API_URL`. That address, and the Grafana address in `VITE_SIEM_GRAFANA_URL`, are fixed when the frontend is built.

| Area | Main routes |
|---|---|
| Sign-in | `/login`, `/auth/callback` |
| Student | `/`, `/courses`, `/labs/:labId`, `/guide` |
| Instructor (admins too) | `/instructor/build`, `/instructor/labs`, `/instructor/courses`, `/instructor/schedule`, `/instructor/docs` |
| Admin | `/admin`, `/admin/scheduler`, `/admin/logs`, `/admin/security`, `/admin/monitor` |
| Any signed-in user | `/sensorstream` and its designer and stack pages |

### 4.2 Backend

Requests go through these layers:

```
routes -> controllers -> services -> repositories -> models -> PostgreSQL
                             |
                             +-> adapters -> SkyPilot, Kubernetes, ECR, R2, S3, Google, Sensorstream cloud
```

The API prefix is `/api`. `/health` is the health check. On the backend, `/admin` is a SQLAdmin console for database records. It is separate from the frontend's `/admin` pages.

| API group | Purpose |
|---|---|
| `/api/auth` | Sign-in, Google SSO, token refresh, sign-out |
| `/api/sessions`, `/api/labs/{id}/preview` | Start, list and stop labs. Instructor preview |
| `/api/courses`, `/api/labs`, `/api/lab-image` | Courses, labs, documents, image upload |
| `/api/v1/bookings` | Instructor class bookings |
| `/api/v1/admin/*` | Schedules, bookings, machines, system status, billing, cloud switch, logs |
| `/api/v1/sensorstream` | Sensorstream stacks |
| `/api/internal/v1/gateway/routes` | Route table that the lab gateway reads |

### 4.3 Background loops

The backend process runs these as asyncio tasks. Blocking work is moved to threads. The prewarm, scan and Sensorstream loops start only when their feature is turned on.

| Loop | Default interval | Job |
|---|---|---|
| Session reconciler | 60 s | Closes sessions whose machine has expired or disappeared, cleans up leftover clusters |
| Prewarm scheduler | 60 s | Prepares images, warm pods and prelaunched EC2 instances for classes |
| Scan reconciler | 15 s | Starts image scan Jobs and records their results |
| Health checker | 300 s | Checks the database, K3s, registry, SkyPilot and AWS. Keeps 7 days of results |
| Sensorstream reconciler | 5 s | Works through deploy and delete jobs |

The session, prewarm, scan and Sensorstream loops take a PostgreSQL advisory lock, so two backend processes do not run the same round at once.

### 4.4 Data

| Group | Tables |
|---|---|
| People and access | `users`, `roles`, `permissions`, `user_roles`, `role_permissions` |
| Teaching | `courses`, `course_images`, `course_documents`, `enrollments`, `labs`, `lab_images`, `lab_progress`, `announcements` |
| Running labs | `sessions`, `usage_records` |
| Classes | `booking_requests`, `class_schedules`, `class_slots` |
| Operations | `health_checks`, `infrastructure_logs`, `cloud_controls`, `aws_daily_costs`, `billing_reports` |
| Quotas | `quotas`, `quota_reservations` (not part of the Start flow) |
| Sensorstream | `sensorstream_stacks`, `sensorstream_revisions`, `sensorstream_resources`, `sensorstream_jobs`, `sensorstream_devices` |

Alembic migrations define the schema. Uploaded documents and pictures are kept on local disk by default. They can be kept in a private S3 bucket instead (`STORAGE_BACKEND=s3`), where downloads use presigned links that last 300 seconds.

---

## 5. Starting a lab

Code: `web-portal/backend/app/services/session_service.py`

`POST /api/sessions` is a normal blocking call. It answers `201` when the lab is ready, or an error. There is no job queue and no live log stream.

### 5.1 Where the lab runs

The backend compares the caller's IP address with the internal IPs of the Ready K3s workers. It uses the real connection address and ignores `X-Forwarded-For`, which is why the backend container runs in host network mode.

| Situation | Runs on |
|---|---|
| The course has an online class right now | AWS, even from a lab computer |
| Start was pressed on a lab computer | That same computer |
| Start was pressed anywhere else | AWS (`DEFAULT_RUN_TARGET=aws`) |

This is a choice by location, **not a fallback**. If a lab computer has no room, Start returns an error. It does not move to AWS. The older per-lab field `labs.run_target` is no longer used for this decision.

### 5.2 Sequence

```mermaid
flowchart TD
    A["POST /api/sessions"] --> B{"Lab published and<br/>student enrolled?"}
    B -- no --> X["Error"]
    B -- yes --> C{"Prelaunched EC2<br/>waiting for this student?"}
    C -- yes --> C1["Claim it"] --> R["201 with lab endpoints"]
    C -- no --> D{"Lab already running<br/>for this student?"}
    D -- yes --> X
    D -- no --> E{"Image approved?"}
    E -- no --> X
    E -- yes --> F{"Where to run"}
    F -- "lab computer" --> G{"Warm pod ready,<br/>or ready within 60 s?"}
    G -- yes --> G1["Claim the warm pod"] --> R
    G -- no --> G2["Create a pod on this computer<br/>(up to 180 s)"] --> R
    F -- AWS --> H{"Cloud switch on?"}
    H -- no --> X
    H -- yes --> H1["SkyPilot launches EC2, pulls the image<br/>from ECR and waits for all ports"] --> R
```

### 5.3 On a lab computer

- A **warm pod** is a copy of the lab already running on the computer. Claiming one is the fastest path.
- Without one, the backend creates a pod directly through the Kubernetes API (`LAB_MACHINE_LAUNCH=pod`). The older SkyPilot path is still available with `LAB_MACHINE_LAUNCH=skypilot`.
- Lab ports are host ports. With lab isolation on (the Ansible default), they listen on `127.0.0.1`, so the student opens the lab at `http://localhost:<port>`.
- Lab pods get no Kubernetes service account token, use the `RuntimeDefault` seccomp profile and have a memory limit. User namespaces are supported but off by default.

### 5.4 On AWS

- One on-demand EC2 instance is created per session. **Spot instances are not used.**
- The backend picks the cheapest type that fits the image's CPU and memory needs: `t3a.medium`, `t3a.large`, `t3a.xlarge` or `t3a.2xlarge`. `AWS_INSTANCE_TYPE` overrides this. There is no GPU type in the list. The disk is 30 GB.
- The instance starts from a prepared AMI, signs in to ECR, then runs the lab with Docker.
- The student gets the private IP address, or a public HTTPS link when the lab gateway is on ([section 9.3](#93-lab-gateway)).
- An admin can turn off new cloud launches with the cloud switch (`cloud_controls`).

### 5.5 Ending

| Case | What happens |
|---|---|
| The user stops the lab | The pod or cluster is deleted |
| Time is up (`lifespan_minutes`, 60 by default) | On AWS, SkyPilot autostop deletes the instance. On K3s, the session reconciler deletes the pod |
| The machine disappears | The session reconciler closes the session |
| The launch fails | The session is marked failed and the backend cleans up the machine |

Session states are `pending`, `running`, `stopped` and `failed`.

Instructors can also **preview** a lab. A preview always runs on AWS and lasts 10 minutes by default.

---

## 6. Class schedules and warm-up

An instructor sends a booking request for a weekly class, on-site or online. When an admin approves it, the backend creates a schedule and dated class slots. The result can be emailed through SMTP.

| Feature | For | What it does | Ansible default |
|---|---|---|---|
| Image prewarm | On-site | A DaemonSet pulls the lab image to the workers 30 minutes before class | On |
| Warm pods | On-site | A DaemonSet keeps a ready copy of the lab on each worker | On |
| Prelaunch | Online | Opens one EC2 instance per enrolled student 10 minutes before class, up to 5 launches in parallel | Off |

A prelaunched instance that is not claimed within 15 minutes of the class start is removed. Late students can still press Start and wait for a normal launch.

---

## 7. Lab image pipeline

Code: `web-portal/backend/app/services/lab_image_service.py`, `scan_reconciler.py`, `scan-runner/`, `cloudflare-worker/`

**Status:** Built. Scanning is off by default (`webservice_scan_enabled: false`). An uploaded image becomes usable only after its scan passes, so the self-service upload flow needs scanning turned on.

```mermaid
flowchart LR
    I["Instructor's browser"] -->|"1. presigned PUT"| R2["Cloudflare R2"]
    I -->|"2a. upload finished"| BE["Backend"]
    R2 -->|"2b. event: Queue, Worker, webhook"| BE
    BE -->|"3. create Job"| JOB["Scan Job on the master<br/>namespace vlab-scan"]
    R2 --> JOB
    JOB -->|"4. passed: push :5002"| REG["On-premises registry"]
    REG -->|"5. pull :5001"| K["K3s workers"]
    REG -->|"6. ecr-sync, every 2 min"| ECR["Amazon ECR"]
    ECR -->|"7. pull"| EC2["Lab EC2"]
```

1. The browser uploads the image archive straight to R2 with a presigned link. The size limit is just under 5 GiB.
2. The backend learns that the upload is finished from the page, or from an R2 event that passes through a Cloudflare Queue and Worker to a webhook protected by a shared secret.
3. The scan reconciler starts a Kubernetes Job. At most two run at once, and each image gets up to two attempts.
4. The Job downloads the archive, validates it with skopeo, scans it with Trivy and publishes it. A `CRITICAL` vulnerability that has a fix fails the scan.
5. A passed image is marked approved with its digest, and the archive is deleted from R2. Failed uploads are kept for 7 days.
6. When enabled (`ecr_sync_enabled`, off by default), a systemd timer on the registry machine copies `vlab/*` images to ECR. An uploaded image cannot start on AWS until this copy exists.

The registry has two ports: `:5001` for read-only pulls, and `:5002` for pushes with a password.

---

## 8. On-premises cluster

| Machine | Ansible group | Runs |
|---|---|---|
| Master | `master` | K3s server, SkyPilot API server, scan Jobs, SIEM when enabled |
| Lab computers | `workers` | K3s agent, lab pods, warm pods |
| Registry | `registry` | Docker registry, ECR sync, scan-runner image build |
| Web service | `webservice` | Frontend, backend, PostgreSQL. Not a K3s node |

K3s uses `10.42.0.0/16` for pods and `10.43.0.0/16` for services. Flannel runs over the `tailscale0` interface. Workers carry a `vlab/room` label, which the admin pages use to group computers by room.

### SkyPilot

SkyPilot runs as a central API server in namespace `skypilot`, installed from its Helm chart and pinned to the master.

- The **backend** reaches it at NodePort `30880` over Tailscale, with a service account token.
- **People** reach its dashboard through a Cloudflare Tunnel and ingress-nginx in namespace `skypilot-ingress`, then sign in to SkyPilot.

### Cluster network rules

| Policy | Effect |
|---|---|
| `vlab-lab-isolation` | Blocks incoming traffic to lab pods. Applied in `default` and `skypilot` |
| `vlab-lab-egress` | Lets lab pods in `default` use DNS and the internet, but not private, Tailscale or link-local ranges |
| `vlab-scan` namespace policies | Restricted pod security, a resource quota, no incoming traffic and limited outgoing traffic |

---

## 9. AWS

Code: `terraform/`. Region `ap-southeast-1`. Terraform state is kept in S3.

### 9.1 Network

```
VPC vlab-ecr-pull   10.10.0.0/16 + IPv6
|
+-- public_a    10.10.1.0/24   (ap-southeast-1a)
|     vlab-ts-router   t3.small
|       - Tailscale subnet router
|       - cloudflared + Traefik (lab gateway, off by default)
|
+-- private_a   10.10.2.0/24   (ap-southeast-1a)   lab instances, no public IP
+-- private_b   10.10.3.0/24   (ap-southeast-1b)   lab instances, no public IP

Private subnet egress:  IPv6 through an egress-only internet gateway
                        S3 through a gateway endpoint
                        no NAT Gateway
```

Because the private subnets have no IPv4 route to the internet, lab instances pull from the dual-stack ECR address (`dkr-ecr.<region>.on.aws`).

### 9.2 Resources

| Resource | Detail |
|---|---|
| Router `vlab-ts-router` | One EC2 instance, **not** an Auto Scaling group. Tailscale is set up on it by hand |
| Router security group | Incoming: only UDP 41641, for direct Tailscale connections |
| Lab security group `vlab-lab-instances` | From outside the group, only the router can connect, on TCP 22 and 3000-9999 |
| ECR | `vlab/music-lab-ide` and `vlab/hello` are in Terraform |
| IAM role `vlab-lab-ecr-pull` | Attached to lab instances. Lets SkyPilot autostop delete the instance, and allows pulls of the test image `vlab/hello` |
| Test instances | Two `t3.micro` in `experiment.tf`, for network experiments, not for students |
| Portal files | Private, versioned S3 bucket in the separate root `terraform/storage` |

### 9.3 Lab gateway

**Status:** Built, off by default (`webservice_lab_gateway_enabled: false`).

It gives an AWS lab a public HTTPS link, so a student does not need Tailscale to open the lab:

```
https://l-<token>-<port>.<domain>
  -> Cloudflare (DNS, TLS) -> tunnel -> cloudflared on the router
  -> Traefik on 127.0.0.1:8081 -> lab EC2 private IP
```

- The random token is created for each session, and the link stops working after the session ends.
- Traefik reads the route table from the backend every 5 seconds, over Tailscale and with a shared token. The backend never connects to the router.
- Only ports 3000-9999 on the two private subnets can be targets.
- Lab traffic does not pass through the backend.

Details: [docs/AWS_LAB_GATEWAY.md](docs/AWS_LAB_GATEWAY.md)

---

## 10. Networking

| Path | How |
|---|---|
| User to portal | HTTP to the web VM's Tailscale address, ports 80 and 8000 |
| Backend to K3s and SkyPilot | Tailscale, to the master |
| Between K3s nodes | Flannel over Tailscale |
| SkyPilot to lab EC2 | SSH over Tailscale, through the AWS subnet router |
| User on Tailscale to an AWS lab | Through the subnet router to the private IP |
| Other users to an AWS lab | Lab gateway, when it is on |
| Browser to R2 | HTTPS with a presigned link |
| Lab EC2 to ECR | Directly from the private subnet over IPv6 and the S3 endpoint, not over Tailscale |

`tailscale/vlab-acl.hujson.example` is a template for the access rules. It uses separate tags for servers, workers, the registry and the router, so that a lab computer reaches only what a K3s worker needs. The real rules live in the Tailscale admin console and are applied with `script/tailscale-acl.sh`.

---

## 11. Authentication and credentials

### Users

- Sign-in with a password, or with Google. Google accounts must be in an allowed university domain (`dome.tu.ac.th` and `tu.ac.th` by default). A new Google user is created as a student.
- An adapter for the Thammasat University sign-in API exists, but no sign-in route calls it.
- The backend issues JWTs: an access token (15 minutes in code, 30 minutes with Ansible) and a refresh token (7 days). Browsers receive them as HTTP-only cookies. API clients can use a Bearer header.
- Access control uses three roles (Student, Instructor, Admin) and permission codes in the form `domain:action:scope`. See [docs/must-read/RBAC.md](docs/must-read/RBAC.md).

### Systems

| Connection | Credential |
|---|---|
| Backend to K3s | Kubeconfig file placed by Ansible |
| Backend to SkyPilot | SkyPilot service account token |
| SkyPilot and backend to AWS | IAM access keys supplied through Ansible variables |
| Lab EC2 to ECR | Short-lived ECR token passed at launch |
| ECR sync to ECR | Its own IAM access key |
| Scan Job to registry | Kubernetes Secret with the push password |
| Lab gateway to backend | Shared token in a request header |
| Cloudflare Worker to backend | Shared webhook secret |

Real values belong in files that Git ignores, such as `ansible/group_vars/all.yml` and `.env`. The repository holds only `.example` versions. Pre-commit and CI scan for secrets.

---

## 12. Monitoring and SIEM

### Built into the portal

The admin pages show machines and rooms, service health, class usage, AWS cost and infrastructure logs. AWS Cost Explorer data is optional. Infrastructure logs are kept in PostgreSQL for 30 days.

### SIEM

Code: `k8s/siem/`, `web-portal/siem/`. **Status:** Built, off by default (`siem_stack_enabled: false`). It runs in namespace `siem-system`.

```
Layer 1  Falco (eBPF) + Vector agent on nodes ----+
         Web portal logs -> Vector -> :30910 -----+
                                                  v
Layer 2                                  NATS JetStream
                                                  v
Layer 3                         Vector aggregator (normalises to ECS)
                                                  |
              +-----------------------------------+-------------------+
              v                                   v                   v
Layer 4  VictoriaLogs (14 days)            S3 archive gateway    Backend -> PostgreSQL
              |                                                       |
              v                                                       v
Layer 5  Sigma rules (every 2 min)                                 Grafana
```

| Component | Version | NodePort |
|---|---|---|
| Falco | 0.39.2 | none |
| Vector | 0.42.0 | 30910 for web portal logs |
| NATS JetStream | 2.10.22 | none |
| VictoriaLogs | 1.15.0 | 30428 |
| S3 archive gateway | in this repository | 30900 |
| Grafana | 11.2.0 | 30300 |

- Student pod output is deliberately not collected.
- Web request events stay in VictoriaLogs only. They are not sent to the archive or PostgreSQL.
- Uploading the archive to S3 needs an AWS credentials Secret in the cluster.
- The agent has inputs for Squid and Kyverno logs, but this repository does not install either tool.
- `/admin/security` shows the Grafana dashboards inside the portal.
- Separately, the Ansible role `siem-log-forwarding` installs Fluent Bit and a node exporter on the master and workers.

Details: [docs/SIEM.md](docs/SIEM.md). Where that file and the manifests differ, the manifests are correct. For example, no manifest exposes the `:30080` relay it mentions.

---

## 13. Sensorstream

Code: `sensorstream/`, and `sensorstream_*` files in the web portal. **Status:** the edge pipeline is built. Deploying stacks from the portal is built but off by default (`SENSORSTREAM_ENABLED=false`).

Sensorstream turns sensor data into scheduled reports. The first example uses a webcam to detect a teddy bear. Pictures are not stored and do not leave the camera computer.

```
camera.py (YOLOv8n) -> MQTT (Mosquitto) -> bridge.py -> CSV by day -> S3 (us-east-1)
                                              |
                                              +-> starts a FaaSr workflow on a schedule:
                                                  fetch-data (OpenWhisk, edge VM)
                                                    -> summarize (AWS Lambda)
                                                      -> report (GitHub Actions)
```

- In the portal, a user draws a stack as a graph, and the backend checks it and turns it into a FaaSr workflow. Each non-admin user can have up to 3 stacks.
- The portal and the edge VM do not connect directly. The backend writes `control/stacks.json` to S3. An agent on the edge VM reads it every 30 seconds and updates MQTT passwords and schedules.
- Terraform for its bucket, Lambda function and IAM users is in `sensorstream/terraform`.
- These API routes exist but are not implemented yet: run now, list devices, device setup, and the admin list and pause.
- `ansible/site.yml` does not deploy the edge VM. Its setup steps are in [sensorstream/README.md](sensorstream/README.md).

---

## 14. Deployment

| Part | Tool | Entry point |
|---|---|---|
| All on-premises machines and the lab gateway | Ansible | `ansible/site.yml` |
| Machine checks before install | Ansible | `ansible/preflight.yml` |
| Sample `music-lab` image | Ansible | `ansible/build-images.yml` |
| AWS network, router, ECR, IAM | Terraform, by hand | `terraform/` |
| S3 bucket for portal files | Terraform, by hand | `terraform/storage/` |
| R2 events, Queue, Worker | Terraform, by hand | `terraform/cloudflare/r2-event-pipeline/` |
| Lab AMI | Script, by hand | `docker/bake/provision-ami.sh` |
| Tailscale rules | Script, by hand | `script/tailscale-acl.sh` |

The `web-service` role copies the source to `/opt/web-service`, builds the images on that machine, starts `web-portal/docker-compose.prod.yml`, runs the database migrations and seeds the roles. `web-portal/docker-compose.yml` starts only a development database.

Main switches and their Ansible defaults:

| Feature | Default |
|---|---|
| Prewarm, warm pods, lab isolation | On |
| Image scanning | Off |
| ECR sync | Off |
| Online class prelaunch | Off |
| Lab gateway | Off |
| SIEM | Off |
| Portal files in S3 | Off (local disk) |

Some defaults in the backend code differ, because they are meant for development. Setup guide: [docs/lastest-setup.md](docs/lastest-setup.md)

---

## 15. CI

| Workflow | When | What |
|---|---|---|
| `ci.yml` | Pull requests, pushes to `main` | Runs the backend, frontend, scan runner, infrastructure, Ansible and lint checks for the changed paths. Always scans for secrets. The job `ci-ok` gives one overall result |
| `codeql.yml` | Pull requests, pushes to `main`, weekly | Code scanning for Python and JavaScript/TypeScript |
| `nightly-security.yml` | Daily at 02:00 Bangkok time, and pull requests that change related files | Starts a temporary two-node K3s cluster and tests the lab network rules. Not part of `ci-ok` |
| Dependabot | Weekly | Grouped updates for pip, npm and GitHub Actions |

Details: [docs/CI.md](docs/CI.md)

---

## 16. Architectural constraints

The first version of this file (June 2026) set nine constraints for a proof of concept. Other documents still refer to them by number, so the numbers are kept. This table shows how each one stands in the code today.

| # | Original constraint | Status | Today |
|---|---|---|---|
| 1 | No inbound public ports | **Changed** | Public web traffic enters only through Cloudflare Tunnels. The AWS router accepts UDP 41641 for direct Tailscale connections. Lab instances have no public IP |
| 2 | No Redis or Celery | **Kept** | Background work runs in the backend process, with PostgreSQL locks. Start is a blocking call |
| 3 | Local K3s first, AWS when full | **Replaced** | The student's location and the class type decide. There is no overflow from K3s to AWS |
| 4 | Spot workers in private subnets | **Partly kept** | Private subnets: yes. Spot: no, instances are on-demand |
| 5 | No Tailscale on temporary instances | **Kept** | Lab instances are reached through the subnet router |
| 6 | Tailscale gateway on `t4g.nano` in an Auto Scaling group | **Replaced** | One `t3.small` instance, without automatic replacement |
| 7 | Heavy data does not use the VPN | **Partly kept** | EC2 pulls from ECR directly, and uploads go to R2. K3s workers pull images from the registry over Tailscale |
| 8 | Kubernetes-native credentials, never hardcoded | **Changed** | The backend runs outside the cluster. Credentials come from Ansible variables and environment files that Git ignores |
| 9 | Manual base setup, automated workloads | **Kept** | Ansible and Terraform build the base. The backend creates lab pods and uses SkyPilot for EC2 |

---

## 17. Not built or not deployed

| Item | Status |
|---|---|
| Public access to the portal itself | **Planned.** Phase 2 in [docs/AWS_LAB_GATEWAY.md](docs/AWS_LAB_GATEWAY.md) |
| Argo CD and automatic deployment | **Planned.** [docs/CICD_ARGOCD_SOLUTION.md](docs/CICD_ARGOCD_SOLUTION.md) |
| oauth2-proxy in front of the portal (`k8s/auth/`) | **Manual.** Not used by the Compose deployment |
| University API sign-in | Adapter exists, not connected to a sign-in route |
| Spot instances, GPU instance types, overflow from K3s to AWS | Not in the code |
| Live log streaming of a launch | Not in the code |

---

## 18. Repository structure

```
VirtualLabtest/
|-- .github/              CI workflows, CI scripts, Dependabot
|-- ansible/              Playbooks and roles for all machines
|-- assets/               Logos
|-- cloudflare-worker/    Worker that forwards R2 events to the backend
|-- docker/bake/          AMI build script and pod base image
|-- docs/                 Guides and design notes
|   |-- must-read/        API, RBAC, backend and frontend guides
|   `-- archive/          Older notes, may be out of date
|-- experiments/          Test images and trials
|-- k8s/                  Network policies, scan namespace, SkyPilot service
|   |-- auth/             oauth2-proxy manifests (manual)
|   `-- siem/             SIEM layers 1 to 5
|-- lab-image-testing/    Example lab for testing uploads
|-- music-lab/            Sample lab
|-- scan-runner/          Image used by scan Jobs
|-- script/               Operation and test scripts
|-- sensorstream/         Sensor data pipeline
|-- skypilot/             SkyPilot reference config
|-- tailscale/            Example access rules and tags
|-- terraform/            AWS, plus storage/ and cloudflare/ as separate roots
|-- thesis/               Research notes
|-- web-portal/
|   |-- backend/          FastAPI application
|   |-- frontend/         React application
|   `-- siem/             Log shipping config for the portal
`-- web-prototype/        Early UI prototype, not deployed
```

When you change a component described here, update this file in the same pull request.
