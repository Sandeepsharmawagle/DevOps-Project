# AWS 3-Tier DevOps Project — VPC, Public ALB, ECS on Private EC2, RDS, S3 & SQS

[![CI — Build, Test & Validate](https://github.com/Sandeepsharmawagle/DevOps-Project/actions/workflows/ci.yml/badge.svg)](https://github.com/Sandeepsharmawagle/DevOps-Project/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](./LICENSE)
![AWS](https://img.shields.io/badge/AWS-VPC%20%7C%20ALB%20%7C%20ECS%20%7C%20RDS%20%7C%20S3%20%7C%20SQS-orange)
![Terraform](https://img.shields.io/badge/IaC-Terraform-7B42BC)
![React](https://img.shields.io/badge/Frontend-React%20%2B%20Vite-61DAFB)

An end-to-end **AWS 3-Tier Cloud Architecture & DevOps Reference Project** with **Terraform Infrastructure as Code**, **Docker Compose local simulation**, a **React + Node.js/Express** web application, and an asynchronous **Amazon SQS background worker**.

> Ideal for DevOps engineers, cloud learners, and interviews covering **AWS VPC networking, Custom Security Groups, IAM least-privilege roles, ECS on Private EC2 instances, Public Application Load Balancer (ALB), Amazon RDS PostgreSQL, Amazon S3, and Amazon SQS**.

---

## Featured Project: [Project-1 — CloudVault (3-Tier AWS Application)](./Project-1/README.md)

### End-to-End Application Flow
`User Signup → Account Dashboard → File Upload to S3 → Async SQS Worker Processing → File Rendered Back in React UI`

### 3-Tier AWS Architecture Diagram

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

---

## AWS Services & 3-Tier Security Group Matrix

| Tier | AWS Resources | Security Group | Inbound Rule | Purpose |
|---|---|---|---|---|
| **Tier 1 (Public)** | Public Subnets, IGW, NAT Gateway, Public ALB | `sg-alb` | `TCP 80` from `0.0.0.0/0` | Receives public HTTP traffic & runs `/health` checks |
| **Tier 2 (Private Compute)** | Private App Subnets, ECS Cluster on Private EC2s (ASG) | `sg-app` | `TCP 3000` **only from `sg-alb`** | Runs Web/API & SQS Worker containers (zero SSH port 22; SSM-managed) |
| **Tier 3 (Private Data)** | Private DB Subnets, Amazon RDS PostgreSQL 16 | `sg-rds` | `TCP 5432` **only from `sg-app`** | Isolated relational database (`users` and `uploads` tables) |
| **Storage, Queue & Auth** | Amazon S3, Amazon SQS + DLQ, IAM Roles | — | Least-privilege IAM Task Role | Private encrypted object storage & decoupled async file processing |

---

## Quick Start (Run 3-Tier Stack Locally with Docker)

```bash
git clone https://github.com/Sandeepsharmawagle/DevOps-Project.git
cd DevOps-Project/Project-1
docker compose up --build
```
Open `http://localhost:8080` in your browser to test the full **Nginx ALB → Private App → LocalStack (S3 + SQS) → PostgreSQL** stack locally.

---

## Frequently Asked Questions (FAQ)

### How do Private EC2 instances in ECS access ECR, S3, and SQS without a public IP?
They sit in **Private App Subnets** routed through a **NAT Gateway** in the Public Subnet (with an optional free **S3 Gateway VPC Endpoint**). Inbound internet access is blocked, while outbound AWS API calls work over HTTPS.

### How does the application stay secure without SSH port 22 or hardcoded AWS keys?
Private EC2 instances attach an **IAM Instance Profile** (`AmazonEC2ContainerServiceforEC2Role` + `AmazonSSMManagedInstanceCore`) for **AWS SSM Session Manager**, and ECS tasks use a scoped **IAM Task Role** for S3 and SQS operations.

### Why use Amazon SQS between S3 upload and UI rendering?
Uploading a file to **S3** and pushing a job message to **SQS** keeps API responses fast (`PROCESSING` state), while the separate **SQS Worker** service verifies objects, computes SHA-256 checksums, extracts text previews, and marks records `READY` in **RDS** (with a **Dead Letter Queue** after 3 retries).

---

## Documentation, Terraform & Project Index
- [Project-1 Overview & Architecture](./Project-1/README.md)
- [Implementation Plan (6 Phases)](./Project-1/docs/IMPLEMENTATION_PLAN.md)
- [AWS Setup Guide — Terraform & Console (English)](./Project-1/docs/AWS_SETUP_GUIDE.md)
- [AWS Setup Guide — Complete Walkthrough (Hinglish)](./Project-1/docs/AWS_HINGLISH_GUIDE.md)
- [Terraform IaC Modules (`vpc`, `security_groups`, `iam`, `s3_sqs`, `rds`, `alb`, `ecs`)](./Project-1/terraform)
- [GitHub Actions CI Workflow](./.github/workflows/ci.yml)
- [AI / LLM Repository Index (`llms.txt`)](./llms.txt)
- [Contributing Guide](./CONTRIBUTING.md)
