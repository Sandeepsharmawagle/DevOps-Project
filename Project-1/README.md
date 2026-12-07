# Tier-3 Cloud DevOps Project (VPC, ALB, ECS on Private EC2, RDS, S3, SQS, IAM)

A complete **3-tier cloud-native web application** and **AWS Infrastructure-as-Code (Terraform)** project demonstrating real-world AWS DevOps architecture:

- **Tier 1 (Public Tier)**: Public Subnets, Internet Gateway, NAT Gateway, **Public Application Load Balancer (ALB)**
- **Tier 2 (Private Compute Tier)**: Private App Subnets, **ECS Cluster backed by Private EC2 instances (Auto Scaling Group)** running the Web/API service and an asynchronous **SQS Worker** service, secured by **Custom Security Groups** and **IAM Roles** (including AWS SSM access instead of SSH)
- **Tier 3 (Private Data Tier)**: Isolated Private DB Subnets, **Amazon RDS (PostgreSQL)** accessible *only* from the Private Compute Security Group, plus **Amazon S3** and **Amazon SQS** (with a Dead Letter Queue)

## Application Flow

```
User Browser
   │
   ▼
Public ALB (Tier 1 - sg-alb:80)
   │
   ▼
ECS App Container on Private EC2 (Tier 2 - sg-app:3000)
   ├──► 1. Signup / Account Creation ──► Amazon RDS PostgreSQL (Tier 3 - sg-rds:5432)
   ├──► 2. File Upload ───────────────► Amazon S3 (Private Bucket) + Metadata in RDS + Job in SQS
   └──► 3. Render Back to UI ─────────◄ Reads processed metadata from RDS & streams object from S3
                                              ▲
ECS SQS Worker on Private EC2 (Tier 2) ───────┘
   └── Polls SQS Queue ─► Verifies S3 Object & Computes SHA-256/Preview ─► Updates RDS Status to READY
```

## Repository Structure

```
Project-1/
├── app/                        # Full-stack Node.js + Express + React Web App & SQS Worker
│   ├── client/                 # Vite + React frontend (minimal, clean, responsive UI)
│   ├── public/                 # Built React static bundle served by Express
│   ├── src/
│   │   ├── config.js           # Environment config (RDS, S3, SQS, Auth)
│   │   ├── db.js               # PostgreSQL pool & schema initialization
│   │   ├── aws.js              # S3 & SQS clients (AWS & LocalStack compatible)
│   │   ├── auth.js             # Password hashing (scrypt) & HMAC session tokens
│   │   ├── app.js              # Express routes (/health, /api/auth/*, /api/uploads/*)
│   │   ├── processor.js        # SQS job processor (SHA-256 checksum & text preview)
│   │   ├── server.js           # HTTP server entrypoint
│   │   └── worker.js           # SQS consumer worker for async file processing
│   ├── test/                   # Automated unit & API tests
│   ├── Dockerfile
│   └── package.json
├── nginx/                      # Nginx reverse proxy simulating Public ALB for local testing
├── terraform/                  # Complete AWS Infrastructure as Code (VPC, SG, IAM, RDS, S3, SQS, ALB, ECS)
├── docs/
│   ├── IMPLEMENTATION_PLAN.md  # Phased implementation roadmap
│   ├── AWS_SETUP_GUIDE.md      # Step-by-step AWS Console & Terraform setup guide (English)
│   └── AWS_HINGLISH_GUIDE.md   # Step-by-step AWS setup & service explanation (Hinglish)
└── docker-compose.yml          # Full local 3-tier simulation (Nginx ALB + App + Worker + Postgres + LocalStack)
```

## Quick Start (Local 3-Tier Simulation)

1. Start Docker Desktop.
2. From `Project-1/`:
   ```bash
   docker compose up --build
   ```
3. Open `http://localhost:8080` in your browser.
4. Sign up for an account, upload an image or text/JSON file, watch it transition from `PROCESSING` (via SQS worker) to `READY`, and see it rendered back in the UI from S3!

## Deploy to AWS

See [docs/AWS_SETUP_GUIDE.md](./docs/AWS_SETUP_GUIDE.md) (English) or [docs/AWS_HINGLISH_GUIDE.md](./docs/AWS_HINGLISH_GUIDE.md) (Hinglish) for both:
1. **Automated setup with Terraform** (`terraform/` directory), and
2. **Manual step-by-step AWS Console setup** covering VPC, Subnets, Route Tables, Security Groups, IAM, RDS, S3, SQS, Private EC2 + ECS, and ALB.
