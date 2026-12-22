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

# The bucket policy lives in cloudfront.tf (aws_s3_bucket_policy.frontend_cloudfront):
# only CloudFront's origin access identity can read objects. A bucket has one
# policy, so a second aws_s3_bucket_policy here would overwrite it on every apply.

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

# No lifecycle expiration on this bucket. Expiration counts from upload time,
# not from when a file stops being used, so a rule here deletes the live site
# once nobody has deployed for that long. Old build files are removed by
# `./deploy.sh cleanup` instead, which only deletes files the live build no
# longer has.
