variable "project_name" {
  description = "Prefix for all AWS resources"
  type        = string
  default     = "tier3-devops"
}

variable "aws_region" {
  description = "AWS Region to deploy into"
  type        = string
  default     = "us-east-1"
}

variable "vpc_cidr" {
  description = "CIDR block for the 3-tier VPC"
  type        = string
  default     = "10.0.0.0/16"
}

variable "availability_zones" {
  description = "Two Availability Zones for multi-AZ Tier-1, Tier-2, and Tier-3 subnets"
  type        = list(string)
  default     = ["us-east-1a", "us-east-1b"]
}

variable "ec2_instance_type" {
  description = "Instance type for Private ECS EC2 worker hosts"
  type        = string
  default     = "t3.small"
}

variable "desired_ec2_count" {
  description = "Desired number of Private EC2 instances in ECS cluster"
  type        = number
  default     = 2
}

variable "db_name" {
  description = "PostgreSQL database name"
  type        = string
  default     = "tier3app"
}

variable "db_username" {
  description = "PostgreSQL master username"
  type        = string
  default     = "appadmin"
}

variable "db_password" {
  description = "PostgreSQL master password (min 8 chars)"
  type        = string
  sensitive   = true
}

variable "app_session_secret" {
  description = "HMAC secret used to sign session cookies"
  type        = string
  sensitive   = true
}

variable "image_tag" {
  description = "Docker image tag pushed to ECR"
  type        = string
  default     = "latest"
}
