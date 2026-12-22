# Deployment Guide

## Quick Start

```bash
# Deploy everything (infra + backend + frontend)
./deploy.sh all

# Deploy only infrastructure
./deploy.sh infra

# Deploy only the Lambda backend
./deploy.sh backend

# Deploy only the frontend static site
./deploy.sh frontend
```

## Environment Variables

| Variable       | Default   | Description                          |
|----------------|-----------|--------------------------------------|
| `ENVIRONMENT`  | `dev`     | `dev` or `prod`                      |
| `AWS_REGION`   | `ap-southeast-2` | AWS region                     |
| `FORCE_APPLY`  | `false`   | Auto-approve terraform apply         |

Example:
```bash
ENVIRONMENT=prod ./deploy.sh all
```

## How It Works

### Infrastructure (`infra`)
1. Runs `terraform init` in `infrastructure/terraform/`
2. Runs `terraform plan` to detect changes
3. Runs `terraform apply` (prompts for approval unless `FORCE_APPLY=true`)
4. Saves Terraform outputs to `tf_outputs.json` for subsequent steps

### Backend (`backend`)
1. Runs `npm run build` in `server/` (TypeScript compilation)
2. Zips `server/dist/` → `infrastructure/terraform/lambda.zip`
3. Runs `terraform apply` targeting only the Lambda function
   - Terraform detects the new code hash and updates the function

### Frontend (`frontend`)
1. Reads the API Gateway URL from Terraform outputs
2. Builds with `VITE_API_URL` set (so the client knows where to call the API)
3. If AWS CLI is available, syncs `client/dist/` to the frontend S3 bucket

## Prerequisites

- **Node.js** 22+ (for building server and client)
- **Terraform** (for infrastructure)
- **AWS CLI** (optional, needed for frontend S3 upload)
- AWS credentials configured (via `~/.aws/credentials`, env vars, or IAM role)

## Manual Steps (if needed)

### Update Lambda code without infra changes
```bash
cd server && npm run build
cd ../infrastructure/terraform
zip -r lambda.zip -q ../server/dist/
terraform apply -auto-approve -target=aws_lambda_function.api
```

### Re-deploy frontend only
```bash
./deploy.sh frontend
```

This uploads without deleting, so browsers still on the old `index.html` can load its assets. A day or so later, remove the old files with `./deploy.sh cleanup` (it lists them and asks before deleting; `FORCE_CLEANUP=true` skips the prompt).

### Force Lambda re-deploy (skip Terraform)
If you've already updated the zip but Terraform isn't detecting the change:
```bash
cd infrastructure/terraform
terraform state rm aws_lambda_function.api
terraform apply -auto-approve -target=aws_lambda_function.api
```

## URLs

| Resource        | Dev URL                                              |
|-----------------|------------------------------------------------------|
| Frontend        | `https://socials.ariito.com`                         |
| API Gateway     | Via Terraform output `api_gateway_url`               |
| Lambda Console  | `https://ap-southeast-2.console.aws.amazon.com/lambda` |
