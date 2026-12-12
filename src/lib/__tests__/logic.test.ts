import { describe, expect, it, vi, beforeAll } from 'vitest';

// Minimal browser stand-ins for modules that touch storage at import time.
beforeAll(() => {
  const mem: Record<string, string> = {};
  (globalThis as any).localStorage = { getItem: (k: string) => mem[k] ?? null, setItem: (k: string, v: string) => { mem[k] = v; }, removeItem: (k: string) => { delete mem[k]; } };
});

import { bucketOf, nextDue, addDays, todayISO, daysUntil } from '../dates';
import { tabFromFileName, currentCountry, countryFromTimeZone } from '../country';
import { findJoinLink } from '../links';
import { headsUp, summaryLine } from '../summary';
import type { Doc, Task } from '../types';

const NOW = new Date('2026-12-12T09:00:00');
const task = (p: Partial<Task>): Task => ({ id: Math.random().toString(), created_at: '', title: 't', kind: 'task', repeat: 'none', pinned: false, shared_with: [], ...p });

describe('long-term reminders', () => {
  it('stay hidden until 14 days before due, then show until done', () => {
    expect(bucketOf(task({ kind: 'reminder', due_date: '2027-02-01' }), NOW)).toBe('hidden');
    expect(bucketOf(task({ kind: 'reminder', due_date: '2026-12-27' }), NOW)).toBe('hidden'); // 15 days
    expect(bucketOf(task({ kind: 'reminder', due_date: '2026-12-26' }), NOW)).toBe('upcoming'); // 14 days
    expect(bucketOf(task({ kind: 'reminder', due_date: '2026-12-01' }), NOW)).toBe('overdue'); // still shown
    expect(bucketOf(task({ kind: 'reminder', due_date: '2026-12-01', done_at: 'x' }), NOW)).toBe('done');
  });
  it('repeats move to the next date', () => {
    expect(nextDue('2026-01-31', 'monthly')).toBe('2026-02-28');
    expect(nextDue('2028-02-29', 'yearly')).toBe('2029-02-28');
    expect(nextDue('2026-12-12', 'yearly')).toBe('2027-12-12');
    expect(nextDue('2026-12-12', 'weekly')).toBe('2026-12-19');
    expect(nextDue('2026-12-12', 'none')).toBeNull();
  });
});

describe('docs tabs from file names', () => {
  it.each([
    ['UAE - Emirates ID.pdf', 'UAE'], ['emirates_id_front.jpg', 'UAE'], ['Dubai tenancy.pdf', 'UAE'],
    ['KSA Iqama.pdf', 'KSA'], ['saudi-visa.pdf', 'KSA'],
    ['Lebanon passport.pdf', 'LB'], ['LB_ID.pdf', 'LB'], ['beirut-lease.pdf', 'LB'],
    ['Degree.pdf', 'Personal'], ['IMG_2041.jpg', 'Personal'], ['Blebber.pdf', 'Personal'],
  ])('%s → %s', (name, tab) => expect(tabFromFileName(name)).toBe(tab));
});

describe('travel mode', () => {
  it('follows the phone time zone for UAE and Lebanon', () => {
    expect(currentCountry('UAE', null, 'Asia/Beirut')).toBe('LB');
    expect(currentCountry('UAE', null, 'Asia/Dubai')).toBe('UAE');
  });
  it('does not switch to KSA automatically yet', () => expect(currentCountry('UAE', null, 'Asia/Riyadh')).toBe('UAE'));
  it('manual override wins', () => expect(currentCountry('UAE', 'KSA', 'Asia/Beirut')).toBe('KSA'));
  it('unknown zones fall back to home', () => expect(countryFromTimeZone('Europe/Paris')).toBeNull());
});

describe('join links', () => {
  it('finds Teams, Zoom and Meet links in invite text', () => {
    expect(findJoinLink('Join: https://teams.microsoft.com/l/meetup-join/19%3a abc')).toMatch(/^https:\/\/teams\.microsoft\.com/);
    expect(findJoinLink('zoom https://us02web.zoom.us/j/8123456789?pwd=xyz.')).toBe('https://us02web.zoom.us/j/8123456789?pwd=xyz');
    expect(findJoinLink('meet.google: https://meet.google.com/abc-defg-hij')).toBe('https://meet.google.com/abc-defg-hij');
    expect(findJoinLink('no link here')).toBeNull();
  });
});

describe('home summary and expiry watch', () => {
  const docs: Doc[] = [
    { id: 'a', created_at: '', title: 'Emirates ID', tab: 'UAE', expires_on: '2026-12-17', aliases: [] },
    { id: 'b', created_at: '', title: 'Passport', tab: 'LB', expires_on: '2027-02-20', aliases: [] },
    { id: 'c', created_at: '', title: 'Iqama', tab: 'KSA', expires_on: '2028-01-01', aliases: [] },
  ];
  it('flags documents within 90 days, red inside a week', () => {
    const h = headsUp([], docs, [], NOW);
    expect(h.map((x) => x.id)).toEqual(['doc-a', 'doc-b']);
    expect(h[0].tone).toBe('red');
    expect(h[1].tone).toBe('amber');
  });
  it('writes the one-line summary', () => {
    const tasks = [task({ due_date: '2026-12-12' }), task({ due_date: '2026-12-12' })];
    expect(summaryLine(tasks, [], [], NOW)).toBe('no meetings, 2 things due, nothing urgent');
    expect(summaryLine(tasks, docs, [], NOW)).toBe('no meetings, 2 things due, 1 urgent');
  });
});

describe('local capture fallback', async () => {
  const { localSort } = await import('../capture');
  it('reminders with dates and times', () => {
    const r = localSort('remind me to call the bank tomorrow at 10am', 'UAE', NOW) as any;
    expect(r).toMatchObject({ type: 'reminder', title: 'Call the bank', due_date: '2026-12-13', due_time: '10:00' });
  });
  it('expenses with currency and country default', () => {
    expect(localSort('spent 45 dhs at Carrefour', 'UAE', NOW)).toMatchObject({ type: 'expense', amount: 45, currency: 'AED', merchant: 'Carrefour' });
    expect(localSort('paid 20 for lunch', 'LB', NOW)).toMatchObject({ type: 'expense', amount: 20, currency: 'USD' });
  });
  it('meetings with join links', () => {
    expect(localSort('meeting with Sami friday 3pm https://zoom.us/j/123', 'UAE', NOW)).toMatchObject({ type: 'meeting', join_url: 'https://zoom.us/j/123' });
  });
  it('plain things become tasks', () => {
    expect(localSort('buy printer ink', 'UAE', NOW)).toMatchObject({ type: 'task', title: 'Buy printer ink', due_date: null });
  });
  it('day/month dates as used in the UAE', () => {
    expect((localSort('renew car insurance on 1/2', 'UAE', NOW) as any).due_date).toBe('2027-02-01');
  });
});
