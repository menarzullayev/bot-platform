# ADR 0001: L3 layout and serverless monitoring

Status: accepted, 2026-12-09. Decisions 0007 (engineering standard) and 0008.9, 0008.15, 0008.15a, 0008.16, 0008.22 of the rollout.

## Context

The Worker had a flat `src/` (calc, miniapp, templates, webhook next to each other) with no enforced boundaries, a lint configuration that did not run in CI, and no error reporting outside the logs.

## Decision

1. Layers under `worker/src/`: `runtime/` (entry), `presentation/` (HTTP), `modules/<feature>/{domain,application,infrastructure}`, `infrastructure/`, `shared/`.
2. The layer rules are code: `worker/.dependency-cruiser.cjs`, run by `pnpm run depcruise` and by CI (`dependency-cruiser: true`). Domain is pure; application does not reach presentation or runtime; infrastructure does not reach application or presentation; `shared/` is a leaf; cycles are not allowed.
3. Serverless error reporting goes to Sentry by one envelope POST per error, without the SDK. It is off without `SENTRY_DSN`, scrubs bot tokens and sends no user, chat or request data.
4. The heartbeat is off for serverless (0008.15a). `/health` is the liveness check. `/ready` and `/metrics` are not required for a serverless process (0008.22).
5. Diff coverage gate is 80 from PR3 on (0008.16).

## Consequences

- Moving code between layers now fails CI instead of relying on review.
- The template registry is a type-level cycle that the rules exclude. It is removed when the `Template` contract moves to `modules/templates/domain`.
- Fluent (0008.15) is not adopted yet. The Worker's texts stay in `shared/i18n` as TypeScript dictionaries until a separate decision.
- The owner sets `SENTRY_DSN` with `wrangler secret put`; until then errors are only logged.
