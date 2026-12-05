# Badminton Social Tracker

A full‑stack application to track people who owe money for badminton socials, calculate distributed costs, and estimate potential profits.

## Tech stack

- **Front‑end**: React (TypeScript) + Vite
- **Back‑end**: Node.js (TypeScript) + Fastify
- **Storage**: JSON files on disk (local dev) / S3 bucket (deployed)

## Prerequisites

- **Node.js** 20+ (nvm recommended)
- **Terraform** 1.0+ ([install guide](https://developer.hashicorp.com/terraform/install))
- **AWS credentials** configured (see below)

### AWS credentials

Terraform needs AWS credentials to provision infrastructure. The easiest way is to use the AWS CLI profile:

```bash
# Install the AWS CLI if you haven't already
# https://docs.aws.amazon.com/cli/latest/userguide/getting-started-install.html

# Configure your credentials (follow the prompts)
aws configure

# Or use a specific profile
export AWS_PROFILE=default
```

Terraform will pick up these credentials automatically. You can verify they work:

```bash
aws sts get-caller-identity
```

## Project layout

```
├── client/            # React front‑end (Vite)
├── server/            # Fastify back‑end
├── infrastructure/    # Terraform IaC
│   └── terraform/
├── data/              # Local JSON data files (git‑ignored in prod)
│   ├── socials.json   # List of all socials
│   └── {socialId}.json  # Payments for each social
└── README.md
```

## Local development

### 1. Install dependencies

```bash
# Server
cd server && npm install

# Client
cd ../client && npm install
```

### 2. Start the servers

Open two terminals:

```bash
# Terminal 1 — Backend (port 4000)
cd server && npm run dev

# Terminal 2 — Frontend (port 5173)
cd client && npm run dev
```

The API is available at `http://localhost:4000` and the frontend at `http://localhost:5173`.

Data is stored as JSON files in the `data/` directory:
- `socials.json` — list of all socials
- `{socialId}.json` — payments for each individual social

### 3. Environment variables (optional)

| Variable        | Default | Description                          |
|-----------------|---------|--------------------------------------|
| `PORT`          | `4000`  | Server listen port                   |
| `USE_S3`        | `false` | Set to `true` to use S3 instead of disk |
| `S3_BUCKET_NAME`| —       | S3 bucket name (required if `USE_S3=true`) |
| `AWS_REGION`    | `ap-southeast-2` | AWS region for S3           |

## Terraform / AWS deployment

### 1. Navigate to the Terraform directory

```bash
cd infrastructure/terraform
```

### 2. Initialize

```bash
terraform init
```

### 3. Plan

```bash
terraform plan -var="environment=dev"
```

This shows you what Terraform will create/modify without making changes.

### 4. Apply

```bash
terraform apply -var="environment=dev"
```

Type `yes` when prompted. Terraform will provision the S3 bucket in your AWS account.

### Environments

| Variable         | Values   | Bucket name pattern        |
|------------------|----------|----------------------------|
| `environment`    | `dev`    | `yoyo-social-data-dev`     |
| `environment`    | `prod`   | `yoyo-social-data-prod`    |

### Destroy (dev only — be careful!)

```bash
terraform destroy -var="environment=dev"
```

## Deployment checklist

- [ ] AWS credentials configured and verified (`aws sts get-caller-identity`)
- [ ] `terraform init` run successfully
- [ ] `terraform plan` reviewed — no unexpected changes
- [ ] `terraform apply` executed for `dev` environment
- [ ] Server configured with `USE_S3=true` and correct `S3_BUCKET_NAME` / `AWS_REGION`
- [ ] Frontend API URL updated to point to the deployed backend

## API reference

| Method   | Path                        | Description                  |
|----------|-----------------------------|------------------------------|
| `GET`    | `/socials`                  | List all socials             |
| `GET`    | `/socials/:id`              | Get social details           |
| `GET`    | `/socials/:id/public`       | Public registration page data|
| `POST`   | `/socials`                  | Create a new social          |
| `PATCH`  | `/socials/:id`              | Update a social              |
| `DELETE` | `/socials/:id`              | Delete a social              |
| `POST`   | `/socials/:id/payments`     | Add attendees                |
| `POST`   | `/socials/:id/register`     | Self-register                |
| `GET`    | `/payments`                 | List payments (filterable)   |
| `PATCH`  | `/payments/:id`             | Update payment (mark paid, etc.) |
| `DELETE` | `/payments/:id`             | Remove a payment             |

## Migration from old store

If you have an existing `data/store.json`, run the migration script:

```bash
cd server && npx tsx scripts/migrate.ts
```

This splits the monolithic store into `socials.json` + per-social `{socialId}.json` files and backs up the old file as `store.json.migrated`.
