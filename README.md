# bot-platform

Bitta Cloudflare Worker orqali ko'p Telegram botni boshqarish platformasi: bot ro'yxati D1 bazasida, bot tokenlari AES-GCM bilan shifrlangan, har bot uchun shablon (template) tanlanadi.

Batafsil arxitektura, admin API va D1 migratsiyalari: [worker/README.md](worker/README.md).

## Tuzilma

| Papka | Vazifasi |
|---|---|
| `worker/src/runtime/` | Worker kirish nuqtasi (`fetch`, `scheduled`) |
| `worker/src/presentation/` | HTTP yuzalari: webhook, sayt, admin API, Mini App API |
| `worker/src/modules/<feature>/` | Funksiya modullari: `domain` (sof mantiq), `application` (use case), `infrastructure` (adapterlar) |
| `worker/src/infrastructure/` | D1, env, log, metrics, Sentry, keshlash, cheklovlar |
| `worker/src/shared/` | Matnlar (i18n), D1 port tipi, JSON/HTTP yordamchilari |
| `worker/migrations/` | D1 sxema migratsiyalari |
| `miniapp/` | Telegram Mini App (Vite emas, `build.mjs`) |
| `site/`, `brand/` | Sayt va brend fayllari (build skriptlari bilan) |
| `scripts/` | Operator skriptlari (`scripts/` ichidagi `print` dastur chiqishi) |

Qatlam qoidalari `worker/.dependency-cruiser.cjs` da yozilgan va `pnpm run depcruise` bilan tekshiriladi.

## Mahalliy ishlatish

Node 26 (`worker/.nvmrc`) va pnpm 12.23.0 kerak.

```powershell
cd worker
pnpm install --frozen-lockfile
pnpm run typecheck
pnpm run lint
pnpm run format:check
pnpm run depcruise
pnpm test
pnpm run build
```

Lokal server va D1: `worker/README.md` ning "Lokal sinov" bo'limi. Muhit o'zgaruvchilari namunasi: `worker/.dev.vars.example` va ildizdagi `.env.example` (faqat nomlar, qiymatsiz).

## Sirlar va muhit

Sirlar git'ga kirmaydi. Production sirlari `wrangler secret put` bilan qo'yiladi: `TOKEN_KEY`, `ADMIN_TOKEN`, ixtiyoriy `SENTRY_DSN`, `FX_API_KEY`. Repo ichidagi shifrlangan sirlar (agar bo'lsa) `sops` + age bilan, `.sops.yaml` qoidalari bo'yicha.

## Monitoring

- `GET /health`: Worker tirikmi.
- Xatolar (admin, card, scheduled) `SENTRY_DSN` bo'lsa Sentry'ga yuboriladi. Yuborish matni tozalanadi: bot tokenlari maskalanadi, foydalanuvchi ma'lumoti yuborilmaydi. DSN bo'lmasa hech narsa yuborilmaydi.
- Heartbeat serverless uchun o'chirilgan (0008.15a).

## Deploy

`deploy.yml` faqat qo'lda (`workflow_dispatch`) ishga tushadi va `DEPLOY_ENABLED=true` talab qiladi. Rollout davomida `main` ga merge deploy qilmaydi; push trigger rollout tugagach egasining roziligi bilan qaytariladi.

## CI

`ci.yml` reusable workflow `menarzullayev/.github` `ci-node.yml@v1.6` ni chaqiradi (standard rejim: pnpm lock, Prettier, ESLint, typecheck, build, Vitest + diff coverage, audit, gitleaks, dependency-cruiser). Skrinshot regressiyasi alohida `shots` job'da.

## Hujjatlar

- [AGENTS.md](AGENTS.md): kodda ishlovchi agentlar uchun qoidalar
- [CLAUDE.md](CLAUDE.md): Claude uchun qisqa yo'riqnoma
- [SECURITY.md](SECURITY.md): xavfsizlik xabarlari
- [docs/adr/](docs/adr/): arxitektura qarorlari
- [docs/RUNBOOK.md](docs/RUNBOOK.md): operatsiyalar

## Litsenziya

LICENSE hali qo'yilmagan (egasi qarori kutilmoqda; repo ochiq).
