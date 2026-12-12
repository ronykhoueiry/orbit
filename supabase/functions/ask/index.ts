// Ask: answers questions using only the Onhand data the app sends with each question.
import { claude, cors, json, MODEL, textOf, userFrom } from '../_shared/common.ts';

const SYSTEM = `You are Ask, the assistant inside Onhand, a personal organizer app.
You only know what is in the <onhand_data> the app sends: tasks, meetings, expenses, documents (titles and expiry dates, not file contents), notes and lists.
Answer from that data only. If the answer is not in it, say so plainly and suggest adding it.
Be brief and warm: one to three short sentences, or a short list. Plain text, no markdown headings.
Money: amounts are in their own currency with amount_aed for the AED value; give totals in AED unless asked otherwise.
Never invent dates, numbers or documents.`;

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  const user = await userFrom(req);
  if (!user) return json({ error: 'sign in' }, 401);
  const { question, history = [], data } = await req.json();
  if (!question || typeof question !== 'string') return json({ error: 'question' }, 400);

  const turns = (history as { role: 'user' | 'assistant'; text: string }[])
    .filter((t) => t.text).slice(-8).map((t) => ({ role: t.role, content: t.text }));
  // History must start with the user; drop a leading assistant turn.
  while (turns.length && turns[0].role !== 'user') turns.shift();

  const res = await claude.messages.create({
    model: MODEL,
    max_tokens: 4096,
    output_config: { effort: 'low' },
    system: [{ type: 'text', text: SYSTEM }],
    messages: [
      ...turns,
      { role: 'user', content: `<onhand_data>\n${JSON.stringify(data)}\n</onhand_data>\n\n${question}` },
    ],
  });
  const answer = textOf(res) || "I can't help with that one.";
  return json({ answer });
});
