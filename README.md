# Priora

A personal priority board. Type or say a task, rank it, and see what is due next.

**Live app:** [priora-one-rho.vercel.app](https://priora-one-rho.vercel.app)

![Priora board with Todo, In Progress and Completed columns](docs/screenshots/board.jpg)

## Features

- **Board:** drag cards between Todo, In Progress and Completed, and filter by period, priority or count.
- **Quick add:** type or speak a line such as "Call the bank on Saturday" to add a task, move a card or set a reminder.
- **Upcoming:** every open task with a reminder, grouped into Overdue, Today, Tomorrow, This week and Later.
- **Edit a task:** open a card to rename it, change its priority or reminder, or delete it by holding the button.
- **Fix a title by voice:** say only the change, such as "change Monday to Friday" or "add the letter a to prior", and check it before saving.
- **Notifications:** reminders arrive in an in-app inbox, with a chime while Priora is open.
- **Google Calendar (optional):** connect it in Settings to get reminders on your phone while Priora is closed. Priora uses its own calendar and cannot see your other ones.
- **History:** completed tasks and tasks marked not required, 25 to a page.
- **Delete your account** in Settings, with everything stored about you.
- **Ask Priora:** find a task, or get a summary of the board or of completed work.
- **Light and dark mode**, on desktop and phone.
- **Install on your phone:** add the website to an iPhone or Android home screen and use it like an app. The steps are at `/install`.

Times follow each person's own time zone, taken from their device and changeable in Settings. Reminders default to 9:30 AM. Each signed-in user sees only their own tasks.

## Screenshots

All tasks shown are samples.

| Upcoming | Edit a task |
| --- | --- |
| ![Upcoming page with tasks grouped by day](docs/screenshots/upcoming.jpg) | ![An open task with rename, priority, reminder and delete controls](docs/screenshots/edit-task.jpg) |

| Dark mode | History |
| --- | --- |
| ![Board in dark mode](docs/screenshots/board-dark.jpg) | ![History page](docs/screenshots/history.jpg) |

<img src="docs/screenshots/phone.jpg" alt="Upcoming page on a phone" width="280"> <img src="docs/screenshots/edit-by-voice.jpg" alt="A title fixed by voice, with an Undo button, on a phone" width="280">

## Stack

- Next.js (App Router) + TypeScript + Tailwind
- Auth.js — Google Sign-In + Dev sign-in fallback
- Prisma + **Neon Postgres** (local and production)
- dnd-kit kanban board
- Deploy: **GitHub → Vercel** (CI on PR/push; Vercel builds `main`)

## Local setup

```bash
git clone https://github.com/zoom2ShobhitJoshi/priora.git
cd priora
cp .env.example .env
npm install
# Put your Neon DATABASE_URL in .env, then:
npx prisma migrate deploy
npm run dev
```

Open [http://localhost:3456](http://localhost:3456).

### Tests

| Command | What it checks |
|---------|----------------|
| `npm test` | Unit tests |
| `npm run test:integration` | Deleting an account, history pages and time zones against a real database |
| `npm run test:e2e` | The built app, clicked through in a real browser |

The last two start their own empty database in memory and never use the one in `.env`. The browser tests use the Chrome on your computer. On GitHub, `Test` and `End-to-end tests` run as separate jobs on every pull request.

### Environment

| Variable | Purpose |
|----------|---------|
| `DATABASE_URL` | Neon **pooled** connection string (`-pooler` host) |
| `AUTH_SECRET` | Random secret for sessions (`openssl rand -base64 32`) |
| `AUTH_URL` | App origin (`http://localhost:3456` or `https://<app>.vercel.app`) |
| `AUTH_DEV_LOGIN` | `true` for Dev sign-in; use `false` in production with Google |
| `AUTH_GOOGLE_ID` / `AUTH_GOOGLE_SECRET` | Google Sign-In |
| `CRON_SECRET` | Bearer token for `/api/cron/reminders` |
| `GEMINI_API_KEY` | Optional. Cleans up spoken tasks with Gemini; without it, built-in rules are used |

## Deploy (Neon + Vercel + GitHub)

### Cost (free path)

- **Neon Free**: $0 — ~1 GB storage, compute scales to zero when idle.
- **Vercel Hobby**: $0 — personal/non-commercial; over-limit usage pauses (no card charge on Hobby).
- **Hobby cron limit**: at most **once per day**. This repo uses `0 4 * * *` (≈ 9:30 IST). The app still fires reminders while the app is open. For every-minute cron, upgrade to **Vercel Pro (~$20/mo)**.

### 1. Neon

1. Create a project at [https://console.neon.tech](https://console.neon.tech)
2. Copy the connection string (use the **pooled** URL if Neon shows one for serverless)
3. Keep it for Vercel `DATABASE_URL` and local `.env`

### 2. GitHub

```bash
gh auth login -h github.com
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
| `AUTH_SECRET` | `openssl rand -base64 32` |
| `AUTH_URL` | `https://<your-project>.vercel.app` |
| `AUTH_DEV_LOGIN` | `false` (after Google works) |
| `AUTH_GOOGLE_ID` | Google OAuth client id |
| `AUTH_GOOGLE_SECRET` | Google OAuth client secret |
| `CRON_SECRET` | random string |

4. Deploy — the build generates the Prisma client and runs `next build`. Apply schema changes separately with `npx prisma migrate deploy`
5. Google Cloud → OAuth client → Authorized redirect URI:  
   `https://<your-project>.vercel.app/api/auth/callback/google`  
   For Google Calendar, also add `https://<your-project>.vercel.app/api/calendar/callback`, enable the Google Calendar API and add the `https://www.googleapis.com/auth/calendar.app.created` scope  
   Origin: `https://<your-project>.vercel.app`

For Google's branding check, use `/about` as the home page, `/privacy` as the privacy policy and `docs/logo/priora-name-google-120.png` as the logo. `public/google*.html` proves to Google who owns the address, so keep it.

Every push to `main` triggers a Vercel production deploy. PRs get preview URLs. GitHub Actions (`.github/workflows/ci.yml`) runs tests/typecheck on PR and `main`.

### 4. Cron auth

Vercel Cron sends requests to `/api/cron/reminders`. In production it refuses every request until `CRON_SECRET` is set. Vercel then sends it as `Authorization: Bearer <CRON_SECRET>`.

### 5. Is the calendar working?

The `CalendarFailure` table holds each reason the calendar failed, with who, how often and when last. `CalendarConnection.syncedAt` is the last time a person's calendar matched their board. In the Vercel logs, search for `[calendar]`.

## Scripts

| Command | What it does |
|---------|----------------|
| `npm run dev` | Dev server on port **3456** |
| `npm test` | Unit tests |
| `npm run build` | Production build |
| `npx prisma migrate deploy` | Apply migrations to the database |

### When voice does not work

The microphone closes by itself after 10 seconds if nothing is said, 3 seconds after someone stops talking, or 60 seconds at most. At the 60-second limit nothing is added; on the board and in the assistant, the text stays in the box.

An iPhone may refuse voice when Priora is opened from its Home Screen icon. Priora then suggests the microphone on the iPhone keyboard.

Each microphone failure is saved in the `SpeechFailure` table with its reason, the screen, the browser and whether Priora was opened from a Home Screen icon. What was said is never saved. Entries are removed after 90 days, the next time that person's microphone fails.
