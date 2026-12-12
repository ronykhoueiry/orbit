# Setting up Onhand's backend

Most of this Claude does through the Supabase connector. The steps marked **Rony** need you.

## 1. Create the Supabase project — Rony (free)
supabase.com → New project → name **onhand**, region **Frankfurt (eu-central-1)** (closest to the UAE on the free plan).
Your organization is on the free plan and has one project, so a second one is free.
Or tell Claude "create the Supabase project" and it will do it through the connector.

## 2. Schema, storage, functions — Claude
- Apply `supabase/migrations/0001_init.sql` (tables, row level security, private `vault` bucket).
- Deploy the five edge functions; `bank-sms` and `morning-summary` with JWT verification off (they check their own secrets).
- Generate VAPID keys for push and set function secrets: `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`, `CRON_SECRET`.
- Store `onhand_project_url` and `onhand_cron_secret` in Vault, then apply `0002_schedule.sql`.
- Auth → URL configuration: site URL `https://ronykhoueiry.github.io/onhand/`.

## 3. Claude API key — Rony (costs money, pay as you go)
console.anthropic.com → API keys → create a key, then in Supabase: Edge Functions → Secrets → add
`ANTHROPIC_API_KEY`. Never paste it in chat. Until it is set, Onhand still works: capture uses a
built-in sorter and Ask opens things by name, but Claude answers, ticket reading and bank-text parsing wait.
Optional: secret `CLAUDE_MODEL` changes the model (default `claude-opus-5-5`).

## 4. Publish the app — Rony (free)
GitHub repo **onhand** → Settings → Pages → Source: **GitHub Actions**.
Settings → Secrets and variables → Actions → **Variables**: `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`,
`VITE_VAPID_PUBLIC_KEY` (Claude gives you the three values; all are public).
The app is then at https://ronykhoueiry.github.io/onhand/ — open it in Chrome on the phone → menu → **Add to Home screen**.

## 5. On the phone — Rony
1. Sign in with your email link.
2. Settings → Notifications → **Turn on**.
3. Docs → **Set up unlock** (fingerprint or face).
4. MacroDroid (bank texts): Settings → Bank texts shows the address and token. Macro: trigger *SMS received* (from your banks) →
   action *HTTP Request*: POST, content type `application/json`, body `{"text": "[sms_message]", "from": "[sms_number]"}`,
   header `x-onhand-token: <your token>`.
