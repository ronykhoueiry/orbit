import type { Repeat, Task } from './types';

const pad = (n: number) => String(n).padStart(2, '0');
export const toISODate = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const todayISO = (now = new Date()) => toISODate(now);

export function addDays(iso: string, n: number): string {
  const d = new Date(iso + 'T12:00:00');
  d.setDate(d.getDate() + n);
  return toISODate(d);
}

/** Whole days from today to iso (negative = past). */
export function daysUntil(iso: string, now = new Date()): number {
  const a = new Date(todayISO(now) + 'T12:00:00').getTime();
  const b = new Date(iso + 'T12:00:00').getTime();
  return Math.round((b - a) / 86400000);
}

/** Long-term reminders stay hidden until this many days before due. */
export const REVEAL_DAYS = 14;

export type TaskBucket = 'overdue' | 'today' | 'upcoming' | 'someday' | 'hidden' | 'done';

export function bucketOf(t: Task, now = new Date()): TaskBucket {
  if (t.done_at) return 'done';
  if (!t.due_date) return 'someday';
  const d = daysUntil(t.due_date, now);
  if (d < 0) return 'overdue';
  if (d === 0) return 'today';
  if (d > REVEAL_DAYS) return 'hidden'; // long-term: out of sight until 2 weeks before
  return 'upcoming';
}

/** Next due date for a repeating task once the current one is done. */
export function nextDue(due: string, repeat: Repeat): string | null {
  const d = new Date(due + 'T12:00:00');
  switch (repeat) {
    case 'daily': d.setDate(d.getDate() + 1); break;
    case 'weekly': d.setDate(d.getDate() + 7); break;
    case 'monthly': case 'yearly': {
      // Clamp to the month's last day: Jan 31 → Feb 28, Feb 29 → Feb 28 next year.
      const day = d.getDate();
      d.setDate(1);
      if (repeat === 'monthly') d.setMonth(d.getMonth() + 1); else d.setFullYear(d.getFullYear() + 1);
      const last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
      d.setDate(Math.min(day, last));
      break;
    }
    default: return null;
  }
  return toISODate(d);
}

export function fmtDay(iso: string, now = new Date()): string {
  const d = daysUntil(iso, now);
  if (d === 0) return 'Today';
  if (d === 1) return 'Tomorrow';
  if (d === -1) return 'Yesterday';
  const date = new Date(iso + 'T12:00:00');
  if (d > 1 && d < 7) return date.toLocaleDateString(undefined, { weekday: 'long' });
  return date.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: date.getFullYear() === now.getFullYear() ? undefined : 'numeric' });
}

export function fmtTime(isoOrHHMM: string, timeZone?: string): string {
  if (/^\d{2}:\d{2}(:\d{2})?$/.test(isoOrHHMM)) {
    const [h, m] = isoOrHHMM.split(':').map(Number);
    const d = new Date(); d.setHours(h, m, 0, 0);
    return d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
  }
  return new Date(isoOrHHMM).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit', timeZone });
}

/** "in 25 min", "in 3 h", "now" */
export function fmtIn(iso: string, now = new Date()): string {
  const mins = Math.round((new Date(iso).getTime() - now.getTime()) / 60000);
  if (mins <= 0 && mins > -60) return 'now';
  if (mins < 60) return `in ${mins} min`;
  const h = Math.round(mins / 60);
  if (h < 24) return `in ${h} h`;
  return fmtDay(iso.slice(0, 10), now);
}

export function greeting(now = new Date()): string {
  const h = now.getHours();
  if (h < 5) return 'Good night';
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  return 'Good evening';
}
