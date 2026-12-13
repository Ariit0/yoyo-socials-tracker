variable "aws_region" {
  description = "AWS region to deploy resources"
  type        = string
  default     = "ap-southeast-2"
}

variable "environment" {
  description = "Deployment environment (dev or prod)"
  type        = string
  default     = "dev"

  validation {
    condition     = contains(["dev", "prod"], var.environment)
    error_message = "Environment must be either \"dev\" or \"prod\"."
  }
}

variable "s3_bucket_name" {
  description = "Name of the S3 bucket for JSON data"
  type        = string
  default     = "yoyo-social-data"
}

variable "frontend_bucket_name" {
  description = "Name of the S3 bucket for frontend static hosting"
  type        = string
  default     = "yoyo-social-s3-website"
}

variable "admin_username" {
  description = "Admin username for the application"
  type        = string
  default     = "admin"
}

variable "drinks_username" {
  description = "Username of the drinks-only login (manages drinks, nothing else)"
  type        = string
  default     = "drinks"
}


