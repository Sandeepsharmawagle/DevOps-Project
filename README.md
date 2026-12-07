# DevOps-Project

[![CI — Build, Test & Validate](https://github.com/Sandeepsharmawagle/DevOps-Project/actions/workflows/ci.yml/badge.svg)](https://github.com/Sandeepsharmawagle/DevOps-Project/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](./LICENSE)
![AWS](https://img.shields.io/badge/AWS-VPC%20%7C%20ALB%20%7C%20ECS%20%7C%20RDS%20%7C%20S3%20%7C%20SQS-orange)
![Terraform](https://img.shields.io/badge/IaC-Terraform-7B42BC)
![React](https://img.shields.io/badge/Frontend-React%20%2B%20Vite-61DAFB)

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

### 3-Tier Security Group Matrix
| Tier | Security Group | Inbound Allowed | Purpose |
|---|---|---|---|
| **Tier 1 (Public)** | `sg-alb` | `TCP 80` from `0.0.0.0/0` | Public Application Load Balancer |
| **Tier 2 (Private App)** | `sg-app` | `TCP 3000` **only from `sg-alb`** | Private EC2s + ECS Web & Worker tasks (no SSH port 22) |
| **Tier 3 (Private Data)** | `sg-rds` | `TCP 5432` **only from `sg-app`** | Isolated Amazon RDS PostgreSQL |

### Core Capabilities Covered
- **Networking & VPC:** Multi-AZ `10.0.0.0/16` VPC with Public, Private App, and Private DB subnets, Internet Gateway, NAT Gateway, and isolated Route Tables.
- **IAM:** Scoped EC2 Instance Profile (`ECS` + `SSM`), ECS Task Execution Role, and least-privilege ECS Task Role for S3 and SQS.
- **Application Flow:** `User Signup → Account Dashboard → File Upload to S3 → Async SQS Processing → Inline Preview & Download`.
- **Frontend:** Minimal, clean, responsive **React 19 + Vite** UI ([client/](./Project-1/app/client)) with password visibility toggle, file search, and inline preview modal.
- **CI Validation:** Automated GitHub Actions ([ci.yml](./.github/workflows/ci.yml)) running React builds, API/worker tests, Docker multi-stage builds, and `terraform validate`.

---

## Quick Start (Local 3-Tier Simulation)

```bash
cd Project-1
docker compose up --build
```
Open `http://localhost:8080` to test the full Nginx ALB → Private App → LocalStack (S3 + SQS) → PostgreSQL pipeline locally.

---

## Documentation & Guides
- [Project-1 Overview](./Project-1/README.md)
- [Implementation Plan](./Project-1/docs/IMPLEMENTATION_PLAN.md)
- [AWS Setup Guide (English)](./Project-1/docs/AWS_SETUP_GUIDE.md)
- [AWS Setup Guide (Hinglish)](./Project-1/docs/AWS_HINGLISH_GUIDE.md)
- [Terraform Infrastructure](./Project-1/terraform)
- [Contributing Guide](./CONTRIBUTING.md)
