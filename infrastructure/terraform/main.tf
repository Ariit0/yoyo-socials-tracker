terraform {
  required_version = ">= 1.0"
  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = ">= 4.0"
    }
  }
}

provider "aws" {
  region = var.aws_region
}

# S3 bucket for JSON data storage
resource "aws_s3_bucket" "data_bucket" {
  bucket = var.s3_bucket_name

  tags = {
    Name = "${var.s3_bucket_name}"
    Environment = var.environment
  }
}

resource "aws_s3_bucket_acl" "data_bucket" {
  bucket = aws_s3_bucket.data_bucket.id
  acl    = "private"
}

resource "aws_s3_bucket_versioning" "data_bucket" {
  bucket = aws_s3_bucket.data_bucket.id

  versioning_configuration {
    status = "Enabled"
  }
}

# Optional: DynamoDB table for structured data (uncomment to use)
#resource "aws_dynamodb_table" "socials" {
#  name           = var.dynamodb_table_name
#  billing_mode   = "PAY_PER_REQUEST"
#  hash_key       = "id"
#  attribute {
#    name = "id"
#    type = "S"
#  }
#  tags = {
#    Name = "${var.dynamodb_table_name}"
#    Environment = var.environment
#  }
#}

# Optional: RDS PostgreSQL instance (uncomment to use)
#resource "aws_db_instance" "postgre_sql" {
#  identifier              = var.rds_identifier
#  engine                  = "postgres"
#  engine_version          = "14.4"
#  instance_class          = "db.t3.micro"
#  allocated_storage       = 20
#  db_name                 = var.rds_db_name
#  username                = var.rds_username
#  password                = var.rds_password
#  parameter_group_name    = "default.postgres14"
#  skip_final_snapshot     = true
#  vpc_security_group_ids  = [aws_security_group.rds_sg.id]
#}

#resource "aws_security_group" "rds_sg" {
#  name        = "rds-sg"
#  description = "Security group for RDS"
#  vpc_id      = aws_vpc.main.id
#}

#resource "aws_vpc" "main" {
#  cidr_block = "10.0.0.0/16"
#}
