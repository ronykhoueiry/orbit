// Bank texts forwarded by MacroDroid on Android → expenses.
// Auth: header x-onhand-token (the per-person token shown in Settings), not a sign-in.
// Deploy with verify_jwt = false (MacroDroid has no Supabase session).
import { zodOutputFormat } from 'npm:@anthropic-ai/sdk@^1.20/helpers/zod';
import { z } from 'npm:zod@^4';
import { admin, claude, cors, json, MODEL } from '../_shared/common.ts';

const Spend = z.object({
  is_spending: z.boolean().describe('true only for a completed card purchase or payment out of his account; false for OTPs, credits, refunds, balance alerts, promotions, declined transactions'),
  amount: z.number().nullable(),
  currency: z.string().nullable().describe('ISO 4217'),
  merchant: z.string().nullable(),
  category: z.string().nullable().describe('One word: Groceries, Dining, Transport, Fuel, Shopping, Bills, Health, Travel, Other'),
  country: z.enum(['UAE', 'KSA', 'LB']).nullable().describe('Where it was spent, if the text says; else null'),
});

// Fallback rates if the live source is down (AED per 1 unit).
const PEGGED: Record<string, number> = { AED: 1, USD: 3.6725, SAR: 0.9793 };

async function aedPerUnit(currency: string): Promise<number> {
  if (PEGGED[currency] && currency !== 'USD') return PEGGED[currency];
  try {
    const r = await fetch('https://open.er-api.com/v6/latest/AED');
    const j = await r.json();
    const rate = j?.rates?.[currency];
    if (rate) return 1 / rate;
  } catch { /* fall through */ }
  return PEGGED[currency] ?? 1;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json({ error: 'POST only' }, 405);
  const token = req.headers.get('x-onhand-token') ?? new URL(req.url).searchParams.get('token');
  if (!token || token.length < 32) return json({ error: 'token' }, 401);

  const db = admin();
  const { data: owner } = await db.from('settings').select('user_id, home_country, travel_override').eq('ingest_token', token).maybeSingle();
  if (!owner) return json({ error: 'token' }, 401);

  const body = await req.json().catch(() => ({}));
  const text = String(body.text ?? '').slice(0, 1000);
  if (!text) return json({ error: 'text' }, 400);

  const res = await claude.messages.parse({
    model: MODEL,
    max_tokens: 1024,
    output_config: { effort: 'low', format: zodOutputFormat(Spend) },
    system: 'You read bank SMS messages from UAE, Saudi and Lebanese banks and extract card spending. Never guess an amount.',
    messages: [{ role: 'user', content: `Sender: ${body.from ?? 'unknown'}\n\n${text}` }],
  });
  const s = res.parsed_output;
  if (res.stop_reason === 'refusal' || !s || !s.is_spending || !s.amount) return json({ added: false });

  const currency = (s.currency ?? 'AED').toUpperCase();
  const country = s.country ?? owner.travel_override ?? owner.home_country ?? 'UAE';
  const amount_aed = Math.round(s.amount * (await aedPerUnit(currency)) * 100) / 100;

  // Ignore the same text arriving twice (MacroDroid retries).
  const { data: dup } = await db.from('expenses').select('id').eq('user_id', owner.user_id).eq('raw', text).gte('created_at', new Date(Date.now() - 86400000).toISOString()).limit(1);
  if (dup?.length) return json({ added: false, duplicate: true });

  const { error } = await db.from('expenses').insert({
    user_id: owner.user_id, amount: s.amount, currency, amount_aed, country,
    merchant: s.merchant, category: s.category, source: 'sms', raw: text, spent_at: new Date().toISOString(),
  });
  if (error) return json({ error: error.message }, 500);
  return json({ added: true, amount: s.amount, currency, merchant: s.merchant });
});
