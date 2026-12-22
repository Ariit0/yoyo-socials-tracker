#!/usr/bin/env bash
# ==============================================================================
# deploy.sh — Local deployment script for Yoyo Badminton Social Tracker
#
# Usage:
#   ./deploy.sh [infra|backend|frontend|cleanup|all]
#
# Defaults to 'all' (infra + backend + frontend).
# Pass 'infra' to only run terraform plan/apply.
# Pass 'backend' to build & deploy Lambda.
# Pass 'frontend' to build & deploy static site to S3.
# Pass 'cleanup' to delete old frontend files the live build no longer uses.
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
PYTHON="/usr/bin/python3"

# Load nvm for node/npm/npx
if [ -s "$HOME/.nvm/nvm.sh" ]; then
  export NVM_DIR="$HOME/.nvm"
  . "$NVM_DIR/nvm.sh"
fi

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
CYAN='\033[0;36m'
NC='\033[0m' # No Color

LOG_FILE="$SCRIPT_DIR/deploy.log"

log()  { echo -e "${GREEN}[deploy]${NC} $*" | tee -a "$LOG_FILE"; }
step() { echo -e "\n${CYAN}━━━ $* ━━━${NC}" | tee -a "$LOG_FILE"; }
warn() { echo -e "${YELLOW}[warn]${NC} $*" | tee -a "$LOG_FILE"; }
err()  { echo -e "${RED}[error]${NC} $*" >&2 | tee -a "$LOG_FILE"; }
info() { echo -e "${BLUE}[info]${NC} $*" | tee -a "$LOG_FILE"; }

# Trap errors: print context when something fails
trap 'err "Script failed at line $LINENO (command: $BASH_COMMAND), exit code $?"' ERR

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
  if ! command -v aws &>/dev/null; then
    warn "aws CLI not found — frontend S3 upload will be skipped"
  fi
  [ "$missing" -eq 1 ] && exit 1
  log "Prerequisites check passed."
}

# ---------------------------------------------------------------------------
# Infra: terraform plan & apply
# ---------------------------------------------------------------------------
deploy_infra() {
  step "Deploying infrastructure (env=$ENVIRONMENT, region=$AWS_REGION)"

  info "Changing to directory: $TF_DIR"
  cd "$TF_DIR"
  info "Current directory: $(pwd)"

  info "Initializing Terraform (downloading providers — this may take a minute)..."
  terraform init -input=false

  info "Running terraform plan (this may take a minute)..."
  terraform plan -var="environment=$ENVIRONMENT" -var="aws_region=$AWS_REGION" \
    -no-color -detailed-exitcode > tf_plan.out 2>&1 || true

  if grep -q "No changes" tf_plan.out; then
    log "No infrastructure changes detected."
  elif grep -q "Error" tf_plan.out; then
    err "Terraform plan failed. See tf_plan.out for details."
    cat tf_plan.out
    exit 1
  else
    info "Changes detected — showing summary:"
    grep -E '^\+|^-|~' tf_plan.out | head -30
    echo "..."

    if [ "${FORCE_APPLY:-false}" = "true" ]; then
      info "FORCE_APPLY=true — proceeding with apply..."
      terraform apply -var="environment=$ENVIRONMENT" -var="aws_region=$AWS_REGION" \
        -auto-approve -input=false -no-color
    else
      info "Applying changes (review the output below)..."
      terraform apply -var="environment=$ENVIRONMENT" -var="aws_region=$AWS_REGION" \
        -input=false -no-color
    fi
  fi

  info "Extracting Terraform outputs..."
  terraform output -json > tf_outputs.json
  log "Infrastructure deployment complete."
}

# ---------------------------------------------------------------------------
# Backend: build server, zip, update Lambda
# ---------------------------------------------------------------------------
deploy_backend() {
  step "Building & deploying Lambda (env=$ENVIRONMENT)"

  info "Changing to directory: $SERVER_DIR"
  cd "$SERVER_DIR"
  info "Current directory: $(pwd)"

  # Install server dependencies (always clean to ensure overrides/postinstall run)
  info "Installing server dependencies..."
  npm ci

  info "Compiling TypeScript..."
  npm run build

  info "Creating Lambda deployment package..."
  cd "$ROOT_DIR"
  rm -f "$TF_DIR/lambda.zip"
  $PYTHON -c "
import zipfile, os, sys, fnmatch
zip_path = '$TF_DIR/lambda.zip'
server_dir = '$SERVER_DIR'
excludes = ['src', '*.ts', 'tsconfig.json']
with zipfile.ZipFile(zip_path, 'w', zipfile.ZIP_DEFLATED) as zf:
    for root, dirs, files in os.walk(server_dir):
        # Skip excluded directories
        rel = os.path.relpath(root, server_dir)
        skip = False
        for exc in excludes:
            if fnmatch.fnmatch(os.path.basename(root), exc) or (rel != '.' and rel.startswith(exc + os.sep)):
                skip = True
                break
        if skip:
            continue
        # Skip excluded file patterns
        for f in files:
            if any(fnmatch.fnmatch(f, exc) for exc in excludes):
                continue
            full = os.path.join(root, f)
            arc = os.path.relpath(full, server_dir)
            zf.write(full, arc)
print(f'Created {zip_path}')
"
  local zip_size=$(du -h "$TF_DIR/lambda.zip" | cut -f1)
  log "Lambda artifact created: $zip_size"

  info "Updating Lambda function via Terraform..."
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
  step "Building & deploying frontend (env=$ENVIRONMENT)"

  # Use the custom API domain
  local api_url="https://api.ariito.com"
  log "API Gateway custom domain: $api_url"

  info "Changing to directory: $CLIENT_DIR"
  cd "$CLIENT_DIR"
  info "Current directory: $(pwd)"

  # Install deps if node_modules missing
  if [ ! -d node_modules ]; then
    info "Installing client dependencies..."
    npm ci
  else
    info "Client dependencies already installed."
  fi

  if [ -n "$api_url" ]; then
    info "Building frontend with VITE_API_URL=$api_url..."
    VITE_API_URL="$api_url" npm run build
  else
    info "Building frontend (no API_BASE set — using relative paths)..."
    npm run build
  fi

  # Upload to S3 if AWS CLI is available
  if command -v aws &>/dev/null; then
    local frontend_bucket=""
    if [ -f "$TF_DIR/tf_outputs.json" ]; then
      frontend_bucket=$($PYTHON -c "import json; d=json.load(open('$TF_DIR/tf_outputs.json')); print(d.get('frontend_bucket_name',{}).get('value',''))" 2>/dev/null || true)
    fi

    if [ -n "$frontend_bucket" ]; then
      info "Uploading to S3 bucket: $frontend_bucket"
      # Zero-downtime: sync without --delete so old files stay in S3 during the
      # invalidation window.  Vite cache-busts all asset filenames (e.g.
      # index-abc123.js), so CloudFront only needs index.html to be refreshed.
      #
      # Cache headers, so browsers (mobile especially, where a hard refresh is
      # awkward) pick up a new deploy on their next visit:
      #   assets/*    hashed names never change content → cache for a year
      #   everything  else (index.html, unhashed files) → no-cache: the
      #               browser revalidates on every load (a cheap 304 if unchanged)
      # Assets go up before index.html so the new HTML never points at a file
      # that is not there yet.
      aws s3 sync "$CLIENT_DIR/dist/assets" "s3://$frontend_bucket/assets" \
        --cache-control "public, max-age=31536000, immutable"
      aws s3 sync "$CLIENT_DIR/dist" "s3://$frontend_bucket" \
        --exclude "assets/*" --exclude "index.html" \
        --cache-control "no-cache"
      aws s3 cp "$CLIENT_DIR/dist/index.html" "s3://$frontend_bucket/index.html" \
        --cache-control "no-cache" --content-type "text/html; charset=utf-8"
      log "Frontend uploaded to S3 bucket: $frontend_bucket"

      # Invalidate only index.html — assets are hash-busted and already cached
      info "Invalidating CloudFront index.html..."
      local cloudfront_dist_id=""
      if [ -f "$TF_DIR/tf_outputs.json" ]; then
        cloudfront_dist_id=$($PYTHON -c "import json; d=json.load(open('$TF_DIR/tf_outputs.json')); print(d.get('cloudfront_distribution_id',{}).get('value',''))" 2>/dev/null || true)
      fi

      if [ -n "$cloudfront_dist_id" ]; then
        info "Submitting CloudFront invalidation (ID: $cloudfront_dist_id)..."
        # Capture the output rather than piping it into `grep -q`: grep exits at
        # the first match, which kills the writer and, under pipefail, turned a
        # successful invalidation into a warning.
        local cf_out cf_err=0
        cf_out=$(aws cloudfront create-invalidation \
          --distribution-id "$cloudfront_dist_id" \
          --paths "/index.html" \
          --profile "$AWS_PROFILE" \
          --region ap-southeast-2 \
          --no-paginate \
          --output text 2>&1) || cf_err=$?
        echo "$cf_out"
        if [ "$cf_err" -eq 0 ]; then
          log "CloudFront invalidation submitted successfully."
        else
          warn "CloudFront invalidation failed (exit $cf_err)."
          warn "If the output above is AccessDenied, the IAM role lacks 'cloudfront:CreateInvalidation':"
          warn "add it to the SuperDeveloper role in the AWS Console, or run"
          warn "'aws cloudfront create-invalidation --distribution-id $cloudfront_dist_id --paths /index.html' manually."
        fi
      else
        warn "CloudFront distribution ID not found in outputs — skipping invalidation."
      fi

      log "Frontend deployed to: https://socials.ariito.com/"
      info "Old build files are kept for tabs still open on the old build."
      info "Remove them later (a day is safe) with: ./deploy.sh cleanup"
    else
      warn "Could not determine frontend bucket name. Skipping S3 upload."
    fi
  else
    warn "AWS CLI not found — skipping S3 upload."
    warn "Manually run: aws s3 sync client/dist s3://<frontend-bucket>"
  fi
}

# ---------------------------------------------------------------------------
# Cleanup: delete frontend files the live build no longer uses
# ---------------------------------------------------------------------------
# Frontend deploys never delete, so a tab left open on the old build can still
# load its old assets. Run this a while after a deploy (a day is safe) to
# remove them. It only runs when client/dist is the build that is live, and
# never deletes a file that is in client/dist.
cleanup_frontend() {
  step "Removing old frontend build files from S3"

  if ! command -v aws &>/dev/null; then
    warn "AWS CLI not found — skipping cleanup."
    return
  fi

  local frontend_bucket=""
  if [ -f "$TF_DIR/tf_outputs.json" ]; then
    frontend_bucket=$($PYTHON -c "import json; d=json.load(open('$TF_DIR/tf_outputs.json')); print(d.get('frontend_bucket_name',{}).get('value',''))" 2>/dev/null || true)
  fi
  if [ -z "$frontend_bucket" ]; then
    warn "Could not determine frontend bucket name. Skipping cleanup."
    return
  fi

  local dist="$CLIENT_DIR/dist"
  if [ ! -f "$dist/index.html" ]; then
    err "$dist/index.html not found — build or deploy the frontend first."
    exit 1
  fi

  # Refuse unless the local build is the live one, otherwise its files would
  # not be the ones the site needs.
  if ! aws s3 cp "s3://$frontend_bucket/index.html" - | cmp -s - "$dist/index.html"; then
    err "client/dist does not match the live index.html — run './deploy.sh frontend' first."
    exit 1
  fi

  local stale
  stale=$(comm -23 \
    <(aws s3api list-objects-v2 --bucket "$frontend_bucket" --query 'Contents[].Key' --output text | tr '\t' '\n' | grep -v '^None$' | sort) \
    <(cd "$dist" && find . -type f | sed 's|^\./||' | sort))

  if [ -z "$stale" ]; then
    log "No old files in $frontend_bucket."
    return
  fi

  info "Files in $frontend_bucket that are not in the live build:"
  echo "$stale" | sed 's/^/  /'

  if [ "${FORCE_CLEANUP:-false}" != "true" ]; then
    read -r -p "Delete these $(echo "$stale" | wc -l) files? [y/N] " answer
    if [ "$answer" != "y" ] && [ "$answer" != "Y" ]; then
      info "Nothing deleted."
      return
    fi
  fi

  while IFS= read -r key; do
    aws s3 rm "s3://$frontend_bucket/$key"
  done <<< "$stale"
  log "Old frontend files removed."
}

# ---------------------------------------------------------------------------
# Main
# ---------------------------------------------------------------------------
main() {
  local target="${1:-all}"

  step "Yoyo Badminton Social Tracker — Deployment"
  info "Target: $target"
  info "Environment: $ENVIRONMENT"
  info "Region: $AWS_REGION"
  info "AWS Profile: $AWS_PROFILE"

  check_prerequisites
  log "Starting deployment..."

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
    cleanup)
      cleanup_frontend
      ;;
    all)
      deploy_infra
      deploy_backend
      deploy_frontend
      ;;
    *)
      err "Unknown target: $target"
      echo "Usage: $0 [infra|backend|frontend|cleanup|all]"
      exit 1
      ;;
  esac

  log "=== Deployment complete! ==="
}

main "$@"
