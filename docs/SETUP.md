# Setting up Onhand

## Done by Claude (no action needed)
- Supabase project **onhand** (free plan, Frankfurt, ref `xkiyfosvygxquqhgpjaq`).
- Tables with owner-only row level security, private `vault` file bucket (`0001_init.sql`).
- Push keys made and kept on the server; cron secret made in Vault; morning job every 15 minutes (`0002_server_secrets_and_schedule.sql`).
- Six edge functions deployed: capture, ask, read-file, bank-sms, push-key, morning-summary.
- The app's public Supabase address and key are in `.env.production` (both are public by design), so the build needs no repo variables.

## Steps only Rony can do
1. **GitHub repo** (free): github.com/new → name `onhand`, Public, no README → Create. Then tell Claude, which pushes the code.
2. **Turn on Pages** (free): repo → Settings → Pages → Source: **GitHub Actions**. The app appears at https://ronykhoueiry.github.io/onhand/.
3. **Sign-in address** (free): Supabase dashboard → Authentication → URL Configuration → Site URL `https://ronykhoueiry.github.io/onhand/`, and add the same under Redirect URLs.
4. **Claude API key** (costs money, pay as you go): console.anthropic.com → API Keys → Create. In Supabase → Edge Functions → Secrets add `ANTHROPIC_API_KEY`. Never paste it in chat. Until then the app works with its built-in sorter; Claude answers, ticket reading and bank-text parsing wait. Optional secret `CLAUDE_MODEL` (default `claude-opus-5-5`).
5. **On the phone**: open the app in Chrome → menu → Add to Home screen → sign in with the email link → Settings → Notifications → Turn on → Docs → Set up unlock.
6. **MacroDroid** (bank texts): Settings → Bank texts shows the address and token. Macro: trigger *SMS received* (your banks) → action *HTTP Request*: POST, content type `application/json`, body `{"text": "[sms_message]", "from": "[sms_number]"}`, header `x-onhand-token: <your token>`.
