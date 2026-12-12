# Onhand roadmap

## Stage 1 — done in this first build
App shell, design system (light/dark), Home, Tasks, Ask with capture, Docs vault, Expiry watch, Meetings,
Travel, Money, Lists, Notes, Settings; Supabase schema with row level security; edge functions for
Claude capture, Ask, file reading, bank texts and the morning summary; demo mode; unit tests; Pages deploy.

## Stage 2 — once the Supabase project and keys exist
- Connect the live project, deploy functions, turn on push.
- Import LifeHub data (LifeHub export → Onhand) so nothing is retyped.
- Calendar feed: read his Outlook/Google calendar (published ICS link) so meetings and join links arrive without typing.
- OneDrive: pick files straight from his OneDrive folder (Microsoft Graph sign-in) instead of pasting share links.

## Stage 3
- KSA travel mode switching automatically.
- Native Android app (Capacitor wrapper) reading bank SMS directly, replacing MacroDroid.
- Home screen widget for the summary.
