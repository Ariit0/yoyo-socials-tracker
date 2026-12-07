# Security Considerations

## IAM Role Design

### Current Setup: Single SuperDeveloper Role

This project uses a single `SuperDeveloper` IAM role with broad permissions across all provisioned AWS resources. This is appropriate for:

- Personal/dev projects
- Single-user accounts
- Early-stage development

### What the SuperDeveloper Role Can Do

The `SuperDeveloper` role (assumed by IAM user `ariito-sdk`) has permissions to:

- **S3**: Create, configure, and manage buckets and objects
- **Route 53**: Manage hosted zones and DNS records
- **Secrets Manager**: Create and manage secrets
- **IAM**: Create/modify roles, policies, and attach them
- **Lambda**: Create, update, and delete Lambda functions
- **API Gateway**: Manage API resources
- **CloudFront**: Create/update distributions, origin access identities, and invalidations
- **CloudWatch Logs**: Create log groups and streams
- **ACM**: Request and manage certificates
- **Tagging**: Tag resources across services

### Known Security Trade-offs

#### `iam:PassRole` with Wildcard Resource

The policy grants `iam:PassRole` on `role/*`. This is flagged by AWS as a potential privilege escalation risk because it allows passing any IAM role to an AWS service.

**Why it's acceptable here:**
- Single-account, single-user setup
- No shared team access
- The underlying IAM user (`ariito-sdk`) already has full IAM manage permissions

**When to revisit:**
- Adding team members
- Multi-account setup
- Production environment

#### Broad `Resource: "*"` on Most Statements

Many policy statements use `Resource: "*"` rather than specific ARNs. This is convenient but means permissions aren't scoped to this project's resources.

**When to tighten:**
- Add project-specific resource tags
- Scope resources to ARN patterns (e.g., `yoyo-*`)
- Split into per-project roles

## Future Improvements

- [ ] Scope `iam:PassRole` to specific role ARNs
- [ ] Add `iam:PassedToService` condition keys
- [ ] Narrow `Resource` fields to project-specific ARN patterns
- [ ] Create dedicated IAM roles per project
- [ ] Enable AWS CloudTrail for audit logging
- [ ] Rotate IAM credentials regularly
- [ ] Enable MFA on the root account and IAM user
