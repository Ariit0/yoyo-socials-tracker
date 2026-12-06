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

# CNAME record for api.ariito.com -> API Gateway regional endpoint
resource "aws_route53_record" "api" {
  zone_id = local.hosted_zone_id
  name    = "api"
  type    = "CNAME"

  ttl     = 300
  records = [aws_api_gateway_domain_name.api.regional_domain_name]
}
