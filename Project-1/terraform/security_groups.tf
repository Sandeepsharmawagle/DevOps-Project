# Custom Security Group 1: Public ALB
resource "aws_security_group" "alb" {
  name        = "${var.project_name}-sg-alb"
  description = "Allow public HTTP traffic to ALB and forward to private app tier"
  vpc_id      = aws_vpc.main.id

  tags = {
    Name = "${var.project_name}-sg-alb"
  }
}

resource "aws_security_group_rule" "alb_http_in" {
  type              = "ingress"
  from_port         = 80
  to_port           = 80
  protocol          = "tcp"
  cidr_blocks       = ["0.0.0.0/0"]
  security_group_id = aws_security_group.alb.id
  description       = "Public HTTP traffic"
}

resource "aws_security_group_rule" "alb_to_app_out" {
  type                     = "egress"
  from_port                = 3000
  to_port                  = 3000
  protocol                 = "tcp"
  source_security_group_id = aws_security_group.app.id
  security_group_id        = aws_security_group.alb.id
  description              = "Forward traffic to ECS app tasks only"
}

# Custom Security Group 2: Private Compute Tier (Private EC2s + ECS Tasks)
resource "aws_security_group" "app" {
  name        = "${var.project_name}-sg-app"
  description = "Allow traffic on port 3000 ONLY from Public ALB; no SSH open"
  vpc_id      = aws_vpc.main.id

  tags = {
    Name = "${var.project_name}-sg-app"
  }
}

resource "aws_security_group_rule" "app_from_alb_in" {
  type                     = "ingress"
  from_port                = 3000
  to_port                  = 3000
  protocol                 = "tcp"
  source_security_group_id = aws_security_group.alb.id
  security_group_id        = aws_security_group.app.id
  description              = "Inbound app traffic strictly from ALB"
}

resource "aws_security_group_rule" "app_to_rds_out" {
  type                     = "egress"
  from_port                = 5432
  to_port                  = 5432
  protocol                 = "tcp"
  source_security_group_id = aws_security_group.rds.id
  security_group_id        = aws_security_group.app.id
  description              = "PostgreSQL connection to private RDS"
}

resource "aws_security_group_rule" "app_https_out" {
  type              = "egress"
  from_port         = 443
  to_port           = 443
  protocol          = "tcp"
  cidr_blocks       = ["0.0.0.0/0"]
  security_group_id = aws_security_group.app.id
  description       = "HTTPS outbound via NAT for ECR, S3, SQS, CloudWatch, SSM"
}

resource "aws_security_group_rule" "app_dns_udp_out" {
  type              = "egress"
  from_port         = 53
  to_port           = 53
  protocol          = "udp"
  cidr_blocks       = [var.vpc_cidr]
  security_group_id = aws_security_group.app.id
  description       = "VPC DNS resolution (UDP)"
}

resource "aws_security_group_rule" "app_dns_tcp_out" {
  type              = "egress"
  from_port         = 53
  to_port           = 53
  protocol          = "tcp"
  cidr_blocks       = [var.vpc_cidr]
  security_group_id = aws_security_group.app.id
  description       = "VPC DNS resolution (TCP)"
}

resource "aws_security_group_rule" "app_imds_out" {
  type              = "egress"
  from_port         = 80
  to_port           = 80
  protocol          = "tcp"
  cidr_blocks       = ["169.254.169.254/32"]
  security_group_id = aws_security_group.app.id
  description       = "EC2/ECS instance metadata & IAM credentials"
}

# Custom Security Group 3: Private Data Tier (RDS PostgreSQL)
resource "aws_security_group" "rds" {
  name        = "${var.project_name}-sg-rds"
  description = "Allow PostgreSQL 5432 ONLY from private app security group"
  vpc_id      = aws_vpc.main.id

  tags = {
    Name = "${var.project_name}-sg-rds"
  }
}

resource "aws_security_group_rule" "rds_from_app_in" {
  type                     = "ingress"
  from_port                = 5432
  to_port                  = 5432
  protocol                 = "tcp"
  source_security_group_id = aws_security_group.app.id
  security_group_id        = aws_security_group.rds.id
  description              = "PostgreSQL strictly from private app tier"
}
