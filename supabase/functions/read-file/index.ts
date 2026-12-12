// Reads an uploaded PDF or photo: plane tickets → flights; IDs, passports, residency → expiry date and number.
import { zodOutputFormat } from 'npm:@anthropic-ai/sdk@^1.20/helpers/zod';
import { z } from 'npm:zod@^4';
import { claude, cors, json, MODEL, userFrom } from '../_shared/common.ts';

const Reading = z.object({
  kind: z.enum(['ticket', 'document']),
  title: z.string().describe('Short name, e.g. "Emirates ID", "Lebanese passport", "UAE driving licence"'),
  category: z.enum(['emirates_id', 'passport', 'residency', 'driving_licence', 'degree', 'photo', 'insurance', 'contract', 'ticket', 'other']),
  doc_number: z.string().nullable(),
  expires_on: z.string().nullable().describe('YYYY-MM-DD'),
  aliases: z.array(z.string()).describe('Short lowercase names he might say to find it, e.g. ["eid", "emirates id"]'),
  flights: z.array(z.object({
    flight: z.string().describe('e.g. "EK 957"'),
    from: z.string().describe('IATA code'),
    to: z.string().describe('IATA code'),
    departs_at: z.string().describe('ISO 8601 with the departure airport\'s UTC offset'),
    arrives_at: z.string().nullable(),
    booking_ref: z.string().nullable(),
  })),
});

const IMAGE = ['image/jpeg', 'image/png', 'image/gif', 'image/webp'];

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  const user = await userFrom(req);
  if (!user) return json({ error: 'sign in' }, 401);
  const { name, media_type, data } = await req.json();
  if (!data || typeof data !== 'string') return json({ error: 'file' }, 400);

  const file = IMAGE.includes(media_type)
    ? { type: 'image' as const, source: { type: 'base64' as const, media_type, data } }
    : { type: 'document' as const, source: { type: 'base64' as const, media_type: 'application/pdf' as const, data } };

  const res = await claude.messages.parse({
    model: MODEL,
    max_tokens: 4096,
    output_config: { effort: 'low', format: zodOutputFormat(Reading) },
    messages: [{
      role: 'user',
      content: [file, { type: 'text', text: `File name: ${name}\nIs this a plane ticket or itinerary (kind "ticket", list every flight segment) or a personal document (kind "document")? Read the expiry date and document number if present. Use null when not shown; never guess.` }],
    }],
  });
  if (res.stop_reason === 'refusal' || !res.parsed_output) return json({ error: 'unreadable' }, 422);
  return json(res.parsed_output);
});
