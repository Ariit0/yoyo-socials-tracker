# Yoyo Badminton Social Tracker

A full‑stack application to track people who owe money for badminton socials, calculate distributed costs, and estimate potential profits.

## Tech stack

| Layer | Technology |
|-------|-----------|
| **Front‑end** | React (TypeScript) + Vite, deployed as a static site on S3 + CloudFront |
| **Back‑end** | Node.js (TypeScript) + Fastify, deployed as a Lambda function behind API Gateway V2 |
| **Storage** | S3 bucket (deployed) / JSON files on disk (local dev) |
| **Auth** | Secrets Manager (deployed) / environment variables (local dev) |
| **Infrastructure** | Terraform (IaC) |

### Deployed architecture

```
Frontend:  socials.ariito.com → CloudFront → S3 (yoyo-social-s3-website)
API:       api.ariito.com    → API Gateway V2 → Lambda (yoyo-api-dev) → S3 (yoyo-social-data)
```

## Prerequisites

- **Node.js** 20+ (nvm recommended)
- **Terraform** 1.0+ ([install guide](https://developer.hashicorp.com/terraform/install))
- **AWS access** via the AWS Console (see note below)

### AWS access note

The `ariito-sdk` AWS CLI profile hangs during credential chain resolution, so **AWS operations must be performed via the AWS Console**. Terraform runs in its own isolated process and does not use the CLI credential chain, so it works fine.

## Project layout

```
├── client/                # React front‑end (Vite)
│   └── src/
│       ├── App.tsx        # Routing, DashboardView extraction, login screen
│       ├── api.ts         # API client (VITE_API_URL‑based)
│       └── hooks/         # React Query hooks (useSocials, etc.)
├── server/                # Fastify back‑end
│   └── src/
│       ├── index.ts       # App factory (createApp)
│       ├── lambda.ts      # Lambda handler (exports handler for @fastify/aws-lambda)
│       ├── store/index.ts # Storage dispatch layer (S3 vs local, lazy‑loaded)
│       ├── store-s3.ts    # S3 storage implementation
│       ├── store.ts       # Local JSON file storage
│       └── routes/        # Socials, payments, auth, ping
├── infrastructure/        # Terraform IaC + deploy script
│   ├── terraform/         # AWS infrastructure (S3, Lambda, API Gateway, CloudFront)
│   └── lambda.zip         # Lambda deployment bundle (git‑ignored)
├── data/                  # Local JSON data files (not git‑ignored; used in local dev)
│   ├── socials.json       # List of all socials
│   └── {socialId}.json    # Payments for each social
├── deploy.sh              # One‑command deploy (infra + backend + frontend)
├── docs/                  # Documentation
│   ├── api/openapi.yaml   # OpenAPI 3.1 specification
│   ├── architecture/      # Backend, frontend, security architecture docs
│   ├── deployment/        # Deployment guide
│   └── aws-security.md    # AWS security posture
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
The Vite dev server proxies API requests to the backend (no `/badminton/` prefix needed in the browser).

Data is stored as JSON files in the project‑root `data/` directory:
- `socials.json` — list of all socials
- `{socialId}.json` — payments for each individual social

### 3. Environment variables (optional)

| Variable        | Default | Description                          |
|-----------------|---------|--------------------------------------|
| `PORT`          | `4000`  | Server listen port                   |
| `USE_S3`        | `false` | Set to `true` to use S3 instead of disk |
| `S3_BUCKET_NAME`| —       | S3 bucket name (required if `USE_S3=true`) |
| `REGION`        | `ap-southeast-2` | AWS region for S3           |
| `AUTH_USERNAME` | `admin` | Admin username (local dev only; deployed uses Secrets Manager) |
| `AUTH_PASSWORD` | `admin` | Admin password (local dev only; deployed uses Secrets Manager) |

## Terraform / AWS deployment

### Quick deploy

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

### Environments

| Variable         | Values   | S3 data bucket             | Lambda name          |
|------------------|----------|----------------------------|----------------------|
| `ENVIRONMENT`    | `dev`    | `yoyo-social-data-dev`     | `yoyo-api-dev`       |
| `ENVIRONMENT`    | `prod`   | `yoyo-social-data-prod`    | `yoyo-api-prod`      |

### What Terraform provisions

- **S3 data bucket** — stores socials and payments JSON objects
- **S3 website bucket** — hosts the React frontend
- **Lambda function** — Node.js 22.x, 512 MB, 60 s timeout, no VPC (public internet access)
- **API Gateway V2** (HTTP) — routes to Lambda, handles CORS and auth
- **CloudFront distribution** — serves the frontend with custom domain + HTTPS
- **Secrets Manager secret** — stores admin credentials
- **IAM roles / policies** — Lambda execution role with S3 and Secrets Manager access

### Manual Terraform steps

```bash
cd infrastructure/terraform

# Initialise
terraform init

# Plan
terraform plan -var="environment=dev"

# Apply (prompts for approval)
terraform apply -var="environment=dev"

# Destroy (dev only — be careful!)
terraform destroy -var="environment=dev"
```

## Deployment checklist

- [ ] AWS Console access confirmed (CLI `ariito-sdk` profile hangs)
- [ ] `terraform init` run successfully
- [ ] `terraform plan` reviewed — no unexpected changes
- [ ] `terraform apply` executed for `dev` environment
- [ ] Lambda configured with env vars: `USE_S3=true`, `S3_BUCKET_NAME`, `ADMIN_SECRET_NAME`, `REGION`
- [ ] API Gateway V2 deployed and linked to Lambda
- [ ] CloudFront distribution deployed with custom domain (`api.ariito.com` / `socials.ariito.com`)
- [ ] Frontend `VITE_API_URL` set to the API Gateway endpoint with `/badminton/` prefix

## API reference

All API routes are prefixed with `/badminton/`.

### Authentication

| Method | Path | Description | Auth |
|--------|------|-------------|------|
| `POST` | `/badminton/auth/login` | Login with credentials, returns JWT token | No |
| `POST` | `/badminton/auth/logout` | Invalidate current token | Yes |
| `GET`  | `/badminton/auth/verify` | Verify current token | Yes |

### Socials

| Method | Path | Description | Auth |
|--------|------|-------------|------|
| `GET`    | `/badminton/socials`         | List all socials | Yes |
| `GET`    | `/badminton/socials/:id`     | Get social details | Yes |
| `GET`    | `/badminton/socials/:id/public` | Public registration page data | No |
| `POST`   | `/badminton/socials`         | Create a new social | Yes |
| `PATCH`  | `/badminton/socials/:id`     | Update a social | Yes |
| `DELETE` | `/badminton/socials/:id`     | Delete a social | Yes |
| `POST`   | `/badminton/socials/:id/payments` | Add attendees / payments | Yes |
| `POST`   | `/badminton/socials/:id/register` | Self‑register for a social | No |

### Payments

| Method | Path | Description | Auth |
|--------|------|-------------|------|
| `GET`    | `/badminton/payments` | List payments (filterable by `paid`, `socialId`) | Yes |
| `PATCH`  | `/badminton/payments/:id` | Update payment (mark paid, adjust amount) | Yes |
| `DELETE` | `/badminton/payments/:id` | Remove a payment | Yes |

### Health

| Method | Path | Description | Auth |
|--------|------|-------------|------|
| `GET`  | `/badminton/ping` | Health check | No |
| `GET`  | `/` | API root message | No |

For the full OpenAPI 3.1 specification, see [docs/api/openapi.yaml](docs/api/openapi.yaml).

## Documentation

| Document | Path |
|----------|------|
| OpenAPI spec | [docs/api/openapi.yaml](docs/api/openapi.yaml) |
| Backend architecture | [docs/architecture/backend-architecture.md](docs/architecture/backend-architecture.md) |
| Frontend architecture | [docs/architecture/frontend-architecture.md](docs/architecture/frontend-architecture.md) |
| Security | [docs/architecture/security.md](docs/architecture/security.md) |
| Deployment guide | [docs/deployment/deployment-guide.md](docs/deployment/deployment-guide.md) |
| AWS security posture | [docs/aws-security.md](docs/aws-security.md) |
