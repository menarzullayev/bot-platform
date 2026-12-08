# CLAUDE.md

Read [AGENTS.md](AGENTS.md) first; it holds the layout, commands and rules for this repository.

Claude-specific notes:

- Run the Worker checks from `worker/` with `pnpm`. The full list is in AGENTS.md.
- Report results in Uzbek Latin, with each check marked PASSED, FAILED, SKIPPED or BLOCKED and the exact command.
- Do not deploy, merge, or change Cloudflare secrets or D1 data. Those are the owner's steps.
