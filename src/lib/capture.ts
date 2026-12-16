// Capture: one line of speech or text → a task, reminder, note, meeting or document.
// Free first: the local sorter handles clear, simple lines on the phone. Only lines it is unsure
// about go to Claude (edge function "capture"). Offline or in demo mode the local sorter always answers.
import type { Captured, Country, Repeat, Settings } from './types';
import { addDays, daysUntil, fmtDay, fmtTime, todayISO } from './dates';
import { callFunction } from './supabase';
import { insert } from './store';
import { findJoinLink } from './links';

/** For the first 2 weeks every captured item is confirmed; then he is asked once about auto-filing. */
export const CONFIRM_DAYS = 14;

export function captureMode(s: Settings, now = new Date()): 'confirm' | 'ask-once' | 'auto' {
  if (s.auto_file === true) return 'auto';
  if (s.auto_file === false) return 'confirm';
  return -daysUntil(s.first_used_on, now) >= CONFIRM_DAYS ? 'ask-once' : 'confirm';
}

/** True when the local sorter's answer can be trusted without asking Claude. */
export function localIsSure(text: string, item: Captured): boolean {
  const raw = text.trim();
  const words = raw.split(/\s+/).length;
  if (/\b(and then|also|plus)\b|;|\band\b.*\b(remind|call|buy|pay|book)\b/i.test(raw)) return false; // may hold several things
  if (/\.(pdf|jpe?g|png)\b/i.test(raw)) return false;
  if (item.type === 'meeting') return !!item.join_url || words <= 12;
  if (item.type === 'note') return /^(note|idea)[:\s]/i.test(raw);
  if (item.type === 'task' || item.type === 'reminder') {
    // A date word we could not read means the local sorter missed something.
    const missedDate = !item.due_date && /\b(next|this|on|by|before|until|jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec|week|month|weekend|tonight|morning|evening)\b/i.test(raw);
    return !missedDate && words <= 14;
  }
  return false;
}

export async function sortCapture(text: string, country: Country, now = new Date()): Promise<Captured[]> {
  const local = localSort(text, country, now);
  if (localIsSure(text, local)) return [local];
  try {
    const r = await callFunction<{ items: Captured[] }>('capture', { text, today: todayISO(now), country, tz: Intl.DateTimeFormat().resolvedOptions().timeZone });
    if (r?.items?.length) return r.items;
  } catch { /* fall back */ }
  return [local];
}

const WEEKDAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];

export function parseDate(text: string, now: Date): { date: string | null; rest: string } {
  const t = todayISO(now);
  let m: RegExpMatchArray | null;
  if ((m = text.match(/\b(today|tonight)\b/i))) return { date: t, rest: text.replace(m[0], '') };
  if ((m = text.match(/\btomorrow\b/i))) return { date: addDays(t, 1), rest: text.replace(m[0], '') };
  if ((m = text.match(/\bin (\d+) (day|week|month)s?\b/i))) {
    const n = Number(m[1]) * (m[2].toLowerCase() === 'week' ? 7 : m[2].toLowerCase() === 'month' ? 30 : 1);
    return { date: addDays(t, n), rest: text.replace(m[0], '') };
  }
  if ((m = text.match(/\b(?:on |next )?(sunday|monday|tuesday|wednesday|thursday|friday|saturday)\b/i))) {
    const target = WEEKDAYS.indexOf(m[1].toLowerCase());
    let diff = (target - now.getDay() + 7) % 7; if (diff === 0) diff = 7;
    return { date: addDays(t, diff), rest: text.replace(m[0], '') };
  }
  if ((m = text.match(/\b(\d{1,2})[/.](\d{1,2})(?:[/.](\d{2,4}))?\b/))) {
    let y = m[3] ? (m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3])) : now.getFullYear();
    const md = `${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`; // day/month, as used in the UAE
    if (!m[3] && `${y}-${md}` < t) y += 1; // "1/2" in December means next February
    const iso = `${y}-${md}`;
    return { date: iso, rest: text.replace(m[0], '') };
  }
  return { date: null, rest: text };
}

function parseTime(text: string): { time: string | null; rest: string } {
  const m = text.match(/\bat (\d{1,2})(?::(\d{2}))?\s*(am|pm)?\b/i) || text.match(/\b(\d{1,2}):(\d{2})\s*(am|pm)?\b/i);
  if (!m) return { time: null, rest: text };
  let h = Number(m[1]); const min = m[2] ? Number(m[2]) : 0; const ap = m[3]?.toLowerCase();
  if (ap === 'pm' && h < 12) h += 12; if (ap === 'am' && h === 12) h = 0;
  return { time: `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}`, rest: text.replace(m[0], '') };
}

const tidy = (s: string) => {
  const c = s.replace(/\b(remind me to|remind me|i need to|need to|don't forget to|todo|to do)\b/gi, '').replace(/\s{2,}/g, ' ').replace(/^[\s,.-]+|[\s,.-]+$/g, '');
  return c.charAt(0).toUpperCase() + c.slice(1);
};

/** Small rule-based sorter used when Claude is not reachable. */
export function localSort(text: string, country: Country, now = new Date()): Captured {
  const raw = text.trim();
  const join = findJoinLink(raw);
  const { date, rest: r1 } = parseDate(raw, now);
  const { time, rest: r2 } = parseTime(r1);
  if (join || /\b(meeting|call with|meet with)\b/i.test(raw)) {
    if (date || join) {
      const starts = new Date(`${date ?? todayISO(now)}T${time ?? '09:00'}:00`).toISOString();
      return { type: 'meeting', title: tidy(r2.replace(join ?? '', '')) || 'Meeting', starts_at: starts, join_url: join };
    }
  }
  if (/^(note|idea)[:\s]/i.test(raw) || (!date && !time && raw.length > 90)) {
    const body = raw.replace(/^(note|idea)[:\s]+/i, '');
    return { type: 'note', title: body.split(/[.\n]/)[0].slice(0, 60), body };
  }
  let repeat: Repeat = 'none';
  if (/\bevery day|daily\b/i.test(raw)) repeat = 'daily';
  else if (/\bevery week|weekly\b/i.test(raw)) repeat = 'weekly';
  else if (/\bevery month|monthly\b/i.test(raw)) repeat = 'monthly';
  else if (/\bevery year|yearly|annually\b/i.test(raw)) repeat = 'yearly';
  const title = tidy(r2.replace(/\b(every (day|week|month|year)|daily|weekly|monthly|yearly|annually)\b/gi, ''));
  const isReminder = /\bremind\b/i.test(raw) || !!time;
  return { type: isReminder ? 'reminder' : 'task', title: title || raw, due_date: date, due_time: time, repeat };
}

/** Saves one captured item into the right place. Returns where it went, for the toast. */
export async function file(item: Captured, country: Country): Promise<string> {
  switch (item.type) {
    case 'task':
    case 'reminder':
      await insert('tasks', { title: item.title, kind: item.type, due_date: item.due_date ?? null, due_time: item.due_time ?? null, repeat: item.repeat ?? 'none', pinned: false, shared_with: [], source: 'capture' });
      return item.type === 'task' ? 'Tasks' : 'Reminders';
    case 'note':
      await insert('notes', { title: item.title, body: item.body, pinned: false });
      return 'Notes';
    case 'meeting':
      await insert('meetings', { title: item.title, starts_at: item.starts_at, join_url: item.join_url ?? null, location: item.location ?? null, kind: 'meeting' });
      return 'Meetings';
    case 'document':
      await insert('documents', { title: item.title, tab: item.tab, expires_on: item.expires_on ?? null, doc_number: item.doc_number ?? null, aliases: [] });
      return 'Docs';
  }
}

export function describe(item: Captured): { label: string; title: string; detail: string } {
  switch (item.type) {
    case 'task': case 'reminder':
      return { label: item.type === 'task' ? 'Task' : 'Reminder', title: item.title, detail: [item.due_date && fmtDay(item.due_date), item.due_time && fmtTime(item.due_time), item.repeat && item.repeat !== 'none' ? item.repeat : ''].filter(Boolean).join(' · ') || 'No date' };
    case 'note': return { label: 'Note', title: item.title, detail: item.body.slice(0, 80) };
    case 'meeting': return { label: 'Meeting', title: item.title, detail: new Date(item.starts_at).toLocaleString() };
    case 'document': return { label: 'Document', title: item.title, detail: item.tab };
  }
}
