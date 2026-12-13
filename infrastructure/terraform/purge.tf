# ==============================================================================
# Fortnightly purge of soft-deleted data (server/src/store/purge.ts)
# ==============================================================================
# EventBridge invokes the API Lambda every 14 days with { "task": "purge" }; the
# handler runs purgeDeleted() instead of Fastify. Data soft-deleted more than
# 14 days ago is removed; S3 versioning keeps old versions recoverable.

resource "aws_cloudwatch_event_rule" "purge" {
  name                = "yoyo-purge-deleted-${var.environment}"
  description         = "Fortnightly purge of data soft-deleted more than 14 days ago"
  schedule_expression = "rate(14 days)" # deleted data lasts 14-28 days

  tags = local.common_tags
}

resource "aws_cloudwatch_event_target" "purge" {
  rule  = aws_cloudwatch_event_rule.purge.name
  arn   = aws_lambda_function.api.arn
  input = jsonencode({ task = "purge" })
}

resource "aws_lambda_permission" "purge_schedule" {
  statement_id  = "AllowEventBridgePurge"
  action        = "lambda:InvokeFunction"
  function_name = aws_lambda_function.api.function_name
  principal     = "events.amazonaws.com"
  source_arn    = aws_cloudwatch_event_rule.purge.arn
}

# Purging a social deletes its own objects (payments, drink menu, drink orders).
# Inline so the deploy role needs only iam:PutRolePolicy, not iam:CreatePolicyVersion.
resource "aws_iam_role_policy" "purge_s3_delete" {
  name = "yoyo-purge-s3-delete-${var.environment}"
  role = aws_iam_role.lambda_role.id

  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        Effect   = "Allow"
        Action   = ["s3:DeleteObject"]
        Resource = ["${aws_s3_bucket.data_bucket.arn}/*"]
      },
    ]
  })
}
