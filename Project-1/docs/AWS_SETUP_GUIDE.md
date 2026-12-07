# AWS Setup Guide (Console + Terraform)

You can deploy this 3-tier architecture in AWS either **automatically with Terraform** (recommended) or **step-by-step in the AWS Management Console**.

---

## Option A: Automated Setup with Terraform

### Prerequisites
1. Install [AWS CLI v2](https://docs.aws.amazon.com/cli/latest/userguide/getting-started-install.html) and [Terraform >= 1.5](https://developer.hashicorp.com/terraform/downloads).
2. Authenticate with AWS:
   ```bash
   aws configure
   ```
3. Navigate to `Project-1/terraform/`:
   ```bash
   cp terraform.tfvars.example terraform.tfvars
   ```
   Edit `terraform.tfvars` and set a strong `db_password` and `app_session_secret`.

### Step 1: Create ECR & Provision Base Infrastructure
```bash
cd Project-1/terraform
terraform init
terraform apply -target=aws_ecr_repository.app
```

### Step 2: Build & Push Docker Image to Amazon ECR
Replace `<ACCOUNT_ID>` and `<REGION>` (e.g., `us-east-1`):
```bash
aws ecr get-login-password --region <REGION> | docker login --username AWS --password-stdin <ACCOUNT_ID>.dkr.ecr.<REGION>.amazonaws.com

cd ../app
docker build -t tier3-devops-app:latest .
docker tag tier3-devops-app:latest <ACCOUNT_ID>.dkr.ecr.<REGION>.amazonaws.com/tier3-devops-app:latest
docker push <ACCOUNT_ID>.dkr.ecr.<REGION>.amazonaws.com/tier3-devops-app:latest
```

### Step 3: Deploy the Full 3-Tier Stack
```bash
cd ../terraform
terraform apply
```
Terraform will output `alb_url` (e.g., `http://tier3-alb-123456.us-east-1.elb.amazonaws.com`). Open it in your browser!

### Cleanup (Avoid Ongoing AWS Charges)
```bash
terraform destroy
```

---

## Option B: Step-by-Step Manual Setup in the AWS Console

Follow these steps in exact order so each tier references the previous tier's resources.

### Step 1: Networking & VPC (Tier 1, 2, 3)
1. **Create VPC** (`VPC -> Your VPCs -> Create VPC`):
   - Name: `tier3-vpc`, IPv4 CIDR: `10.0.0.0/16`.
   - Enable **DNS hostnames** and **DNS resolution** (`Actions -> Edit VPC settings`).
2. **Create 6 Subnets** (`VPC -> Subnets -> Create subnet`):
   - `tier3-public-az1` (`10.0.1.0/24`, `us-east-1a`)
   - `tier3-public-az2` (`10.0.2.0/24`, `us-east-1b`)
   - `tier3-private-app-az1` (`10.0.11.0/24`, `us-east-1a`)
   - `tier3-private-app-az2` (`10.0.12.0/24`, `us-east-1b`)
   - `tier3-private-db-az1` (`10.0.21.0/24`, `us-east-1a`)
   - `tier3-private-db-az2` (`10.0.22.0/24`, `us-east-1b`)
   - On both public subnets, enable **Auto-assign public IPv4 address**.
3. **Internet Gateway (IGW)**:
   - Create `tier3-igw` and attach it to `tier3-vpc`.
4. **NAT Gateway**:
   - In `tier3-public-az1`, create `tier3-nat-gw` with an Elastic IP (`Connectivity type: Public`).
5. **Route Tables**:
   - `tier3-public-rt`: Add route `0.0.0.0/0 -> tier3-igw`. Associate with `tier3-public-az1` and `tier3-public-az2`.
   - `tier3-private-app-rt`: Add route `0.0.0.0/0 -> tier3-nat-gw`. Associate with `tier3-private-app-az1` and `tier3-private-app-az2`.
   - `tier3-private-db-rt`: Keep only the local `10.0.0.0/16 -> local` route. Associate with `tier3-private-db-az1` and `tier3-private-db-az2`.

### Step 2: Custom Security Groups
Go to `VPC -> Security Groups -> Create security group` inside `tier3-vpc`:
1. **`sg-alb`** (Public Load Balancer):
   - Inbound: `HTTP (TCP 80)` from `0.0.0.0/0`.
   - Outbound: `Custom TCP 3000` to `sg-app`.
2. **`sg-app`** (Private EC2 / ECS Tasks):
   - Inbound: `Custom TCP 3000` **Source: `sg-alb`** (never `0.0.0.0/0`!).
   - Outbound: `All traffic` (or `443` to `0.0.0.0/0` for ECR/S3/SQS/SSM + `5432` to `sg-rds`).
3. **`sg-rds`** (PostgreSQL Database):
   - Inbound: `PostgreSQL (TCP 5432)` **Source: `sg-app`**.

### Step 3: IAM Roles (Least Privilege)
Go to `IAM -> Roles -> Create role`:
1. **`tier3-ecs-ec2-role`** (Use case: **EC2**):
   - Attach `AmazonEC2ContainerServiceforEC2Role`
   - Attach `AmazonSSMManagedInstanceCore` (lets you open a shell via AWS Systems Manager without SSH)
2. **`tier3-ecs-task-execution-role`** (Use case: **Elastic Container Service -> ECS Task**):
   - Attach `AmazonECSTaskExecutionRolePolicy`
3. **`tier3-ecs-app-task-role`** (Use case: **Elastic Container Service -> ECS Task**):
   - Attach an inline policy granting `s3:PutObject`, `s3:GetObject`, `s3:DeleteObject`, `s3:ListBucket` on your S3 bucket ARN, and `sqs:SendMessage`, `sqs:ReceiveMessage`, `sqs:DeleteMessage`, `sqs:GetQueueAttributes` on your SQS queue ARN.

### Step 4: S3 Bucket & SQS Queues
1. **S3** (`S3 -> Create bucket`):
   - Name: globally unique bucket name (e.g., `tier3-devops-uploads-<account-id>`).
   - Keep **Block all public access** enabled and **SSE-S3** encryption enabled.
2. **SQS** (`SQS -> Create queue`):
   - Create Dead Letter Queue: `tier3-uploads-dlq` (Standard).
   - Create Main Queue: `tier3-uploads-queue` (Standard), enable **Dead-letter queue**, select `tier3-uploads-dlq`, `Maximum receives = 3`.

### Step 5: Amazon RDS (PostgreSQL) in Private DB Tier
1. **DB Subnet Group** (`RDS -> Subnet groups -> Create`):
   - Name: `tier3-db-subnet-group`, VPC: `tier3-vpc`, Subnets: `tier3-private-db-az1` and `tier3-private-db-az2`.
2. **Create Database** (`RDS -> Databases -> Create database`):
   - Engine: **PostgreSQL 16**, Template: Free tier / Dev.
   - DB instance identifier: `tier3-postgres`, Master username: `appadmin`, DB name: `tier3app`.
   - Connectivity: VPC `tier3-vpc`, **Public access: No**, Security group: `sg-rds`.
   - Note the **RDS Endpoint** once status becomes `Available`.

### Step 6: ECR & ECS Cluster with Private EC2 Instances
1. **ECR**: Create private repository `tier3-devops-app`, build & push the Docker image from `Project-1/app`.
2. **ECS Cluster** (`ECS -> Clusters -> Create cluster`):
   - Name: `tier3-cluster`, Infrastructure: **Amazon EC2 instances**.
   - Create an Auto Scaling Group / EC2 instances using the **Amazon ECS-Optimized Amazon Linux 2023 AMI**, instance type `t3.small`, placed in **`tier3-private-app-az1` & `tier3-private-app-az2`**, **Auto-assign public IP: Disabled**, Security Group: `sg-app`, IAM instance profile: `tier3-ecs-ec2-role`.
   - Ensure User Data registers the instance to the cluster:
     ```bash
     #!/bin/bash
     echo "ECS_CLUSTER=tier3-cluster" >> /etc/ecs/ecs.config
     ```
3. **Target Group & Public ALB** (`EC2 -> Load Balancing`):
   - Create Target Group `tier3-app-tg` (Target type: **IP** for `awsvpc` mode, Protocol `HTTP`, Port `3000`, Health check path: `/health`).
   - Create **Application Load Balancer** `tier3-alb`:
     - Scheme: **Internet-facing**, Subnets: `tier3-public-az1`, `tier3-public-az2`.
     - Security Group: `sg-alb`.
     - Listener `HTTP:80` -> Forward to `tier3-app-tg`.
4. **ECS Task Definitions & Services**:
   - Create task definition `tier3-web-task` (`awsvpc`, Task Role: `tier3-ecs-app-task-role`, Execution Role: `tier3-ecs-task-execution-role`, container port `3000`, env vars: `DB_HOST`, `DB_PORT=5432`, `DB_NAME=tier3app`, `DB_USER`, `DB_PASSWORD`, `DB_SSL=true`, `S3_BUCKET`, `SQS_QUEUE_URL`, `AWS_REGION`, `SESSION_SECRET`).
   - Create ECS Service `tier3-web-service` attached to `tier3-app-tg`.
   - Create task definition `tier3-worker-task` (same image & env vars, override command: `["npm", "run", "worker"]`) and run as ECS Service `tier3-worker-service` (desired count `1`, no load balancer).

### Step 7: Verify
- Visit `http://<ALB-DNS-Name>/health` — should return `{"status":"ok","db":"connected"}`.
- Visit `http://<ALB-DNS-Name>/` — sign up, upload a file to S3, wait 1-2 seconds for SQS worker to mark it `READY`, and view it rendered back in the app!
