# ==============================================================================
# Secrets Manager & Random Password
# ==============================================================================

resource "random_password" "admin" {
  length           = 24
  special          = true
  override_special = "!#$%&*()-_=+[]{}<>:?"
}

# Drinks-only login (catalog, menus, orders, prep). Read it from the secret in the AWS console.
resource "random_password" "drinks" {
  length           = 24
  special          = true
  override_special = "!#$%&*()-_=+[]{}<>:?"
}

resource "aws_secretsmanager_secret" "admin" {
  name        = "yoyo-admin-credentials-${var.environment}"
  description = "Admin username and password for the application"

  tags = local.common_tags
}

resource "aws_secretsmanager_secret_version" "admin" {
  secret_id = aws_secretsmanager_secret.admin.id
  secret_string = jsonencode({
    username       = var.admin_username
    password       = random_password.admin.result
    drinksUsername = var.drinks_username
    drinksPassword = random_password.drinks.result
  })
}
