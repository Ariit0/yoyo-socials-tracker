output "data_s3_bucket_id" {
  description = "ID of the S3 bucket for data storage"
  value       = aws_s3_bucket.data_bucket.id
}

output "data_s3_bucket_arn" {
  description = "ARN of the S3 bucket for data storage"
  value       = aws_s3_bucket.data_bucket.arn
}

output "frontend_bucket_name" {
  description = "Name of the S3 bucket for frontend hosting"
  value       = aws_s3_bucket.frontend.id
}

output "frontend_bucket_website_endpoint" {
  description = "Website endpoint URL for the frontend"
  value       = aws_s3_bucket_website_configuration.frontend.website_endpoint
}

output "frontend_domain" {
  description = "Public domain for the frontend (socials.ariito.com)"
  value       = "socials.ariito.com"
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
