# Terraform Deployment

This folder contains a minimal Terraform configuration that can provision:

1. **S3 bucket** – For storing JSON data (default, cheapest option).
2. **(Optional)** DynamoDB table – For structured key‑value data.
3. **(Optional)** RDS PostgreSQL instance – For a relational database.

> **Tip:** Leave the optional resources commented out until you decide to use them.

## Usage

```bash
# Navigate to the terraform directory
cd infrastructure/terraform

# Initialise the provider plugins
terraform init

# Review the plan
terraform plan -out=tfplan

# Apply the plan
terraform apply tfplan
```

All outputs will be displayed on the terminal and can be referenced in your application (e.g., read from environment variables or a config file). The S3 bucket name and ARN are available as outputs.

## Customisation

- Edit `variables.tf` to set the AWS region, environment, or bucket name.
- Uncomment and set the DynamoDB / RDS variables to enable those resources.

## Cleaning up

```bash
terraform destroy
```
