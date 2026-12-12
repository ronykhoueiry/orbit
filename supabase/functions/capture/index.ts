// Sorts one captured line (typed or spoken) into tasks, reminders, expenses, notes or meetings.
import { zodOutputFormat } from 'npm:@anthropic-ai/sdk@^1.20/helpers/zod';
import { claude, cors, json, MODEL, userFrom } from '../_shared/common.ts';
import { Sorted, toCaptured } from '../_shared/sorting.ts';

const SYSTEM = `You sort things a person says into their personal organizer app, Onhand.
He lives in the UAE and also spends time in Lebanon (and later KSA). Dates are day/month.
Split a line into several items only when it clearly holds several things.
- task: something to do. reminder: something to be reminded of at a date/time, or anything said with "remind me".
- expense: money already spent; title is the merchant if known. Default currency from the current country (UAE: AED, Lebanon: USD, KSA: SAR).
- note: an idea or information to keep, not an action.
- meeting: an appointment with a time; copy any Teams/Zoom/Meet link into join_url.
Resolve relative dates ("tomorrow", "next Friday", "in 2 weeks") against today's date. Use null for anything not said.
Write titles as short imperative phrases in the person's own words, without "remind me to".`;

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  const user = await userFrom(req);
  if (!user) return json({ error: 'sign in' }, 401);
  const { text, today, country, tz } = await req.json();
  if (!text || typeof text !== 'string' || text.length > 2000) return json({ error: 'text' }, 400);

  const res = await claude.messages.parse({
    model: MODEL,
    max_tokens: 2048,
    output_config: { effort: 'low', format: zodOutputFormat(Sorted) },
    system: SYSTEM,
    messages: [{ role: 'user', content: `Today: ${today} (time zone ${tz}). Current country: ${country}.\n\n${text}` }],
  });
  if (res.stop_reason === 'refusal' || !res.parsed_output) return json({ items: [] });
  return json({ items: res.parsed_output.items.map(toCaptured) });
});
