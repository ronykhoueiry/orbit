// The PA: answers simple questions and carries out simple requests on the phone, for free.
// Only what it cannot handle goes to Claude (see ask.ts). Every change it makes can be undone.
import { all, insert, update } from './store';
import { addDays, bucketOf, daysUntil, fmtDay, fmtTime, todayISO } from './dates';
import { dueToday, meetingsToday, nextMeeting } from './summary';
import { parseDate } from './capture';
import type { Task } from './types';

export interface PAReply { text: string; links?: { title: string; detail?: string; link: string }[]; undo?: () => Promise<void> }

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`;
const listOf = (xs: string[]) => xs.length <= 1 ? xs.join('') : xs.slice(0, -1).join(', ') + ' and ' + xs[xs.length - 1];

/** Finds the open task he means by a few words of its title. */
export function findTask(words: string): Task | null {
  const q = norm(words.replace(/^(the|my|a)\s+/i, ''));
  if (!q) return null;
  const open = all('tasks').filter((t) => !t.done_at);
  return open.find((t) => norm(t.title) === q)
    ?? open.find((t) => norm(t.title).includes(q))
    ?? open.find((t) => q.split(' ').filter((w) => w.length > 2).every((w) => norm(t.title).includes(w)))
    ?? null;
}

const DONE_RE = /^(?:mark\s+(.+?)\s+(?:as\s+)?(?:done|complete)|(?:done|finished|completed|complete|tick off|check off)[:\s]+(.+)|i(?:'ve| have)?\s+(?:done|finished|did)\s+(.+))$/i;
const MOVE_RE = /^(?:move|push|postpone|reschedule|shift|snooze)\s+(.+?)(?:\s+(?:to|until|till|by)\s+(.+?)|\s+(a week|a day|\d+ days?))?$/i;

/** A request to change an existing task ("move X to Friday", "done X"), not something new to add. */
export function isCommand(input: string): boolean {
  const q = input.trim().replace(/[?.!]+$/, '');
  const m = q.match(DONE_RE) ?? q.match(MOVE_RE);
  return !!m && !!findTask(m[1] ?? m[2] ?? m[3]);
}

/** Changes a task and returns a way to put it back. */
async function change(t: Task, patch: Partial<Task>): Promise<() => Promise<void>> {
  const before: Partial<Task> = {};
  for (const k of Object.keys(patch) as (keyof Task)[]) (before as Record<string, unknown>)[k] = t[k] ?? null;
  await update('tasks', t.id, patch);
  return () => update('tasks', t.id, before);
}

export function completeTask(t: Task) { return change(t, { done_at: new Date().toISOString() }); }
export function moveTask(t: Task, due_date: string, due_time?: string | null) { return change(t, due_time === undefined ? { due_date } : { due_date, due_time }); }

function agenda(from: string, to: string, now: Date): string {
  const meetings = all('meetings').filter((m) => { const d = m.starts_at.slice(0, 10); return d >= from && d <= to; }).sort((a, b) => a.starts_at.localeCompare(b.starts_at));
  const tasks = all('tasks').filter((t) => !t.done_at && t.due_date && t.due_date >= from && t.due_date <= to && bucketOf(t, now) !== 'hidden');
  const overdue = from === todayISO(now) ? all('tasks').filter((t) => bucketOf(t, now) === 'overdue') : [];
  if (!meetings.length && !tasks.length && !overdue.length) return 'Nothing planned. A free stretch.';
  const lines: string[] = [];
  for (const m of meetings) lines.push(`${from === to ? '' : fmtDay(m.starts_at.slice(0, 10), now) + ' '}${fmtTime(m.starts_at)} · ${m.title}`);
  for (const t of tasks) lines.push(`${from === to ? '' : fmtDay(t.due_date!, now) + ' · '}${t.title}${t.due_time ? ' at ' + fmtTime(t.due_time) : ''}`);
  if (overdue.length) lines.push(`Still open from before: ${listOf(overdue.map((t) => t.title))}`);
  return lines.join('\n');
}

/** Answers or acts without Claude when the request is simple. Returns null when Claude is needed. */
export async function paLocal(input: string, now = new Date()): Promise<PAReply | null> {
  const q = input.trim().replace(/[?.!]+$/, '');
  const t = q.toLowerCase();
  const today = todayISO(now);
  let m: RegExpMatchArray | null;

  // Mark done: "done renew car insurance", "mark X as done", "I paid the DEWA bill", "finished X"
  if ((m = q.match(DONE_RE))) {
    const task = findTask(m[1] ?? m[2] ?? m[3]);
    if (!task) return { text: `I couldn't find an open task called "${(m[1] ?? m[2] ?? m[3]).trim()}".` };
    return { text: `Done. I've ticked off "${task.title}".`, undo: await completeTask(task) };
  }
  // Move / snooze: "move X to friday", "push X to tomorrow", "snooze X", "postpone X a week"
  if ((m = q.match(MOVE_RE))) {
    const task = findTask(m[1]);
    if (!task) return { text: `I couldn't find an open task called "${m[1]}".` };
    let date: string | null = null;
    if (m[3]) date = addDays(today, /week/i.test(m[3]) ? 7 : /day/i.test(m[3]) && /\d/.test(m[3]) ? Number(m[3].match(/\d+/)![0]) : 1);
    else if (m[2]) date = parseDate(m[2], now).date ?? parseDate('on ' + m[2], now).date;
    else date = addDays(task.due_date && task.due_date > today ? task.due_date : today, 1); // snooze = one day later
    if (!date) return { text: `When should I move "${task.title}" to? Try "move ${m[1]} to Friday".` };
    return { text: `Done. I've moved "${task.title}" to ${/^(Today|Tomorrow)$/.test(fmtDay(date, now)) ? fmtDay(date, now).toLowerCase() : fmtDay(date, now)}.`, undo: await moveTask(task, date) };
  }

  if (/\b(spend|spent|expense|money|budget)\b/.test(t)) return { text: 'I no longer track money in On It.' };

  // Agenda: today / tomorrow / this week
  if (/\b(today|my day|on today)\b/.test(t) && /\b(what|have|plan|agenda|schedule|my day|due)\b/.test(t)) {
    const n = meetingsToday(all('meetings'), now).length, d = dueToday(all('tasks'), now).length;
    return { text: `Today you have ${plural(n, 'meeting')} and ${plural(d, 'thing')} due.\n` + agenda(today, today, now) };
  }
  if (/\btomorrow\b/.test(t) && /\b(what|have|plan|agenda|schedule|due)\b/.test(t)) return { text: 'Tomorrow:\n' + agenda(addDays(today, 1), addDays(today, 1), now) };
  if (/\b(this|the) week\b|\bweek ahead\b|\bnext (7|seven) days\b/.test(t)) return { text: 'Your next 7 days:\n' + agenda(today, addDays(today, 6), now) };

  // Due / overdue
  if (/\boverdue\b|\blate\b/.test(t)) {
    const late = all('tasks').filter((x) => bucketOf(x, now) === 'overdue');
    return { text: late.length ? `${plural(late.length, 'thing')} overdue: ${listOf(late.map((x) => x.title))}. Say "move <task> to tomorrow" and I'll reschedule.` : 'Nothing is overdue.' };
  }
  if (/^(what'?s|what is|anything) due\b|\bdue today\b/.test(t)) {
    const d = dueToday(all('tasks'), now);
    return { text: d.length ? `Due today: ${listOf(d.map((x) => x.title))}.` : 'Nothing is due today.' };
  }

  // Next meeting
  if (/\bnext (meeting|call)\b/.test(t)) {
    const nm = nextMeeting(all('meetings'), now);
    return nm ? { text: `Your next meeting is ${nm.title}, ${fmtDay(nm.starts_at.slice(0, 10), now).toLowerCase()} at ${fmtTime(nm.starts_at)}.`, links: [{ title: nm.title, detail: nm.join_url ? 'Has a join link' : undefined, link: '#meetings' }] } : { text: 'No meetings coming up.' };
  }

  // Expiry: "when does my passport expire", "what expires soon"
  if (/\bexpir/.test(t)) {
    const docs = all('documents').filter((d) => d.expires_on);
    const named = docs.filter((d) => [d.title, d.category ?? '', ...(d.aliases ?? [])].some((w) => w && t.includes(norm(w))));
    if (named.length) return { text: named.map((d) => { const n = daysUntil(d.expires_on!, now); return `${d.title} ${n < 0 ? 'expired' : 'expires'} on ${fmtDay(d.expires_on!, now)}${n >= 0 ? `, in ${plural(n, 'day')}` : ''}.`; }).join('\n'), links: named.map((d) => ({ title: d.title, detail: 'Open in Docs', link: '#docs/' + d.id })) };
    const soon = docs.filter((d) => daysUntil(d.expires_on!, now) <= 90).sort((a, b) => a.expires_on!.localeCompare(b.expires_on!));
    if (/\b(soon|coming|what|which|anything)\b/.test(t)) return { text: soon.length ? `Expiring within 90 days: ${listOf(soon.map((d) => `${d.title} (${fmtDay(d.expires_on!, now)})`))}.` : 'Nothing expires in the next 90 days.' };
    return null;
  }

  // Places
  if (/\b(places?|restaurants?|bars?|cafes?|gyms?)\b/.test(t) && /\b(visit|go|try|list|saved|want)\b/.test(t)) {
    const places = all('places').filter((p) => !p.visited);
    const kind = (['restaurant', 'bar', 'cafe', 'gym'] as const).find((k) => t.includes(k));
    const list = kind ? places.filter((p) => p.type === kind) : places;
    return list.length ? { text: `${plural(list.length, 'place')} on your list${kind ? ` (${kind}s)` : ''}.`, links: list.slice(0, 6).map((p) => ({ title: p.name, detail: p.area ?? p.type, link: '#places/' + p.id })) } : { text: 'Your places list is empty. Paste a Google Maps link and I\'ll add it.' };
  }

  return null;
}

/** Adds a task from the PA (used for yes answers to nudges and Claude's "add" actions). */
export async function addTask(title: string, due_date: string | null, kind: 'task' | 'reminder' = 'task', due_time: string | null = null) {
  const row = await insert('tasks', { title, kind, due_date, due_time, repeat: 'none', pinned: false, shared_with: [], source: 'pa' });
  return async () => { await update('tasks', row.id, { done_at: new Date().toISOString() }); };
}
