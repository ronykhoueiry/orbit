// The PA's Claude side: answers using only the On It data the app sends with each question, and may
// ask the app to change tasks (complete, move, add). The app makes the changes and offers Undo.
// Only called when the phone cannot answer on its own, so most questions never reach here.
import { zodOutputFormat } from 'npm:@anthropic-ai/sdk@^1.20/helpers/zod';
import { z } from 'npm:zod@^4';
import { claude, cors, json, MODEL, userFrom } from '../_shared/common.ts';

const Reply = z.object({
  answer: z.string().describe('What you say back, in the first person'),
  actions: z.array(z.object({
    op: z.enum(['complete', 'move', 'add']),
    task_id: z.string().nullable().describe('id of an existing task, for complete and move'),
    title: z.string().nullable().describe('for add'),
    due_date: z.string().nullable().describe('YYYY-MM-DD, for move and add'),
    due_time: z.string().nullable().describe('HH:MM 24h, optional'),
  })).describe('Changes to make. Empty unless he asked you to do something.'),
});

const SYSTEM = `You are his personal assistant (PA) inside On It, his personal organizer app.
Speak in the first person, warm and brief, like a capable assistant: "I've moved it to Friday", "You have two meetings today".
One to three short sentences, or a short list. Plain text, no markdown headings.
You only know what is in the <onit_data> the app sends: tasks (with ids), meetings, documents (titles and expiry dates, not file contents), notes, places and lists.
Answer from that data only. If something is not there, say so plainly and offer to add it. Never invent dates or documents.
You can act on tasks: complete one, move one to a new date, or add one. Only act when he asks you to; say what you did in the answer. The app shows an Undo button.
Resolve relative dates ("Friday", "next week") against today's date given in the data. Dates are day/month in his region.`;

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  const user = await userFrom(req);
  if (!user) return json({ error: 'sign in' }, 401);
  const { question, history = [], data } = await req.json();
  if (!question || typeof question !== 'string' || question.length > 2000) return json({ error: 'question' }, 400);

  const turns = (history as { role: 'user' | 'assistant'; text: string }[])
    .filter((t) => t.text).slice(-8).map((t) => ({ role: t.role, content: t.text }));
  while (turns.length && turns[0].role !== 'user') turns.shift(); // history must start with the user

  const res = await claude.messages.parse({
    model: MODEL,
    max_tokens: 2048,
    output_config: { effort: 'low', format: zodOutputFormat(Reply) },
    system: SYSTEM,
    messages: [
      ...turns,
      { role: 'user', content: `<onit_data>\n${JSON.stringify(data)}\n</onit_data>\n\n${question}` },
    ],
  });
  if (res.stop_reason === 'refusal' || !res.parsed_output) return json({ answer: "I can't help with that one.", actions: [] });
  return json(res.parsed_output);
});
