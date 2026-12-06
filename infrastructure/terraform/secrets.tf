# ==============================================================================
# Secrets Manager & Random Password
# ==============================================================================

resource "random_password" "admin" {
  length           = 24
  special          = true
  override_special = "!#$%&*()-_=+[]{}<>:?"
}

resource "aws_secretsmanager_secret" "admin" {
  name        = "yoyo-admin-credentials-${var.environment}"
  description = "Admin username and password for the application"

  tags = {
    Name        = "yoyo-admin-credentials-${var.environment}"
    Environment = var.environment
  }
}

resource "aws_secretsmanager_secret_version" "admin" {
  secret_id = aws_secretsmanager_secret.admin.id
  secret_string = jsonencode({
    username = var.admin_username
    password = random_password.admin.result
  })
}
