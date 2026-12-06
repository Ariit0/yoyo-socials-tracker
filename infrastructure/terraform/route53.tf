# ==============================================================================
# Route 53 Records
# ==============================================================================

# CNAME record for socials.ariito.com -> S3 website endpoint
resource "aws_route53_record" "socials" {
  zone_id = local.hosted_zone_id
  name    = "socials"
  type    = "CNAME"

  ttl     = 300
  records = [aws_s3_bucket_website_configuration.frontend.website_endpoint]
}
