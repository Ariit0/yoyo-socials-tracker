output "s3_bucket_id" {
  description = "ID of the S3 bucket"
  value       = aws_s3_bucket.data_bucket.id
}

output "s3_bucket_arn" {
  description = "ARN of the S3 bucket"
  value       = aws_s3_bucket.data_bucket.arn
}

# Uncomment if using DynamoDB
#output "dynamodb_table_name" {
#  description = "Name of the DynamoDB table"
#  value       = aws_dynamodb_table.socials.name
#}

# Uncomment if using RDS
#output "rds_endpoint" {
#  description = "Endpoint address of the RDS instance"
#  value       = aws_db_instance.postgre_sql.endpoint
#}
