// The PA's Claude side. Claude only ever sees On It's own data (sent with each question), and is
// only called when the PA cannot answer on the phone (pa.ts). Short lookups such as "EID" open the
// matching item straight away, no Claude call.
import { all } from './store';
import { callFunction } from './supabase';
import { todayISO } from './dates';
import type { Doc } from './types';
import { isCommand, completeTask, moveTask, addTask } from './pa';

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
  if (isCommand(text)) return true; // "move X to Friday", "done X"
  if (/^(what'?s|whats|my day|agenda|places to|anything)\b/.test(t)) return true;
  if (/^(what|when|where|which|who|how|show|open|find|do i|did i|have i|is my|are there|list|search)\b/.test(t)) return true;
  return t.split(/\s+/).length <= 2 && lookup(t).length > 0; // "EID", "passport"
}

/** Only On It data, trimmed — never anything from outside the app. */
export function snapshot() {
  return {
    today: todayISO(),
    tasks: all('tasks').filter((t) => !t.done_at).map(({ id, title, kind, due_date, due_time, repeat, shared_with }) => ({ id, title, kind, due_date, due_time, repeat, shared_with })),
    meetings: all('meetings').map(({ title, starts_at, kind, location }) => ({ title, starts_at, kind, location })),
    documents: all('documents').map(({ title, tab, category, expires_on }) => ({ title, tab, category, expires_on })),
    notes: all('notes').map(({ title, body }) => ({ title, body: body.slice(0, 500) })),
    places: all('places').map(({ name, type, area, visited, note }) => ({ name, type, area, visited, note })),
    lists: all('lists').map((l) => ({ name: l.name, items: all('list_items').filter((i) => i.list_id === l.id && !i.done).map((i) => i.text) })),
  };
}

export interface Turn { role: 'user' | 'assistant'; text: string; hits?: Hit[]; links?: { title: string; detail?: string; link: string }[]; undo?: string; undone?: boolean }

interface Action { op: 'complete' | 'move' | 'add'; task_id: string | null; title: string | null; due_date: string | null; due_time: string | null }

/** Asks Claude; any changes it asks for are made here and can be undone together. */
export async function askClaude(history: Turn[], question: string): Promise<{ text: string; undo?: () => Promise<void> }> {
  try {
    const r = await callFunction<{ answer: string; actions?: Action[] }>('ask', {
      question,
      today: todayISO(),
      history: history.slice(-8).map(({ role, text }) => ({ role, text })),
      data: snapshot(),
    });
    const undos: (() => Promise<void>)[] = [];
    for (const a of r.actions ?? []) {
      const task = a.task_id ? all('tasks').find((t) => t.id === a.task_id) : undefined;
      if (a.op === 'complete' && task) undos.push(await completeTask(task));
      else if (a.op === 'move' && task && a.due_date) undos.push(await moveTask(task, a.due_date, a.due_time ?? undefined));
      else if (a.op === 'add' && a.title) undos.push(await addTask(a.title, a.due_date, a.due_time ? 'reminder' : 'task', a.due_time));
    }
    return { text: r.answer, undo: undos.length ? async () => { for (const u of undos.reverse()) await u(); } : undefined };
  } catch {
    const hits = lookup(question);
    if (hits.length) return { text: `Here's what I found: ${hits.map((h) => h.title).join(', ')}.` };
    return { text: 'I can answer that once On It is connected to its server. For now try "what\'s my day", "what\'s overdue" or "EID".' };
  }
}

/** Hands the conversation to Claude (Duet) with the context pasted in. */
export function continueInClaude(history: Turn[]): string {
  const text = history.map((t) => `${t.role === 'user' ? 'Me' : 'On It'}: ${t.text}`).join('\n');
  const prompt = `Continuing from my On It app:\n\n${text}`;
  return 'https://claude.ai/new?q=' + encodeURIComponent(prompt.slice(0, 6000));
}
