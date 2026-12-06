# ==============================================================================
# Route 53 Records
# ==============================================================================

# CNAME record for socials.ariito.com -> CloudFront distribution
resource "aws_route53_record" "socials" {
  zone_id = local.hosted_zone_id
  name    = "socials"
  type    = "CNAME"

  ttl     = 300
  records = [aws_cloudfront_distribution.frontend.domain_name]
}
