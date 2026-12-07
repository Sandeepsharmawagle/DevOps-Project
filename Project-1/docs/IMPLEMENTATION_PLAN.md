# Implementation Plan: 3-Tier AWS DevOps Application

This plan breaks the project into 6 clear engineering phases covering **Networking (VPC)**, **IAM**, **Storage & Messaging (S3, SQS, RDS)**, **Compute (Private EC2 + ECS + ALB)**, and **Application Flow**.

---

## Phase 1: VPC & Tier-3 Networking Foundation
- **CIDR Block**: `10.0.0.0/16` across 2 Availability Zones (`az-a`, `az-b`) for high availability.
- **Public Subnets (`10.0.1.0/24`, `10.0.2.0/24`)**:
  - Attached to an **Internet Gateway (IGW)** via the Public Route Table (`0.0.0.0/0 -> igw`).
  - Hosts the **Public Application Load Balancer (ALB)** and **NAT Gateway**.
- **Private App Subnets (`10.0.11.0/24`, `10.0.12.0/24`)**:
  - Attached to the **NAT Gateway** via the Private App Route Table (`0.0.0.0/0 -> nat_gw`) so private EC2s can pull Docker images from ECR and talk to S3/SQS without public IPs.
  - Hosts the **Private EC2 Instances** joined to the **ECS Cluster**.
- **Private DB Subnets (`10.0.21.0/24`, `10.0.22.0/24`)**:
  - Isolated route table with local VPC routing only (no internet route).
  - Hosts the **Amazon RDS PostgreSQL** instance.

## Phase 2: Custom Security Groups (Defense-in-Depth)
| Security Group | Tier | Inbound Rules | Outbound Rules |
|---|---|---|---|
| `sg-alb` | Public Tier | `TCP 80` (and `443`) from `0.0.0.0/0` | `TCP 3000` to `sg-app` |
| `sg-app` | Private App Tier | `TCP 3000` **only from `sg-alb`** | `TCP 5432` to `sg-rds`, `TCP 443` to `0.0.0.0/0` (ECR/S3/SQS/SSM) |
| `sg-rds` | Private Data Tier | `TCP 5432` **only from `sg-app`** | Local VPC only |

- **No SSH Port 22**: Private EC2 instances have no public IPs and no port 22 open; administrative access uses **AWS Systems Manager (SSM) Session Manager**.

## Phase 3: IAM Roles & Least-Privilege Policies
1. **EC2 Instance Profile (`ecs-ec2-instance-role`)**:
   - `AmazonEC2ContainerServiceforEC2Role` — lets private EC2s register with the ECS cluster.
   - `AmazonSSMManagedInstanceCore` — enables secure SSM shell access without SSH keys or bastions.
2. **ECS Task Execution Role (`ecs-task-execution-role`)**:
   - `AmazonECSTaskExecutionRolePolicy` — pulls images from ECR and writes logs to CloudWatch.
3. **ECS Task Role (`ecs-app-task-role`)**:
   - Custom scoped inline policy granting `s3:PutObject`, `s3:GetObject`, `s3:DeleteObject`, `s3:ListBucket` on the project S3 bucket, and `sqs:SendMessage`, `sqs:ReceiveMessage`, `sqs:DeleteMessage`, `sqs:GetQueueAttributes` on the project SQS queue.

## Phase 4: Data & Messaging Services (RDS, S3, SQS)
- **Amazon RDS (PostgreSQL 16)**: Deployed in Private DB Subnets (`publicly_accessible = false`), encrypted storage, managed by `sg-rds`. Stores `users` and `uploads` tables.
- **Amazon S3**: Private bucket with `BlockAllPublicAccess = true`, AES-256 encryption, and versioning enabled. Stores uploaded user objects under `users/<userId>/<uuid>-<filename>`.
- **Amazon SQS**: Standard queue (`uploads-processing-queue`) paired with a **Dead Letter Queue (DLQ)** (`maxReceiveCount = 3`) for resilient asynchronous processing.

## Phase 5: Application & Asynchronous Worker
- **Web/API Service (`app`)**:
  - `POST /api/auth/signup` — Validates input, hashes password with `crypto.scrypt`, inserts user into RDS `users`, sets HttpOnly session cookie.
  - `POST /api/auth/login` & `GET /api/auth/me` — Authenticates user and returns account profile + upload stats from RDS.
  - `POST /api/uploads` — Accepts multipart file upload, uploads binary to **S3**, inserts metadata (`status = 'PROCESSING'`) into **RDS**, and sends a job message to **SQS**.
  - `GET /api/uploads` — Lists user's uploads and current processing status from RDS.
  - `GET /api/uploads/:id/content` — Verifies ownership in RDS and streams the object securely from **S3** back to the browser for inline rendering (images, text/JSON/CSV previews, or file download).
  - `GET /health` — Verifies server + RDS connectivity (`SELECT 1`) for the ALB Target Group.
- **SQS Worker Service (`worker`)**:
  - Long-polls **SQS**, reads S3 object metadata & stream, computes SHA-256 checksum and text preview snippet (if text-based), updates RDS `uploads` row to `status = 'READY'`, and deletes the SQS message.

## Phase 6: Containerization, ECS Deployment & Verification
- Package app & worker into a single Docker image pushed to **Amazon ECR**.
- Deploy **Auto Scaling Group** of Private EC2 instances (`t3.small` or `t3.micro`) into Private App Subnets with ECS capacity provider.
- Create **ECS Task Definitions** & **ECS Services**:
  - `web-service`: Attached to the Public ALB Target Group (`port 3000`).
  - `worker-service`: Runs in background polling SQS.
- Verify end-to-end via the Public ALB DNS name: Signup -> Account -> S3 Upload -> SQS Processing -> Render back in UI.
