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

# CNAME record for api.ariito.com -> API Gateway V2 regional endpoint
resource "aws_route53_record" "api" {
  zone_id = local.hosted_zone_id
  name    = "api"
  type    = "CNAME"

  ttl     = 300
  records = [aws_apigatewayv2_domain_name.api.domain_name_configuration[0].target_domain_name]
}


