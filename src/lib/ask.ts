// Ask: in-app Claude that only ever sees Onhand's own data (sent with each question).
// Short lookups such as "EID" or "passport" open the matching item straight away, no Claude call.
import { all } from './store';
import { callFunction } from './supabase';
import { todayISO } from './dates';
import type { Doc } from './types';

export interface Hit { kind: 'document' | 'task' | 'note' | 'meeting'; id: string; title: string; detail?: string; link: string }

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();

export function lookup(query: string): Hit[] {
  const q = norm(query.replace(/^(open|show( me)?|find|where is|where's|my)\s+/i, '').replace(/^my\s+/i, ''));
  if (!q) return [];
  const hits: Hit[] = [];
  for (const d of all('documents') as Doc[]) {
    const words = [d.title, d.category ?? '', ...(d.aliases ?? [])].map(norm);
    const exact = words.some((w) => w === q);
    const partial = words.some((w) => w.includes(q) || (q.length > 3 && q.includes(w) && w.length > 2));
    if (exact || partial) hits.push({ kind: 'document', id: d.id, title: d.title, detail: d.expires_on ? `Expires ${d.expires_on}` : d.tab, link: '#docs/' + d.id });
  }
  for (const t of all('tasks')) if (!t.done_at && norm(t.title).includes(q)) hits.push({ kind: 'task', id: t.id, title: t.title, detail: t.due_date ?? undefined, link: '#tasks' });
  for (const n of all('notes')) if (norm(n.title + ' ' + n.body).includes(q)) hits.push({ kind: 'note', id: n.id, title: n.title, link: '#notes' });
  for (const m of all('meetings')) if (norm(m.title).includes(q)) hits.push({ kind: 'meeting', id: m.id, title: m.title, detail: new Date(m.starts_at).toLocaleString(), link: '#meetings' });
  return hits.slice(0, 8);
}

/** Questions go to Ask; everything else is captured. */
export function isQuestion(text: string): boolean {
  const t = text.trim().toLowerCase();
  if (t.endsWith('?')) return true;
  if (/^(what|when|where|which|who|how|show|open|find|do i|did i|have i|is my|are there|list|search)\b/.test(t)) return true;
  return t.split(/\s+/).length <= 2 && lookup(t).length > 0; // "EID", "passport"
}

/** Only Onhand data, trimmed — never anything from outside the app. */
export function snapshot() {
  return {
    today: todayISO(),
    tasks: all('tasks').filter((t) => !t.done_at).map(({ title, kind, due_date, due_time, repeat, shared_with }) => ({ title, kind, due_date, due_time, repeat, shared_with })),
    meetings: all('meetings').map(({ title, starts_at, kind, location }) => ({ title, starts_at, kind, location })),
    expenses: all('expenses').slice(-200).map(({ amount, currency, amount_aed, country, merchant, category, spent_at }) => ({ amount, currency, amount_aed, country, merchant, category, spent_at: spent_at.slice(0, 10) })),
    documents: all('documents').map(({ title, tab, category, expires_on }) => ({ title, tab, category, expires_on })),
    notes: all('notes').map(({ title, body }) => ({ title, body: body.slice(0, 500) })),
    lists: all('lists').map((l) => ({ name: l.name, items: all('list_items').filter((i) => i.list_id === l.id && !i.done).map((i) => i.text) })),
  };
}

export interface Turn { role: 'user' | 'assistant'; text: string; hits?: Hit[] }

export async function askClaude(history: Turn[], question: string): Promise<string> {
  try {
    const r = await callFunction<{ answer: string }>('ask', {
      question,
      history: history.slice(-8).map(({ role, text }) => ({ role, text })),
      data: snapshot(),
    });
    return r.answer;
  } catch {
    const hits = lookup(question);
    if (hits.length) return `Here is what I found in Onhand: ${hits.map((h) => h.title).join(', ')}.`;
    return 'Claude answers will work once Onhand is connected to its server. For now I can open things by name — try "EID" or "passport".';
  }
}

/** Hands the conversation to Claude (Duet) with the context pasted in. */
export function continueInClaude(history: Turn[]): string {
  const text = history.map((t) => `${t.role === 'user' ? 'Me' : 'Onhand'}: ${t.text}`).join('\n');
  const prompt = `Continuing from my Onhand app:\n\n${text}`;
  return 'https://claude.ai/new?q=' + encodeURIComponent(prompt.slice(0, 6000));
}
