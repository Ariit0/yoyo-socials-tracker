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
      REGION            = var.aws_region
      ADMIN_SECRET_NAME = aws_secretsmanager_secret.admin.name
    }
  }

  tags = {
    Name        = "yoyo-api-${var.environment}"
    Environment = var.environment
  }
}
