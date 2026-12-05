variable "aws_region" {
  description = "AWS region to deploy resources"
  type        = string
  default     = "us-east-1"
}

variable "environment" {
  description = "Deployment environment (dev, prod, etc.)"
  type        = string
  default     = "dev"
}

variable "s3_bucket_name" {
  description = "Name of the S3 bucket for JSON data"
  type        = string
  default     = "badminton-social-data-${terraform.workspace}"
}

# Uncomment and set if using DynamoDB
#variable "dynamodb_table_name" {
#  description = "Name of the DynamoDB table"
#  type        = string
#  default     = "badminton_socials"
#}

# Uncomment and set if using RDS
#variable "rds_identifier" {
#  description = "RDS instance identifier"
#  type        = string
#  default     = "badminton-social-rds"
#}
#variable "rds_db_name" {
#  description = "Database name"
#  type        = string
#  default     = "badminton_socials"
#}
#variable "rds_username" {
#  description = "RDS master username"
#  type        = string
#  default     = "postgres"
#}
#variable "rds_password" {
#  description = "RDS master password"
#  type        = string
#  sensitive   = true
#}
