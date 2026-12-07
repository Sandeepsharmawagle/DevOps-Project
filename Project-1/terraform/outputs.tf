output "alb_url" {
  description = "Public URL of the Application Load Balancer"
  value       = "http://${aws_lb.public.dns_name}"
}

output "vpc_id" {
  description = "ID of the 3-tier VPC"
  value       = aws_vpc.main.id
}

output "ecr_repository_url" {
  description = "ECR repository URL for pushing Docker images"
  value       = aws_ecr_repository.app.repository_url
}

output "rds_endpoint" {
  description = "Private RDS PostgreSQL endpoint"
  value       = aws_db_instance.postgres.endpoint
}

output "s3_bucket_name" {
  description = "Private S3 bucket name for uploads"
  value       = aws_s3_bucket.uploads.bucket
}

output "sqs_queue_url" {
  description = "SQS queue URL for upload processing jobs"
  value       = aws_sqs_queue.uploads_queue.url
}
