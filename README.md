# Sweety — Blood Glucose Tracker

Sweety is a full-stack web app for a person with diabetes to record up to four glucose readings per day and review daily and monthly summaries.

## What the app includes

- Sign up with name, email, and password; log in with email and password.
- Passwords are hashed with bcrypt. API routes require a signed JWT, and reading queries are scoped to the signed-in user.
- Add, view, edit, and delete readings. A reading has a calendar date, one of four slots, and a whole-number value in mg/dl.
- Validation for missing values, the 40–600 mg/dl range, duplicate slots, the four-reading daily limit, and future dates.
- Daily summary and reading list, month-to-date summary, and full previous-calendar-month summary. Averages are rounded to one decimal; empty ranges are supported.
- Responsive React interface with monthly average chart.
- Separate reading log, reports workspace with CSV export, settings page with color themes and local daily reminders.
- A chat companion that prepares reading/reminder drafts, shows a factual list of recent readings, and explains app navigation. Reading values stay in the browser until the user confirms saving; the companion does not give medical advice.

## Requirements

- Windows 10 or 11 (the steps below use PowerShell and pgAdmin)
- Node.js 20 or later, with npm
- PostgreSQL 14 or later
- Internet access for npm install and the Google Fonts loaded by the page

## Set up PostgreSQL

1. Open pgAdmin and connect to your local PostgreSQL server.
2. Open **Tools → Query Tool**. In the object tree, expand **Servers → PostgreSQL 15 → Databases**, then select the built-in postgres database and open its Query Tool.
3. Run this SQL statement and click the **▶ Execute** button:

   
   CREATE DATABASE sweety;
   

   If PostgreSQL reports that sweety already exists, keep using that database. The server creates the Sweety tables on startup.

For a local assignment demo, the app connects using the built-in PostgreSQL postgres account. Put the password you chose during PostgreSQL installation in the project .env file. The app does not create a separate PostgreSQL login role.

## Set up and run the website

Open PowerShell and run these commands one at a time:

```powershell
git clone https://github.com/punyamv11-dev/sweety-blood-glucose-tracker.git
Set-Location sweety-blood-glucose-tracker
Copy-Item .env.example .env
notepad .env
```


In Notepad, replace the YOUR_POSTGRES_PASSWORD placeholder with the password for the postgres database account. Replace JWT_SECRET with a long private random string. Save with **Ctrl+S** and close Notepad. .env must stay in this top-level project folder beside package.json; do not commit it or share its secret values.

Then, in PowerShell in the same folder, install the packages and run the frontend and API:

```powershell
npm.cmd install
npm.cmd run dev
```
```


Open http://localhost:5173. The API runs at http://localhost:4000; when it connects, it creates the users and readings tables automatically. Create an account from the app’s sign-up page.

If PowerShell says npm is not recognized, install Node.js from [nodejs.org](https://nodejs.org/en/download/) and reopen PowerShell. Check with node --version and npm --version.

## AI companion

The chat page works in a local preview mode without an AI credential. To enable generated responses, add an OpenAI API key to OPENAI_API_KEY in the server .env. Keep that key on the server; never add it to client code or commit it. The selected model is controlled by OPENAI_MODEL. General app-help messages in AI mode go to OpenAI; saved readings and reminder requests do not. Reading requests create a review card and are saved only after the user confirms, for example, “Log 110 after breakfast.” Reminder requests also create a confirmation card, for example, “Remind me after lunch at 1 pm.” Reminders are stored in this browser and only fire while Sweety is open; browser notifications are optional. The companion can show a factual list of recent readings but cannot interpret readings or advise on health decisions. API usage may incur charges. See the [OpenAI Responses API quickstart](https://platform.openai.com/docs/quickstart) for API setup.

## Demo data

To add a demo user and sample readings, stop the running app with **Ctrl+C**, then run:

```powershell
npm.cmd run seed
npm.cmd run dev


Demo login: demo@sweety.app / SweetyDemo26!. The seed command refreshes that demo user’s readings. Do not use the demo password for a real or shared deployment.

## Tests and build

Run the API validation tests with:

```powershell
npm.cmd test
```


Build the frontend for production with:

```powershell
npm.cmd run build
```


## API routes

- POST /api/auth/register, POST /api/auth/login
- GET /api/readings?from=YYYY-MM-DD&to=YYYY-MM-DD
- POST /api/readings, PUT /api/readings/:id, DELETE /api/readings/:id
- GET /api/reports?date=YYYY-MM-DD

Reading and report routes use Authorization: Bearer <token>. PostgreSQL enforces one slot per date per user and the value range in the schema.

## AI assistance disclosure

See [AI_ASSISTANCE.md](AI_ASSISTANCE.md) for an honest summary of how AI tools contributed to the project.

## Notes and assumptions

- The assignment defines the time dimension as four named slots, so a separate time-of-day value is not collected.
- The month-to-date range ends on the selected date. Monthly means the full calendar month before the selected date’s month.
- The development setup uses the local postgres database account to keep first-time setup simple. For a public deployment, use a separate least-privilege database account, secure HTTP-only cookies, rate limits, migrations, and HTTPS.
- Automated tests cover reading input validation, duplicate-slot messages, and chatbot command parsing. More time could add API integration tests and React form tests.
- Before submission, capture screenshots or a 2–3 minute screen recording while the app is running, push this project to a public GitHub repository with several commits, then email the repository link and screenshots/recording to the Kenpath hiring thread.
