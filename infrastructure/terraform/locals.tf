# ==============================================================================
# Common tags for all resources
# ==============================================================================

locals {
  hosted_zone_id = "Z077502122J3U3CMQWZ8N"

  common_tags = {
    Project     = "yoyo-baddie-tracker"
    Environment = var.environment
    ManagedBy   = "terraform"
    Repository  = "yoyo_baddie_tracker"
  }
}
