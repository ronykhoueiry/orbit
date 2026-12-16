// The PA's yes/no nudges and the daily plan. All rule-based and free (no Claude).
// The same rules run on the server (morning-summary) to send a few as notifications with
// Yes / Not now buttons; a Yes there opens #nudge/<id>/yes, which runs the matching nudge here.
import { all, update } from './store';
import { addDays, bucketOf, daysUntil, fmtDay, fmtTime, todayISO } from './dates';
import { dueToday, meetingsToday, nextMeeting } from './summary';
import { addTask, moveTask } from './pa';

/** "today", "tomorrow", "Friday", "10 Jan": lower-case only the relative words. */
const when = (iso: string, now: Date) => { const d = fmtDay(iso, now); return /^(Today|Tomorrow|Yesterday)$/.test(d) ? d.toLowerCase() : d; };

export type NudgeTone = 'amber' | 'green' | 'blue' | 'red';
export interface Nudge { id: string; text: string; yes: string; tone: NudgeTone; run: () => Promise<string> }

const KEY = 'onit:nudges:v1';
const answered = (): Record<string, string> => { try { return JSON.parse(localStorage.getItem(KEY) || '{}'); } catch { return {}; } };
export function answerNudge(id: string) {
  const a = answered(); a[id] = todayISO();
  // Forget answers older than 60 days so the list stays small.
  for (const [k, d] of Object.entries(a)) if (daysUntil(d) < -60) delete a[k];
  try { localStorage.setItem(KEY, JSON.stringify(a)); } catch { /* memory only */ }
}

const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`;
const hasTaskLike = (words: string) => all('tasks').some((t) => !t.done_at && t.title.toLowerCase().includes(words.toLowerCase()));

/** Every nudge that applies right now, most urgent first (before removing answered ones). */
export function allNudges(now = new Date()): Nudge[] {
  const out: Nudge[] = [];
  const today = todayISO(now);

  // A meeting with a join link starting within 10 minutes.
  for (const m of all('meetings')) {
    const mins = (new Date(m.starts_at).getTime() - now.getTime()) / 60000;
    if (m.join_url && m.kind !== 'flight' && mins > -5 && mins <= 10) {
      out.push({ id: `join-${m.id}`, tone: 'blue', text: `${m.title} starts ${mins <= 0 ? 'now' : `in ${Math.max(1, Math.round(mins))} min`}. Join now?`, yes: 'Join', run: async () => { window.open(m.join_url!, '_blank'); return 'Opening the meeting'; } });
    }
  }

  // Overdue tasks: move them all to tomorrow.
  const overdue = all('tasks').filter((t) => bucketOf(t, now) === 'overdue');
  if (overdue.length) {
    const tomorrow = addDays(today, 1);
    out.push({ id: `overdue-${today}`, tone: 'red', text: `${plural(overdue.length, 'thing')} ${overdue.length === 1 ? 'is' : 'are'} overdue${overdue.length <= 2 ? `: ${overdue.map((t) => t.title).join(', ')}` : ''}. Move ${overdue.length === 1 ? 'it' : 'them'} to tomorrow?`, yes: 'Move to tomorrow',
      run: async () => { for (const t of overdue) await moveTask(t, tomorrow); return `Moved ${plural(overdue.length, 'thing')} to tomorrow`; } });
  }

  // A flight within 36 hours: a reminder to leave for the airport 3 hours before.
  for (const f of all('meetings')) {
    if (f.kind !== 'flight') continue;
    const hours = (new Date(f.starts_at).getTime() - now.getTime()) / 3600000;
    if (hours > 3.5 && hours <= 36 && !hasTaskLike(`leave for the airport`)) {
      const leave = new Date(new Date(f.starts_at).getTime() - 3 * 3600000);
      const hhmm = `${String(leave.getHours()).padStart(2, '0')}:${String(leave.getMinutes()).padStart(2, '0')}`;
      out.push({ id: `leave-${f.id}`, tone: 'blue', text: `${f.title} is ${when(f.starts_at.slice(0, 10), now)} at ${fmtTime(f.starts_at)}. Remind you to leave for the airport at ${fmtTime(hhmm)}?`, yes: 'Remind me',
        run: async () => { await addTask(`Leave for the airport (${f.title})`, leave.toISOString().slice(0, 10), 'reminder', hhmm); return `I'll remind you at ${fmtTime(hhmm)}`; } });
    }
  }

  // A document expiring within 30 days with no renewal task yet.
  for (const d of all('documents')) {
    if (!d.expires_on) continue;
    const days = daysUntil(d.expires_on, now);
    if (days < 0 || days > 30 || hasTaskLike(`renew ${d.title}`)) continue;
    const step = days <= 7 ? 7 : 30;
    out.push({ id: `renew-${d.id}-${step}`, tone: days <= 7 ? 'red' : 'amber', text: `Your ${d.title} expires in ${plural(days, 'day')}. Add a renewal task for this week?`, yes: 'Add task',
      run: async () => { await addTask(`Renew ${d.title}`, addDays(today, Math.min(3, Math.max(0, days - 1)))); return `Added "Renew ${d.title}"`; } });
  }

  // A long-term reminder that just came into view (2 weeks before).
  for (const t of all('tasks')) {
    if (t.kind !== 'reminder' || t.done_at || t.pinned || !t.due_date) continue;
    const days = daysUntil(t.due_date, now);
    if (days >= 12 && days <= 14) {
      out.push({ id: `pin-${t.id}`, tone: 'green', text: `Coming up on ${fmtDay(t.due_date, now)}: ${t.title}. Pin it to the top of your list?`, yes: 'Pin it',
        run: async () => { await update('tasks', t.id, { pinned: true }); return 'Pinned'; } });
    }
  }
  return out;
}

/** Nudges he hasn't answered yet. */
export function nudges(now = new Date()): Nudge[] {
  const a = answered();
  return allNudges(now).filter((n) => !a[n.id]);
}

/** Runs a nudge by id (from a notification's Yes button). */
export async function runNudge(id: string): Promise<string> {
  const n = allNudges().find((x) => x.id === id);
  answerNudge(id);
  if (!n) return 'That one is already sorted';
  return n.run();
}

export interface PlanLine { kind: 'meeting' | 'task' | 'flight' | 'free'; time?: string; sort?: string; text: string; link: string }

/** A short, calm plan for the day: meetings and due things in time order, then one suggestion. */
export function dailyPlan(now = new Date()): { lines: PlanLine[]; tip: string | null } {
  const today = todayISO(now);
  const lines: PlanLine[] = [];
  for (const m of meetingsToday(all('meetings'), now)) lines.push({ kind: 'meeting', time: fmtTime(m.starts_at), sort: new Date(m.starts_at).toTimeString().slice(0, 5), text: m.title, link: '#meetings' });
  for (const f of all('meetings').filter((x) => x.kind === 'flight' && x.starts_at.slice(0, 10) === today)) lines.push({ kind: 'flight', time: fmtTime(f.starts_at), sort: new Date(f.starts_at).toTimeString().slice(0, 5), text: f.title, link: '#travel' });
  const due = dueToday(all('tasks'), now);
  for (const t of due.filter((x) => x.due_time)) lines.push({ kind: 'task', time: fmtTime(t.due_time!), sort: t.due_time!.slice(0, 5), text: t.title, link: '#tasks' });
  lines.sort((a, b) => (a.sort ?? '').localeCompare(b.sort ?? ''));
  const untimed = due.filter((x) => !x.due_time);
  if (untimed.length) lines.push({ kind: 'task', text: untimed.length <= 2 ? untimed.map((t) => t.title).join(' · ') : `${untimed[0].title} and ${plural(untimed.length - 1, 'more thing')}`, link: '#tasks' });
  if (!lines.length) lines.push({ kind: 'free', text: 'Nothing planned. A free day.', link: '#tasks' });

  // One suggestion: the most useful thing to get ahead of.
  let tip: string | null = null;
  const soon = all('documents').filter((d) => d.expires_on && daysUntil(d.expires_on, now) >= 0 && daysUntil(d.expires_on, now) <= 45).sort((a, b) => a.expires_on!.localeCompare(b.expires_on!))[0];
  const late = all('tasks').filter((t) => bucketOf(t, now) === 'overdue').sort((a, b) => (a.due_date ?? '').localeCompare(b.due_date ?? ''))[0];
  const next = nextMeeting(all('meetings'), now);
  if (late) tip = `Clear "${late.title}" first. It's been waiting since ${when(late.due_date!, now)}.`;
  else if (soon) tip = `Good day to start renewing your ${soon.title}: it expires ${/^\d/.test(when(soon.expires_on!, now)) ? 'on ' : ''}${when(soon.expires_on!, now)}.`;
  else if (!meetingsToday(all('meetings'), now).length && !due.length) {
    const someday = all('tasks').find((t) => !t.done_at && !t.due_date);
    if (someday) tip = `A quiet day. A good moment for "${someday.title}".`;
  } else if (next && next.join_url) tip = `Your join link for ${next.title} is ready on Home.`;
  return { lines, tip };
}
