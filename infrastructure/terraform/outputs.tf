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
  description = "Website endpoint URL for the frontend (legacy, use CloudFront domain)"
  value       = aws_s3_bucket_website_configuration.frontend.website_endpoint
}

output "cloudfront_distribution_id" {
  description = "CloudFront distribution ID for frontend"
  value       = aws_cloudfront_distribution.frontend.id
}

output "cloudfront_domain_name" {
  description = "CloudFront domain name for frontend"
  value       = aws_cloudfront_distribution.frontend.domain_name
}

output "frontend_domain" {
  description = "Public domain for the frontend (socials.ariito.com)"
  value       = "socials.ariito.com"
}

output "api_gateway_url" {
  description = "API Gateway stage URL"
  value       = "${aws_apigatewayv2_api.api.id}.execute-api.ap-southeast-2.amazonaws.com/${aws_apigatewayv2_stage.api.name}"
}

output "api_gateway_custom_domain" {
  description = "Custom domain URL for API Gateway (api.ariito.com)"
  value       = "https://api.ariito.com"
}

output "lambda_function_arn" {
  description = "ARN of the Lambda function"
  value       = aws_lambda_function.api.arn
}


