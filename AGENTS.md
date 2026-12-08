# AGENTS.md

Guidance for coding agents working in this repository. Project text is in Uzbek; code, commands and identifiers are English.

## Layout

- The Worker lives in `worker/`. All commands below run from `worker/` unless stated otherwise.
- Source layers under `worker/src/`: `runtime/` (entry), `presentation/` (HTTP), `modules/<feature>/{domain,application,infrastructure}`, `infrastructure/`, `shared/`.
- Dependency rules are enforced by `pnpm run depcruise` (`worker/.dependency-cruiser.cjs`). Do not add a rule exception to get green; fix the import or ask.
- `miniapp/`, `site/`, `brand/` and `scripts/` sit outside `worker/` and are built by scripts that `worker/package.json` calls.

## Commands

```powershell
cd worker
pnpm install --frozen-lockfile
pnpm run typecheck; pnpm run typecheck:app
pnpm run lint
pnpm run format:check
pnpm run depcruise
pnpm test
pnpm run build
```

Use `pnpm`, never `npm`: the lockfile is `worker/pnpm-lock.yaml` and `packageManager` pins pnpm 12.23.0.

## Rules

- Never run `wrangler deploy`, `wrangler publish`, `wrangler secret put` or any command that changes Cloudflare resources, KV, D1 data or secrets. Deploy is `deploy.yml`, manual, with the owner's OK.
- Never commit secrets, tokens, `.dev.vars`, `.env` files or D1 exports. Use `sops` for encrypted files only (`.sops.yaml`).
- Do not weaken tests, lint rules or the layer rules. A shortcut needs a `shortcut:` comment with its limit and the PR that removes it.
- New validation rules need a negative test.
- Commits: Conventional Commits, no AI attribution in commits or PR text.
- Never push to `main` directly (`.githooks/pre-push`; enable with `git config core.hooksPath .githooks`).

## Known shortcuts

- The template registry (`worker/src/modules/templates/application`) is imported for its types by the templates it registers; the cycle is excluded in `.dependency-cruiser.cjs`. Move the `Template` contract to `modules/templates/domain` when `Env`, `AppConfig` and `RateLimitOptions` are split out.
- ESLint strict rules are switched off per file group in `worker/eslint.config.js` (`shortcut:` reasons). Typing debt is removed in the typing PR.
- Per-bot `scheduled()` failures are logged but not sent to Sentry.
