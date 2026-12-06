#!/usr/bin/env bash
# ==============================================================================
# deploy.sh — Local deployment script for Yoyo Badminton Social Tracker
#
# Usage:
#   ./deploy.sh [infra|backend|frontend|all]
#
# Defaults to 'all' (infra + backend + frontend).
# Pass 'infra' to only run terraform plan/apply.
# Pass 'backend' to build & deploy Lambda.
# Pass 'frontend' to build & deploy static site to S3.
# ==============================================================================
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$SCRIPT_DIR"
TF_DIR="$ROOT_DIR/infrastructure/terraform"
SERVER_DIR="$ROOT_DIR/server"
CLIENT_DIR="$ROOT_DIR/client"
ENVIRONMENT="${ENVIRONMENT:-dev}"
AWS_REGION="${AWS_REGION:-ap-southeast-2}"
AWS_PROFILE="${AWS_PROFILE:-ariito-sdk}"
export AWS_PROFILE

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

log()  { echo -e "${GREEN}[deploy]${NC} $*"; }
warn() { echo -e "${YELLOW}[warn]${NC} $*"; }
err()  { echo -e "${RED}[error]${NC} $*" >&2; }

# ---------------------------------------------------------------------------
# Prerequisites
# ---------------------------------------------------------------------------
check_prerequisites() {
  local missing=0
  for cmd in node npm npx terraform; do
    if ! command -v "$cmd" &>/dev/null; then
      err "$cmd is not installed"
      missing=1
    fi
  done
  # AWS CLI is optional — only needed for frontend S3 upload
  if ! command -v aws &>/dev/null; then
    warn "aws CLI not found — frontend deployment will be skipped"
  fi
  [ "$missing" -eq 1 ] && exit 1
}

# ---------------------------------------------------------------------------
# Infra: terraform plan & apply
# ---------------------------------------------------------------------------
deploy_infra() {
  log "=== Deploying infrastructure (env=$ENVIRONMENT) ==="
  cd "$TF_DIR"

  terraform init -input=false

  # Check if there are changes
  terraform plan -var="environment=$ENVIRONMENT" -var="aws_region=$AWS_REGION" \
    -no-color -detailed-exitcode > tf_plan.out 2>&1 || true

  if grep -q "No changes" tf_plan.out; then
    log "No infrastructure changes detected."
  else
    if [ "${FORCE_APPLY:-false}" = "true" ]; then
      terraform apply -var="environment=$ENVIRONMENT" -var="aws_region=$AWS_REGION" \
        -auto-approve -input=false -no-color
    else
      terraform apply -var="environment=$ENVIRONMENT" -var="aws_region=$AWS_REGION" \
        -input=false -no-color
    fi
  fi

  # Save outputs for subsequent steps
  terraform output -json > tf_outputs.json
  log "Infrastructure deployment complete."
}

# ---------------------------------------------------------------------------
# Backend: build server, zip, update Lambda
# ---------------------------------------------------------------------------
deploy_backend() {
  log "=== Building & deploying Lambda (env=$ENVIRONMENT) ==="
  cd "$SERVER_DIR"

  # Install deps if node_modules missing
  [ ! -d node_modules ] && npm ci

  # Build TypeScript
  npm run build

  # Zip the dist folder (Terraform expects it at infrastructure/terraform/../lambda.zip)
  cd "$ROOT_DIR"
  rm -f "$TF_DIR/lambda.zip"
  cd "$SERVER_DIR"
  zip -r "$TF_DIR/lambda.zip" -q dist/

  log "Lambda artifact created: $TF_DIR/lambda.zip"

  # Now run terraform to upload the new zip to Lambda
  cd "$TF_DIR"
  terraform init -input=false 2>/dev/null || true
  terraform apply -var="environment=$ENVIRONMENT" -var="aws_region=$AWS_REGION" \
    -auto-approve -input=false -target=aws_lambda_function.api -no-color

  log "Lambda function updated."
}

# ---------------------------------------------------------------------------
# Frontend: build client, upload to S3
# ---------------------------------------------------------------------------
deploy_frontend() {
  log "=== Building & deploying frontend (env=$ENVIRONMENT) ==="

  # Get the API Gateway URL from terraform outputs
  local api_url=""
  if [ -f "$TF_DIR/tf_outputs.json" ]; then
    api_url=$(python3 -c "import json,sys; d=json.load(open('$TF_DIR/tf_outputs.json')); print(d.get('api_gateway_url',{}).get('value',''))" 2>/dev/null || true)
  fi

  if [ -z "$api_url" ]; then
    warn "Could not find API Gateway URL in terraform outputs."
    warn "The frontend will build but API calls may fail until API_BASE is set."
  fi

  cd "$CLIENT_DIR"

  # Install deps if node_modules missing
  [ ! -d node_modules ] && npm ci

  # Build with VITE_API_URL if we have it
  if [ -n "$api_url" ]; then
    log "Building frontend with API_BASE=$api_url"
    VITE_API_URL="$api_url" npm run build
  else
    log "Building frontend (no API_BASE set — will use relative paths)"
    npm run build
  fi

  # Upload to S3 if AWS CLI is available
  if command -v aws &>/dev/null; then
    local frontend_bucket=""
    if [ -f "$TF_DIR/tf_outputs.json" ]; then
      frontend_bucket=$(python3 -c "import json; d=json.load(open('$TF_DIR/tf_outputs.json')); print(d.get('frontend_bucket_name',{}).get('value',''))" 2>/dev/null || true)
    fi

    if [ -n "$frontend_bucket" ]; then
      log "Uploading to S3 bucket: $frontend_bucket"
      aws s3 sync "$CLIENT_DIR/dist" "s3://$frontend_bucket" --delete
      log "Frontend deployed to https://$frontend_bucket.s3-website-$AWS_REGION.amazonaws.com/"
    else
      warn "Could not determine frontend bucket name. Skipping S3 upload."
    fi
  else
    warn "AWS CLI not found — skipping S3 upload."
    warn "Manually run: aws s3 sync client/dist s3://<frontend-bucket> --delete"
  fi
}

# ---------------------------------------------------------------------------
# Main
# ---------------------------------------------------------------------------
main() {
  local target="${1:-all}"

  check_prerequisites

  case "$target" in
    infra)
      deploy_infra
      ;;
    backend)
      deploy_backend
      ;;
    frontend)
      deploy_frontend
      ;;
    all)
      deploy_infra
      deploy_backend
      deploy_frontend
      ;;
    *)
      err "Unknown target: $target"
      echo "Usage: $0 [infra|backend|frontend|all]"
      exit 1
      ;;
  esac

  log "=== Deployment complete! ==="
}

main "$@"
