# Terraform Deployment

This folder contains the Terraform configuration for provisioning the Yoyo Badminton Social Tracker infrastructure on AWS.

## Resources Provisioned

1. **S3 Buckets**
   - **Data bucket** (`yoyo-social-data`) - Private bucket for storing JSON data, with versioning enabled.
   - **Frontend bucket** (`yoyo-social-s3-website`) - Public static website hosting for the frontend, with CORS and versioning enabled.

2. **Route 53** - CNAME record pointing `socials.ariito.com` to the S3 frontend bucket.

3. **Secrets Manager** - Randomly generated admin password stored as a secret.

4. **Lambda Function** - Node.js 22.x function (`yoyo-api-{env}`) that processes API requests and interacts with S3 and Secrets Manager.

5. **API Gateway** - REST API with a catch-all proxy resource (`{proxy+}`) integrated with the Lambda function.

6. **IAM** - Lambda execution role with policies for S3 access and Secrets Manager access.

## File Structure

| File | Description |
|---|---|
| `providers.tf` | Terraform & provider configuration (AWS, archive, random) |
| `locals.tf` | Route 53 hosted zone ID |
| `variables.tf` | Input variables (region, environment, bucket names, admin username) |
| `outputs.tf` | Output values (bucket names, API URL, Lambda ARN, etc.) |
| `s3.tf` | Data bucket + frontend bucket configuration |
| `route53.tf` | CNAME record for `socials.ariito.com` |
| `secrets.tf` | Random admin password + Secrets Manager secret |
| `iam.tf` | Lambda IAM role + S3/Secrets Manager policies |
| `lambda.tf` | Lambda function + zip archive data source |
| `apigateway.tf` | API Gateway REST API, proxy, deployment, stage, Lambda permission |

## Prerequisites

- Terraform >= 1.0
- AWS credentials configured (via `aws configure`, environment variables, or IAM role)
- The `server/dist` directory must exist (build output from the application)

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

## Variables

| Variable | Default | Description |
|---|---|---|
| `aws_region` | `ap-southeast-2` | AWS region to deploy resources |
| `environment` | `dev` | Deployment environment (`dev` or `prod`) |
| `s3_bucket_name` | `yoyo-social-data` | Name of the S3 data bucket |
| `frontend_bucket_name` | `yoyo-social-s3-website` | Name of the S3 frontend bucket |
| `admin_username` | `admin` | Admin username for the application |

## Outputs

| Output | Description |
|---|---|
| `data_s3_bucket_id` / `data_s3_bucket_arn` | Data bucket ID and ARN |
| `frontend_bucket_name` | Frontend bucket name |
| `frontend_bucket_website_endpoint` | S3 website endpoint URL |
| `frontend_domain` | `socials.ariito.com` |
| `api_gateway_url` | API Gateway stage invocation URL |
| `lambda_function_arn` | Lambda function ARN |

## Cleaning up

```bash
terraform destroy
```

This will remove all provisioned resources. Be sure to back up any data in the S3 buckets before running destroy.
