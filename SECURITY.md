# Security policy

## Supported version

The `main` branch is the only supported version. The Worker runs from it after a manual deploy.

## Reporting a vulnerability

Do not open a public issue. Report privately: first the repository's **Security** tab, "Report a vulnerability" (private vulnerability reporting). Second, a direct message to the owner. Include the affected path, steps to reproduce, and the impact you expect. Do not include bot tokens, user data or other secrets in the report.

## Secrets

- Production secrets (`TOKEN_KEY`, `ADMIN_TOKEN`, `SENTRY_DSN`, `FX_API_KEY`) are stored with `wrangler secret put`, never in git.
- Files that must be stored in the repository encrypted use `sops` with age (`.sops.yaml`).
- Bot tokens are encrypted at rest (AES-GCM) and masked in logs.
