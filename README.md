# Sweety — Blood Glucose Tracker

A full-stack glucose tracker with a React client, Express API, and PostgreSQL database. Users can manage four readings per day, view daily and monthly reports, and use a chat companion to draft readings and reminders. It does not provide medical advice.

## Features

- Email/password signup and login; bcrypt password hashes and user-scoped readings.
- Add, edit, delete, and list readings with validation for date, slot, and value.
- Daily, month-to-date, and previous-month reports; CSV export and monthly chart.
- Separate readings, health overview, settings, and chat pages.
- Optional AI responses require an OpenAI API key; the app also has local preview mode.

## Requirements

Windows, Node.js 20+, npm, PostgreSQL 14+, and internet access for package installation.

## Database setup

In pgAdmin, connect to PostgreSQL and run this once from the `postgres` database:

```sql
CREATE DATABASE sweety;
```

If the database already exists, keep using it. The API creates its tables at startup.

## Run locally

Clone the repository and create the local environment file:

```powershell
git clone https://github.com/punyamv11-dev/sweety-blood-glucose-tracker.git
Set-Location sweety-blood-glucose-tracker
Copy-Item .env.example .env
notepad .env
```

In `.env`, set the PostgreSQL password and a private `JWT_SECRET`. Keep `.env` private and out of GitHub. In PowerShell, install and start the app:

```powershell
npm.cmd install
npm.cmd run dev
```

Open http://localhost:5173. API: http://localhost:4000. Create your own account in the app. For AI responses, set `OPENAI_API_KEY` in `.env`; API use may incur charges.

## Demo data

Stop the app with Ctrl+C, then run `npm.cmd run seed`. Demo login: `demo@sweety.app` / `SweetyDemo26!`.

## Tests and build

Run `npm.cmd test` and `npm.cmd run build` from the project root.

## AI assistance disclosure

This project was developed with substantial help from ChatGPT/Codex. See [AI_ASSISTANCE.md](AI_ASSISTANCE.md) for details.

## Notes

Reading slots represent time of day; no separate clock time is collected. Month-to-date ends on the selected date; monthly means the full previous calendar month. Tests have not been independently run for this review.
