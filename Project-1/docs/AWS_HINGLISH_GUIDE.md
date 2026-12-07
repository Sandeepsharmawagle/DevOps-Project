# AWS 3-Tier DevOps Project — Complete Hinglish Guide

Is guide me aapko **har ek AWS service ka matlab**, **project me kaunsi cheez kya kaam karti hai**, aur **AWS par step-by-step deploy kaise karna hai** — sab kuch simple Hinglish me samjhaya gaya hai.

---

## 1. Har AWS Service Kya Hai aur Is Project Me Kya Kaam Karti Hai?

| Service / Resource | Ye Kya Hai? (Simple Explanation) | Hamare Project Me Iska Role |
|---|---|---|
| **VPC (Virtual Private Cloud)** | AWS ke andar aapka **apna private network** (`10.0.0.0/16`). Jaise ek gated society jahan sirf wahi log aa-ja sakte hain jinhe aap allow karte ho. | Poore 3-tier architecture (ALB, Private EC2/ECS, aur RDS) ko ek secure private network ke andar rakhta hai. |
| **Subnets (3 Tiers)** | VPC ko chhote-chhote zones me todna. Hamne 2 Availability Zones (`us-east-1a`, `us-east-1b`) me 3 tiers banaye hain. | **Tier 1 Public (`10.0.1.0/24`, `10.0.2.0/24`)**: Public ALB & NAT Gateway.<br>**Tier 2 Private App (`10.0.11.0/24`, `10.0.12.0/24`)**: Private EC2 + ECS containers.<br>**Tier 3 Private DB (`10.0.21.0/24`, `10.0.22.0/24`)**: RDS Database. |
| **Internet Gateway (IGW)** | VPC ka main gate jo internet se incoming/outgoing traffic allow karta hai. | Sirf **Public Subnets** me lage **ALB** aur **NAT Gateway** ko internet se connect karta hai. |
| **NAT Gateway** | Ek one-way gate jo private servers ko **bahar internet par jaane deta hai**, lekin bahar se koi andar nahi aa sakta. | Private EC2s (jinke paas public IP nahi hai) iske through ECR se Docker image pull karte hain aur S3/SQS/SSM se baat karte hain. |
| **Route Tables** | Traffic GPS — batata hai ki kaunsa network packet kahan jayega. | Public RT → `IGW` par bhejta hai; Private App RT → `NAT Gateway` par bhejta hai; Private DB RT → sirf VPC ke andar (`local`) rakhta hai. |
| **Custom Security Groups** | Har tier ka apna **virtual firewall** jo decide karta hai kaun kis port par connect kar sakta hai. | **`sg-alb`**: Internet (`0.0.0.0/0`) se port `80` allow.<br>**`sg-app`**: Port `3000` **sirf `sg-alb` se** allow (SSH port `22` band!).<br>**`sg-rds`**: Port `5432` **sirf `sg-app` se** allow. |
| **Public ALB (Application Load Balancer)** | Traffic distributor jo user ki requests lekar healthy backend containers ko forward karta hai. | User browser se aane wali HTTP `:80` requests ko check (`/health`) karke private ECS app containers (`:3000`) tak pahunchata hai. |
| **Private EC2 Instances** | AWS ke virtual machines jo **Private App Subnets** me chalte hain (bina kisi Public IP ke). | Ye aapke ECS Cluster ke compute nodes hain. Security ke liye inme SSH (`22`) band hai — manage karne ke liye **AWS SSM Session Manager** use hota hai. |
| **ECS (Elastic Container Service)** | Docker containers ko run, scale aur manage karne wali AWS service. | Aapke **2 services** chalata hai:<br>1. `web-service`: React UI + Express API.<br>2. `worker-service`: SQS queue poll karne wala background worker. |
| **ECR (Elastic Container Registry)** | AWS ka private Docker Hub jahan aap apni Docker images store karte ho. | Multi-stage Dockerfile se bani `tier3-devops-app` image yahin push hoti hai, aur ECS yahin se pull karta hai. |
| **RDS (PostgreSQL 16)** | AWS ka managed relational database (backup, patching AWS sambhalta hai). | Private DB Subnets me chalta hai (`publicly_accessible = false`). Isme `users` (signup/login) aur `uploads` (file metadata + status) tables save hote hain. |
| **S3 (Simple Storage Service)** | Unlimited object/file storage service. | User jo bhi image, text, JSON ya PDF upload karta hai wo private S3 bucket me save hoti hai (`BlockPublicAccess = true`). |
| **SQS (Simple Queue Service) + DLQ** | Asynchronous message queue — ek kaam ko background me bhejne ke liye. | File S3 me upload hote hi API ek message SQS me daalti hai. `worker-service` us message ko uthakar S3 file ka SHA-256 checksum aur preview banata hai, aur RDS status `PROCESSING` → `READY` karta hai. 3 baar fail hone par message **DLQ (Dead Letter Queue)** me chala jata hai. |
| **IAM (Identity & Access Management)** | Permissions aur Roles system — bina password/key hardcode kiye AWS services ko access dena. | **EC2 Role**: ECS join karne + SSM access ke liye.<br>**ECS Execution Role**: ECR pull + CloudWatch logs ke liye.<br>**ECS Task Role**: App aur Worker ko **sirf aapke S3 bucket aur SQS queue** use karne ki permission deta hai. |

---

## 2. Application Flow aur Project Files Ka Kaam

### End-to-End Application Flow
```text
User Browser
   │
   ▼ (HTTP :80)
Public ALB (Tier 1 - sg-alb)
   │
   ▼ (TCP :3000)
ECS Web Container on Private EC2 (Tier 2 - sg-app)
   ├── 1. Signup / Login ──► RDS PostgreSQL (Tier 3 - sg-rds:5432)
   ├── 2. Upload File ─────► Private S3 Bucket + RDS (status=PROCESSING) + SQS Queue
   └── 3. Render Back ─────◄ RDS se metadata + S3 se stream karke React UI me show
                                      ▲
ECS Worker Container (Tier 2) ────────┘
   └── SQS poll karta hai ─► S3 file verify + SHA-256 + preview ─► RDS status = READY
```

### Project Folders Kaunsa Kaam Karte Hain?
- `Project-1/app/client/` — **React + Vite Frontend** (Minimal, clean, responsive UI: Signup/Login, Account card, Drag-and-drop S3 Upload, aur Rendered S3 Gallery).
- `Project-1/app/src/` — **Express API + SQS Worker**:
  - `server.js` / `app.js`: HTTP routes (`/health`, `/api/auth/*`, `/api/uploads/*`) aur built React UI serve karta hai.
  - `db.js`: RDS PostgreSQL connection aur automatic table creation (`users`, `uploads`).
  - `aws.js`: S3 upload/download/delete aur SQS send/receive/delete logic.
  - `worker.js` / `processor.js`: Background worker jo SQS queue se jobs lekar RDS update karta hai.
- `Project-1/app/Dockerfile` — Multi-stage build: pehle React build karta hai, phir Node.js API + Worker image banata hai.
- `Project-1/docker-compose.yml` & `nginx/` — Local laptop par 3-tier network test karne ke liye (Nginx ALB + App + Worker + Postgres + LocalStack).
- `Project-1/terraform/` — Poora AWS setup ek command me banane ke liye Terraform code (`vpc.tf`, `security_groups.tf`, `iam.tf`, `s3_sqs.tf`, `rds.tf`, `alb.tf`, `ecs.tf`).

---

## 3. AWS Par Deploy Kaise Kare? (Do Tareeke)

---

### Tareeka A: Terraform Se Automatic Deploy (Sabse Fast & Recommended)

#### Step 1: Tools Install aur AWS Login
1. Apne Windows PC par **AWS CLI v2** aur **Terraform (>= 1.5)** install karein.
2. AWS Console me `IAM → Users → Create user` se ek admin user banayein, **Access Key** generate karein, aur terminal me run karein:
   ```powershell
   aws configure
   # Access Key, Secret Key, Region (e.g. us-east-1), Output (json) dalein
   ```

#### Step 2: Secrets File Set Karein
```powershell
cd Project-1\terraform
Copy-Item terraform.tfvars.example terraform.tfvars
```
`terraform.tfvars` open karke `db_password` aur `app_session_secret` me apne strong passwords dalein.

#### Step 3: Pehle Sirf ECR Repository Banayein
```powershell
terraform init
terraform apply -target=aws_ecr_repository.app
```
**Kyun:** ECS service start karne se pehle Docker image ECR me honi chahiye.

#### Step 4: Docker Image Build Karke ECR Me Push Karein
`<ACCOUNT_ID>` ko apne 12-digit AWS account ID aur `<REGION>` ko `us-east-1` se replace karein:
```powershell
aws ecr get-login-password --region <REGION> | docker login --username AWS --password-stdin <ACCOUNT_ID>.dkr.ecr.<REGION>.amazonaws.com

cd ..\app
docker build -t tier3-devops-app:latest .
docker tag tier3-devops-app:latest <ACCOUNT_ID>.dkr.ecr.<REGION>.amazonaws.com/tier3-devops-app:latest
docker push <ACCOUNT_ID>.dkr.ecr.<REGION>.amazonaws.com/tier3-devops-app:latest
```

#### Step 5: Poora 3-Tier Architecture Deploy Karein
```powershell
cd ..\terraform
terraform apply
```
Prompt aane par `yes` type karein. 5–10 minute me (RDS banne me time lagta hai) terminal par `alb_url` print hoga. Us URL ko browser me kholein!

#### Step 6: Kaam Khatam Hone Par Cleanup (Bill Bachane Ke Liye)
NAT Gateway, EC2, aur RDS hourly charge karte hain. Practice ke baad delete zaroor karein:
```powershell
terraform destroy
```

---

### Tareeka B: AWS Console Se Manual Step-by-Step Setup (Learning Ke Liye Best)

Agar aap har ek click khud AWS Console me seekhna chahte hain, toh isi order me follow karein:

#### Step 1: VPC aur Subnets Banayein (`VPC Console`)
1. **Create VPC:** Name `tier3-devops-vpc`, CIDR `10.0.0.0/16`. VPC banne ke baad `Actions → Edit VPC settings` me **DNS hostnames** aur **DNS resolution** ON karein.
2. **Create 6 Subnets:**
   - Public: `10.0.1.0/24` (`us-east-1a`), `10.0.2.0/24` (`us-east-1b`) → Dono par **Auto-assign public IPv4** ON karein.
   - Private App: `10.0.11.0/24` (`us-east-1a`), `10.0.12.0/24` (`us-east-1b`) → Public IP OFF rakhein.
   - Private DB: `10.0.21.0/24` (`us-east-1a`), `10.0.22.0/24` (`us-east-1b`) → Public IP OFF rakhein.
3. **Internet Gateway (`tier3-igw`):** Create karke `tier3-devops-vpc` se attach karein.
4. **NAT Gateway (`tier3-nat-gw`):** `public-1a` subnet me banayein (Connectivity: **Public**, Elastic IP allocate karein).
5. **Route Tables (3 Tables):**
   - `public-rt`: `0.0.0.0/0 → tier3-igw` (Public subnets se associate karein).
   - `private-app-rt`: `0.0.0.0/0 → tier3-nat-gw` (Private App subnets se associate karein).
   - `private-db-rt`: Sirf default `local` route rakhein (Private DB subnets se associate karein).

#### Step 2: Custom Security Groups Banayein (`VPC → Security Groups`)
1. **`sg-alb`:** Inbound `HTTP 80` from `0.0.0.0/0`; Outbound `TCP 3000` to `sg-app`.
2. **`sg-app`:** Inbound `TCP 3000` **source: `sg-alb`** (SSH `22` mat kholo); Outbound `TCP 5432` to `sg-rds`, `TCP 443` to `0.0.0.0/0`, `TCP/UDP 53` to `10.0.0.0/16`, `TCP 80` to `169.254.169.254/32`.
3. **`sg-rds`:** Inbound `PostgreSQL 5432` **source: `sg-app`**.

#### Step 3: IAM Roles Banayein (`IAM → Roles`)
1. **`tier3-ecs-ec2-role`** (EC2 use case): Attach `AmazonEC2ContainerServiceforEC2Role` + `AmazonSSMManagedInstanceCore`.
2. **`tier3-ecs-task-execution-role`** (ECS Task use case): Attach `AmazonECSTaskExecutionRolePolicy`.
3. **`tier3-ecs-app-task-role`** (ECS Task use case): Inline policy add karein jo aapke **S3 bucket** (`PutObject`, `GetObject`, `DeleteObject`, `ListBucket`) aur **SQS queue/DLQ** (`SendMessage`, `ReceiveMessage`, `DeleteMessage`, `GetQueueAttributes`, `GetQueueUrl`) ko allow kare.

#### Step 4: S3 Bucket & SQS Queues Banayein
1. **S3:** Ek unique naam ka private bucket banayein (`Block all public access = ON`, `SSE-S3 encryption = ON`).
2. **SQS:** Pehle `tier3-devops-uploads-dlq` (Standard) banayein, phir main queue `tier3-devops-uploads-queue` banayein aur usme DLQ attach karein (`Maximum receives = 3`).

#### Step 5: RDS PostgreSQL Database Banayein (`RDS Console`)
1. **Subnet Group:** `tier3-db-subnet-group` banayein dono **Private DB Subnets** lekar.
2. **Database:** PostgreSQL 16 (`db.t3.micro`), DB name `tier3app`, username `appadmin`, VPC `tier3-devops-vpc`, **Public access = No**, Security Group = **`sg-rds`**. Ready hone par **Endpoint** copy kar lein.

#### Step 6: ECR, Target Group, Public ALB, aur ECS Setup
1. **ECR:** `tier3-devops-app` repository banakar Docker image push karein.
2. **Target Group:** Target type **IP addresses**, Port `3000`, Health check path **`/health`**.
3. **Public ALB:** Internet-facing, dono **Public Subnets** me, Security group **`sg-alb`**, Listener `HTTP:80` → Target Group ko forward karein.
4. **ECS Cluster + Private EC2s:** Cluster `tier3-devops-cluster` banayein (EC2 infrastructure), `2` `t3.small` instances **Private App Subnets** me launch karein (Public IP disabled, SG `sg-app`, IAM profile `tier3-ecs-ec2-role`, User Data me `echo "ECS_CLUSTER=tier3-devops-cluster" >> /etc/ecs/ecs.config`).
5. **ECS Task Definitions & Services (`awsvpc`, `EC2`):**
   - Env vars set karein: `PORT=3000`, `NODE_ENV=production`, `SESSION_SECRET`, `DB_HOST=<RDS-Endpoint>`, `DB_PORT=5432`, `DB_NAME=tier3app`, `DB_USER=appadmin`, `DB_PASSWORD`, `DB_SSL=true`, `AWS_REGION`, `S3_BUCKET`, `SQS_QUEUE_URL`.
   - `web-service` (Desired count `2`, Port `3000` ALB Target Group se link).
   - `worker-service` (Desired count `1`, Command override: `["npm", "run", "worker"]`).

#### Step 7: Live Check Karein!
- Browser me `http://<ALB-DNS-Name>/health` kholein → `{"status":"ok","db":"connected"}` dikhna chahiye.
- Phir `http://<ALB-DNS-Name>/` par jakar **Signup → Account → S3 Upload → SQS Processing → Render Back** test karein!
