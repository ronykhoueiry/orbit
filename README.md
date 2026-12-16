# On It

Your personal assistant: on it, so you don't have to be. A calm personal organizer for an Android phone: tasks and reminders,
meetings with one-tap Join, a fingerprint-locked documents vault with expiry watch, travel mode
for the UAE and Lebanon, and an in-app Claude that only sees what's in the app.

On It is the successor to LifeHub (which stays as it is).

## What's in it

| Area | What it does |
|---|---|
| **Home** | Greeting with a one-line summary ("2 meetings, 3 things due, nothing urgent"), next meeting with Join, due today, heads up |
| **Tasks** | Tasks and reminders in one list: date, time, repeat, shared with, pin. Long-term reminders stay hidden until 2 weeks before due, then stay until done |
| **Ask** (green button) | Tap to type, hold to speak. Questions are answered from On It data only; anything else is sorted by Claude into a task, reminder, note or meeting. Confirms each item for the first 2 weeks, then asks once about filing automatically. Attach a plane ticket PDF and the flight goes to the calendar with a check-in task and a leave-for-airport reminder. "EID" opens the Emirates ID. Continue in Claude Duet hands the conversation over |
| **Docs** | Vault behind fingerprint/face unlock. Tabs UAE, KSA, Lebanon, Personal, chosen from the country in the file name. Files in private storage or linked from OneDrive. Claude reads expiry dates and numbers |
| **Expiry watch** | Reminds at 90, 30 and 7 days before any document expires |
| **Meetings** | Join links (Teams, Zoom, Meet, Webex) found automatically in invite text; add to phone calendar |
| **Travel** | Switches automatically between UAE and Lebanon from the phone's time zone (KSA by hand for now): documents, local currency, home time. No visa checks |
| **Places** | Paste or share a Google Maps link (or type a name): name, pin, area and type found for free. Filter by type; To visit / Been there |
| **Lists, Notes** | Simple and quick |
| **Your PA** | The green button. Answers simple questions and moves or ticks off tasks on the phone for free, with Undo; asks Claude (Haiku) only when needed. Home shows "Your day" and yes/no nudges; notifications carry Yes / Not now buttons (at most 3 a day, none 10 pm-7 am). Morning plan, optional evening wrap-up |

## How it's built

- React + TypeScript + Vite, installed on the phone as a PWA (Add to Home screen).
- Supabase: Postgres with row level security, email sign-in, private `vault` storage bucket, edge functions.
- Edge functions (`supabase/functions`): `capture`, `ask`, `read-file` (Claude), `morning-summary` (push, run by pg_cron every 15 min).
- Without Supabase settings the app runs in **demo mode** on sample data stored only in the browser.

## Develop

```bash
npm install
npm run dev        # demo mode unless .env.local has the Supabase values (see .env.example)
npm test
npm run build
```

Setup of the live backend: [docs/SETUP.md](docs/SETUP.md). Roadmap: [docs/ROADMAP.md](docs/ROADMAP.md).
