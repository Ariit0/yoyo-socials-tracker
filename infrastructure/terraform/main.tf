terraform {
  required_version = ">= 1.0"
  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = ">= 4.0"
    }
    archive = {
      source  = "hashicorp/archive"
      version = ">= 2.0"
    }
    random = {
      source  = "hashicorp/random"
      version = ">= 3.0"
    }
  }
}

provider "aws" {
  region = var.aws_region
}

# ==============================================================================
# Data Sources
# ==============================================================================

# Route 53 hosted zone ID for existing ariito.com domain
locals {
  hosted_zone_id = "Z077502122J3U3CMQWZ8N"
}

# ==============================================================================
# S3 Buckets — Data Storage
# ==============================================================================

resource "aws_s3_bucket" "data_bucket" {
  bucket = var.s3_bucket_name

  tags = {
    Name        = "${var.s3_bucket_name}"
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

# ==============================================================================
# S3 Buckets — Frontend Static Hosting
# ==============================================================================

resource "aws_s3_bucket" "frontend" {
  bucket = var.frontend_bucket_name

  tags = {
    Name        = "${var.frontend_bucket_name}"
    Environment = var.environment
  }
}

resource "aws_s3_bucket_public_access_block" "frontend" {
  bucket = aws_s3_bucket.frontend.id

  block_public_acls       = false
  block_public_policy     = false
  ignore_public_acls      = false
  restrict_public_buckets = false
}

resource "aws_s3_bucket_website_configuration" "frontend" {
  bucket = aws_s3_bucket.frontend.id

  index_document {
    suffix = "index.html"
  }

  error_document {
    key = "index.html"
  }
}

resource "aws_s3_bucket_policy" "frontend" {
  bucket = aws_s3_bucket.frontend.id

  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        Sid       = "PublicReadGetObject"
        Effect    = "Allow"
        Principal = "*"
        Action    = "s3:GetObject"
        Resource  = "${aws_s3_bucket.frontend.arn}/*"
      },
    ]
  })
}

resource "aws_s3_bucket_versioning" "frontend" {
  bucket = aws_s3_bucket.frontend.id

  versioning_configuration {
    status = "Enabled"
  }
}

resource "aws_s3_bucket_cors_configuration" "frontend" {
  bucket = aws_s3_bucket.frontend.id

  cors_rule {
    allowed_headers = ["*"]
    allowed_methods = ["GET"]
    allowed_origins = ["*"]
    expose_headers  = ["ETag"]
    max_age_seconds = 3000
  }
}

# ==============================================================================
# Route 53 Records
# ==============================================================================

# CNAME record for socials.ariito.com -> S3 website endpoint
resource "aws_route53_record" "socials" {
  zone_id = local.hosted_zone_id
  name    = "socials"
  type    = "CNAME"

  ttl         = 300
  records     = [aws_s3_bucket_website_configuration.frontend.website_endpoint]
}

# ==============================================================================
# Secrets Manager & Random Password
# ==============================================================================

resource "random_password" "admin" {
  length           = 24
  special          = true
  override_special = "!#$%&*()-_=+[]{}<>:?"
}

resource "aws_secretsmanager_secret" "admin" {
  name        = "yoyo-admin-credentials-${var.environment}"
  description = "Admin username and password for the application"

  tags = {
    Name        = "yoyo-admin-credentials-${var.environment}"
    Environment = var.environment
  }
}

resource "aws_secretsmanager_secret_version" "admin" {
  secret_id     = aws_secretsmanager_secret.admin.id
  secret_string = jsonencode({
    username = var.admin_username
    password = random_password.admin.result
  })
}

# ==============================================================================
# IAM Role & Policies
# ==============================================================================

resource "aws_iam_role" "lambda_role" {
  name = "yoyo-lambda-role-${var.environment}"

  assume_role_policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        Action = "sts:AssumeRole"
        Effect = "Allow"
        Principal = {
          Service = "lambda.amazonaws.com"
        }
      },
    ]
  })

  tags = {
    Name        = "yoyo-lambda-role-${var.environment}"
    Environment = var.environment
  }
}

resource "aws_iam_role_policy_attachment" "lambda_basic" {
  role       = aws_iam_role.lambda_role.name
  policy_arn = "arn:aws:iam::aws:policy/service-role/AWSLambdaBasicExecutionRole"
}

resource "aws_iam_role_policy_attachment" "s3_access" {
  role       = aws_iam_role.lambda_role.name
  policy_arn = aws_iam_policy.s3_access.arn
}

resource "aws_iam_role_policy_attachment" "secretsmanager_access" {
  role       = aws_iam_role.lambda_role.name
  policy_arn = aws_iam_policy.secretsmanager_access.arn
}

resource "aws_iam_policy" "s3_access" {
  name = "yoyo-s3-access-${var.environment}"

  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        Effect = "Allow"
        Action = [
          "s3:GetObject",
          "s3:PutObject",
          "s3:ListBucket",
        ]
        Resource = [
          aws_s3_bucket.data_bucket.arn,
          "${aws_s3_bucket.data_bucket.arn}/*",
        ]
      },
    ]
  })

  tags = {
    Name        = "yoyo-s3-access-${var.environment}"
    Environment = var.environment
  }
}

resource "aws_iam_policy" "secretsmanager_access" {
  name = "yoyo-secretsmanager-access-${var.environment}"

  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        Effect   = "Allow"
        Action   = "secretsmanager:GetSecretValue"
        Resource = aws_secretsmanager_secret.admin.arn
      },
    ]
  })

  tags = {
    Name        = "yoyo-secretsmanager-access-${var.environment}"
    Environment = var.environment
  }
}

# ==============================================================================
# Lambda Function
# ==============================================================================

data "archive_file" "lambda_zip" {
  type        = "zip"
  output_path = "${path.module}/../lambda.zip"
  source_dir  = "${path.module}/../../server/dist"
}

resource "aws_lambda_function" "api" {
  function_name    = "yoyo-api-${var.environment}"
  role             = aws_iam_role.lambda_role.arn
  handler          = "lambda.handler"
  runtime          = "nodejs22.x"
  filename         = data.archive_file.lambda_zip.output_path
  source_code_hash = data.archive_file.lambda_zip.output_base64sha256
  timeout          = 29

  environment {
    variables = {
      USE_S3            = "true"
      AWS_REGION        = var.aws_region
      ADMIN_SECRET_NAME = aws_secretsmanager_secret.admin.name
    }
  }

  tags = {
    Name        = "yoyo-api-${var.environment}"
    Environment = var.environment
  }
}

# ==============================================================================
# API Gateway
# ==============================================================================

resource "aws_api_gateway_rest_api" "api" {
  name        = "yoyo-api-${var.environment}"
  description = "Yoyo Badminton Social Tracker API"
}

resource "aws_api_gateway_resource" "proxy" {
  rest_api_id = aws_api_gateway_rest_api.api.id
  parent_id   = aws_api_gateway_rest_api.api.root_resource_id
  path_part   = "{proxy+}"
}

resource "aws_api_gateway_method" "proxy" {
  rest_api_id      = aws_api_gateway_rest_api.api.id
  resource_id      = aws_api_gateway_resource.proxy.id
  http_method      = "ANY"
  authorization    = "NONE"
}

resource "aws_api_gateway_integration" "lambda" {
  rest_api_id             = aws_api_gateway_rest_api.api.id
  resource_id             = aws_api_gateway_resource.proxy.id
  http_method             = aws_api_gateway_method.proxy.http_method
  integration_http_method = "POST"
  type                    = "AWS_PROXY"
  uri                     = aws_lambda_function.api.invoke_arn
}

resource "aws_api_gateway_deployment" "api" {
  rest_api_id = aws_api_gateway_rest_api.api.id

  depends_on = [
    aws_api_gateway_integration.lambda,
  ]

  triggers = {
    redeployment = sha1(jsonencode([
      aws_api_gateway_resource.proxy.id,
      aws_api_gateway_method.proxy.id,
      aws_api_gateway_integration.lambda.id,
    ]))
  }

  lifecycle {
    create_before_destroy = true
  }
}

resource "aws_api_gateway_stage" "api" {
  deployment_id = aws_api_gateway_deployment.api.id
  rest_api_id   = aws_api_gateway_rest_api.api.id
  stage_name    = var.environment
}

resource "aws_lambda_permission" "api_gateway" {
  statement_id  = "AllowAPIGateway"
  action        = "lambda:InvokeFunction"
  function_name = aws_lambda_function.api.function_name
  principal     = "apigateway.amazonaws.com"
  source_arn    = "${aws_api_gateway_rest_api.api.execution_arn}/*/*"
}

# ==============================================================================
# Commented-out RDS Infrastructure (future use)
# ==============================================================================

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
#
#resource "aws_security_group" "rds_sg" {
#  name        = "rds-sg"
#  description = "Security group for RDS"
#  vpc_id      = aws_vpc.main.id
#}
#
#resource "aws_vpc" "main" {
#  cidr_block = "10.0.0.0/16"
#}
