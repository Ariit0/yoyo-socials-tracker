# ==============================================================================
# Lambda Function
# ==============================================================================

data "archive_file" "lambda_zip" {
  type        = "zip"
  output_path = "${path.module}/../lambda.zip"
  source_dir  = "${path.module}/../../server"
  excludes    = ["src", "*.ts", "tsconfig.json"]
}

resource "aws_lambda_function" "api" {
  function_name    = "yoyo-api-${var.environment}"
  role             = aws_iam_role.lambda_role.arn
  handler          = "dist/lambda.default"
  runtime          = "nodejs24.x"
  memory_size      = 512
  filename         = data.archive_file.lambda_zip.output_path
  source_code_hash = data.archive_file.lambda_zip.output_base64sha256
  timeout          = 60

  environment {
    variables = {
      USE_S3               = "true"
      S3_BUCKET_NAME       = var.s3_bucket_name
      REGION               = var.aws_region
      ADMIN_SECRET_NAME    = aws_secretsmanager_secret.admin.name
      AWS_LAMBDA_LOG_LEVEL = "DEBUG"
    }
  }

  tags = local.common_tags
}
