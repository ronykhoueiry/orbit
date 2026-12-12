import type { Doc, Meeting, Task } from './types';
import { bucketOf, daysUntil, fmtDay } from './dates';

/** Expiry watch reminds at these days before expiry. */
export const EXPIRY_STEPS = [90, 30, 7] as const;

export type Tone = 'green' | 'blue' | 'amber' | 'red';
export interface HeadsUp { id: string; title: string; detail: string; tone: Tone; link: string; days: number }

const plural = (n: number, one: string, many = one + 's') => `${n} ${n === 1 ? one : many}`;

export function meetingsToday(meetings: Meeting[], now = new Date()): Meeting[] {
  const day = now.toDateString();
  return meetings
    .filter((m) => new Date(m.starts_at).toDateString() === day && m.kind !== 'flight')
    .sort((a, b) => a.starts_at.localeCompare(b.starts_at));
}

export function nextMeeting(meetings: Meeting[], now = new Date()): Meeting | null {
  const soon = meetings
    .filter((m) => m.kind !== 'flight')
    .filter((m) => new Date(m.ends_at ?? m.starts_at).getTime() > now.getTime())
    .sort((a, b) => a.starts_at.localeCompare(b.starts_at));
  return soon[0] ?? null;
}

export function dueToday(tasks: Task[], now = new Date()): Task[] {
  return tasks
    .filter((t) => ['today', 'overdue'].includes(bucketOf(t, now)))
    .sort((a, b) => Number(b.pinned) - Number(a.pinned) || (a.due_time ?? '99').localeCompare(b.due_time ?? '99'));
}

export function expiryTone(days: number): Tone {
  if (days <= 7) return 'red';
  if (days <= 30) return 'amber';
  return 'amber';
}

export function headsUp(tasks: Task[], docs: Doc[], meetings: Meeting[], now = new Date()): HeadsUp[] {
  const out: HeadsUp[] = [];
  for (const d of docs) {
    if (!d.expires_on) continue;
    const days = daysUntil(d.expires_on, now);
    if (days <= EXPIRY_STEPS[0]) {
      out.push({
        id: 'doc-' + d.id, title: `${d.title} ${days < 0 ? 'expired' : 'expires'}`,
        detail: days < 0 ? `${-days} days ago` : days === 0 ? 'today' : `in ${plural(days, 'day')} · ${fmtDay(d.expires_on, now)}`,
        tone: expiryTone(days), link: '#docs/' + d.id, days,
      });
    }
  }
  for (const m of meetings) {
    if (m.kind !== 'flight') continue;
    const days = daysUntil(m.starts_at.slice(0, 10), now);
    if (days >= 0 && days <= 7) out.push({ id: 'fl-' + m.id, title: m.title, detail: `Flight ${fmtDay(m.starts_at.slice(0, 10), now).toLowerCase()}`, tone: 'blue', link: '#travel', days });
  }
  // Long-term reminders that just came into view (within 2 weeks).
  for (const t of tasks) {
    if (t.kind !== 'reminder' || bucketOf(t, now) !== 'upcoming' || !t.due_date) continue;
    const days = daysUntil(t.due_date, now);
    out.push({ id: 'rm-' + t.id, title: t.title, detail: fmtDay(t.due_date, now), tone: 'green', link: '#tasks', days });
  }
  return out.sort((a, b) => a.days - b.days);
}

/** "2 meetings, 3 things due, nothing urgent" */
export function summaryLine(tasks: Task[], docs: Doc[], meetings: Meeting[], now = new Date()): string {
  const m = meetingsToday(meetings, now).filter((x) => new Date(x.ends_at ?? x.starts_at) > now).length;
  const due = dueToday(tasks, now).length;
  const urgent = headsUp(tasks, docs, meetings, now).filter((h) => h.tone === 'red').length
    + tasks.filter((t) => bucketOf(t, now) === 'overdue').length;
  const parts = [
    m ? plural(m, 'meeting') : 'no meetings',
    due ? `${plural(due, 'thing')} due` : 'nothing due',
    urgent ? `${urgent} urgent` : 'nothing urgent',
  ];
  return parts.join(', ');
}
