output "s3_bucket_id" {
  description = "ID of the S3 bucket"
  value       = aws_s3_bucket.data_bucket.id
}

output "s3_bucket_arn" {
  description = "ARN of the S3 bucket"
  value       = aws_s3_bucket.data_bucket.arn
}

output "dynamodb_table_name" {
  description = "Name of the DynamoDB table"
  value       = aws_dynamodb_table.socials.name
}

output "api_gateway_url" {
  description = "API Gateway stage URL"
  value       = aws_api_gateway_stage.api.invoke_url
}

output "lambda_function_arn" {
  description = "ARN of the Lambda function"
  value       = aws_lambda_function.api.arn
}

# Uncomment if using RDS
#output "rds_endpoint" {
#  description = "Endpoint address of the RDS instance"
#  value       = aws_db_instance.postgre_sql.endpoint
#}
