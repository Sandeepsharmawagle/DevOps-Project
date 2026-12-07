# DevOps-Project

Production-style **AWS Cloud & DevOps** projects with full-stack applications, containerization, CI validation, and Terraform Infrastructure-as-Code.

---

## Featured Project: [Project-1 — 3-Tier AWS CloudVault](./Project-1/README.md)

A **3-tier cloud-native application** deployed on AWS behind a **Public Application Load Balancer**, running containerized compute (**ECS on Private EC2 instances**) inside isolated **VPC subnets** with **Custom Security Groups**, **least-privilege IAM roles**, **Amazon RDS (PostgreSQL)**, **Amazon S3**, and **Amazon SQS (+ DLQ)**.

### Architecture Diagram

```mermaid
flowchart TD
    User["User Browser"] -->|"HTTP :80"| ALB["Public ALB (Tier 1: Public Subnets / sg-alb)"]
    ALB -->|"TCP :3000"| Web["ECS Web Service: React + Express (Tier 2: Private App Subnets / sg-app)"]
    Web -->|"TCP :5432"| RDS["Amazon RDS PostgreSQL 16 (Tier 3: Private DB Subnets / sg-rds)"]
    Web -->|"PutObject / GetObject"| S3["Private S3 Bucket (AES-256)"]
    Web -->|"SendMessage"| SQS["Amazon SQS Queue + DLQ"]
    Worker["ECS SQS Worker (Tier 2: Private App Subnets)"] -->|"Poll / Delete"| SQS
    Worker -->|"Verify & SHA-256"| S3
    Worker -->|"Update READY Status"| RDS
```

### Core Capabilities Covered
- **Networking & VPC:** Multi-AZ `10.0.0.0/16` VPC with Public, Private App, and Private DB subnets, Internet Gateway, NAT Gateway, and isolated Route Tables.
- **Custom Security Groups:** Strict tier-to-tier firewall rules (`sg-alb` → `sg-app` → `sg-rds`), zero SSH exposure (SSM managed).
- **IAM:** Scoped EC2 Instance Profile, ECS Task Execution Role, and least-privilege ECS Task Role for S3 and SQS.
- **Application Flow:** `User Signup → Account Dashboard → File Upload to S3 → Async SQS Processing → Inline Preview & Download`.
- **Frontend:** Minimal, clean, responsive **React 19 + Vite** UI ([client/](./Project-1/app/client)) with password visibility toggle, file search, and inline preview modal.
- **CI Validation:** Automated GitHub Actions ([ci.yml](./.github/workflows/ci.yml)) running React builds, API/worker tests, Docker multi-stage builds, and `terraform validate`.

---

## Quick Links
- [Project Overview & Local Docker Setup](./Project-1/README.md)
- [Implementation Plan](./Project-1/docs/IMPLEMENTATION_PLAN.md)
- [AWS Setup Guide (English)](./Project-1/docs/AWS_SETUP_GUIDE.md)
- [AWS Setup Guide (Hinglish)](./Project-1/docs/AWS_HINGLISH_GUIDE.md)
- [Terraform Modules](./Project-1/terraform)
