# Priora

Personal priority board with **Todo → In Progress → Completed**, per-user Google (or local Dev) sign-in, IST reminders (default **9:30 AM**), and an in-app **Notifications** inbox.

## Stack

- Next.js (App Router) + TypeScript + Tailwind
- Auth.js — Google Sign-In + Dev sign-in fallback
- Prisma + **Neon Postgres** (local and production)
- dnd-kit kanban board
- Deploy: **GitHub → Vercel** (CI on PR/push; Vercel builds `main`)

## Local setup

```bash
cd /Users/shobhitjoshi/Developer/priora
cp .env.example .env
npm install
# Put your Neon DATABASE_URL in .env, then:
npx prisma migrate deploy
npm run dev
```

Open [http://localhost:3456](http://localhost:3456).

### Environment

| Variable | Purpose |
|----------|---------|
| `DATABASE_URL` | Neon **pooled** connection string (app / Vercel) |
| `DIRECT_URL` | Neon **direct** connection string (Prisma migrations) |
| `AUTH_SECRET` | Random secret for sessions (`openssl rand -base64 32`) |
| `AUTH_URL` | App origin (`http://localhost:3456` or `https://<app>.vercel.app`) |
| `AUTH_DEV_LOGIN` | `true` for Dev sign-in; use `false` in production with Google |
| `AUTH_GOOGLE_ID` / `AUTH_GOOGLE_SECRET` | Google Sign-In |
| `CRON_SECRET` | Bearer token for `/api/cron/reminders` |

## Deploy (Neon + Vercel + GitHub)

### Cost (free path)

- **Neon Free**: $0 — ~1 GB storage, compute scales to zero when idle.
- **Vercel Hobby**: $0 — personal/non-commercial; over-limit usage pauses (no card charge on Hobby).
- **Hobby cron limit**: at most **once per day**. This repo uses `0 4 * * *` (≈ 9:30 IST). The in-app 5s sweep still fires reminders while the app is open. For every-minute cron, upgrade to **Vercel Pro (~$20/mo)**.

### 1. Neon

1. Create a project at [https://console.neon.tech](https://console.neon.tech)
2. Copy the connection string (use the **pooled** URL if Neon shows one for serverless)
3. Keep it for Vercel `DATABASE_URL` and local `.env`

### 2. GitHub

```bash
gh auth login -h github.com
cd /Users/shobhitjoshi/Developer/priora
git init
git add .
git commit -m "Initial Priora app with Neon/Vercel deploy setup"
gh repo create priora --private --source=. --remote=origin --push
```

### 3. Vercel (GitHub pipeline)

1. Import the repo at [https://vercel.com/new](https://vercel.com/new) (connect GitHub)
2. Framework: Next.js (auto-detected)
3. Set **Production** env vars:

| Name | Value |
|------|--------|
| `DATABASE_URL` | Neon **pooled** URL (`-pooler` host) |
| `DIRECT_URL` | Neon **direct** URL (no `-pooler`) |
| `AUTH_SECRET` | `openssl rand -base64 32` |
| `AUTH_URL` | `https://<your-project>.vercel.app` |
| `AUTH_DEV_LOGIN` | `false` (after Google works) |
| `AUTH_GOOGLE_ID` | Google OAuth client id |
| `AUTH_GOOGLE_SECRET` | Google OAuth client secret |
| `CRON_SECRET` | random string |

4. Deploy — build runs `prisma migrate deploy` then `next build`
5. Google Cloud → OAuth client → Authorized redirect URI:  
   `https://<your-project>.vercel.app/api/auth/callback/google`  
   Origin: `https://<your-project>.vercel.app`

Every push to `main` triggers a Vercel production deploy. PRs get preview URLs. GitHub Actions (`.github/workflows/ci.yml`) runs tests/typecheck on PR and `main`.

### 4. Cron auth (optional)

Vercel Cron sends requests to `/api/cron/reminders`. If `CRON_SECRET` is set, authorize with `Authorization: Bearer <CRON_SECRET>`. Vercel’s built-in cron may not send that header by default on all setups — the in-app sweep covers interactive use.

## Scripts

| Command | What it does |
|---------|----------------|
| `npm run dev` | Dev server on port **3456** |
| `npm test` | Unit tests |
| `npm run build` | Migrate + production build |
| `npx prisma migrate deploy` | Apply migrations (CI/Vercel/local) |

## Product notes

- Reminders: date + time; default **09:30 IST**
- Fired reminders → **Notifications** (+ chime when the app is open)
- Board filters: period + per-column limit
- Task agent: find tasks / daily-weekly-monthly completed reports
- Each signed-in user only sees their own data
