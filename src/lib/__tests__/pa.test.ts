import { describe, expect, it, beforeAll } from 'vitest';

beforeAll(() => {
  const mem: Record<string, string> = {};
  (globalThis as any).localStorage = { getItem: (k: string) => mem[k] ?? null, setItem: (k: string, v: string) => { mem[k] = v; }, removeItem: (k: string) => { delete mem[k]; } };
});

import { loadAll, all } from '../store';
import { paLocal, isCommand, findTask } from '../pa';
import { localIsSure, localSort } from '../capture';
import { parseMapsUrl, placeType, isMapsLink } from '../places';
import { isQuestion } from '../ask';

const NOW = new Date('2026-12-12T09:00:00');

describe('places, for free', () => {
  it('reads name and pin from a full Google Maps link', () => {
    const r = parseMapsUrl('https://www.google.com/maps/place/Orfali+Bros+Bistro/@25.2203,55.2545,17z/data=!3m1!4b1!4m6!3m5!1s0x0:0x1!8m2!3d25.2204!4d55.2547');
    expect(r).toEqual({ name: 'Orfali Bros Bistro', lat: 25.2204, lng: 55.2547 });
    expect(parseMapsUrl('https://maps.google.com/?q=Kite+Beach,+Dubai')).toMatchObject({ name: 'Kite Beach' });
  });
  it('spots Maps links, long and short', () => {
    expect(isMapsLink('look https://maps.app.goo.gl/AbC123')).toBe(true);
    expect(isMapsLink('https://www.google.com/maps/place/X')).toBe(true);
    expect(isMapsLink('https://zoom.us/j/1')).toBe(false);
  });
  it('picks a type from words, then from OpenStreetMap', () => {
    expect(placeType('Orfali Bros Bistro')).toBe('restaurant');
    expect(placeType('Kalei Coffee Co.')).toBe('cafe');
    expect(placeType('Fitness First Dubai Mall')).toBe('gym');
    expect(placeType('Kite Beach')).toBe('beach');
    expect(placeType('Zuma', 'restaurant')).toBe('restaurant');
    expect(placeType('Something')).toBe('other');
  });
});

describe('free-first capture', () => {
  it('trusts the local sorter for clear lines', () => {
    const t = 'remind me to call the bank tomorrow at 10am';
    expect(localIsSure(t, localSort(t, 'UAE', NOW))).toBe(true);
    expect(localIsSure('buy milk', localSort('buy milk', 'UAE', NOW))).toBe(true);
  });
  it('asks Claude when unsure', () => {
    const a = 'book dentist next week and call mum on Sunday';
    expect(localIsSure(a, localSort(a, 'UAE', NOW))).toBe(false);
    const b = 'renew the car registration before end of month';
    expect(localIsSure(b, localSort(b, 'UAE', NOW))).toBe(false);
  });
});

describe('the PA', () => {
  it('answers simple questions on the phone', async () => {
    await loadAll(); // demo sample data
    expect((await paLocal("what's overdue?"))?.text).toBeTruthy();
    expect((await paLocal('when does my passport expire'))?.text).toMatch(/Lebanese passport expires on 10 Jan|Lebanese passport expires on Jan 10/);
    expect((await paLocal('what do I have this week'))?.text).toMatch(/next 7 days/);
    expect((await paLocal('places to visit'))?.links?.length).toBe(2);
    expect(await paLocal('what was the name of that architect I met')).toBeNull();
  });
  it('moves and ticks off tasks, with undo', async () => {
    const task = all('tasks').find((t) => !t.done_at)!;
    const words = task.title.split(' ').slice(0, 2).join(' ');
    expect(findTask(words)?.id).toBe(task.id);
    expect(isCommand(`done ${words}`)).toBe(true);
    expect(isQuestion(`move ${words} to tomorrow`)).toBe(true);
    const before = task.due_date;
    const r = await paLocal(`move ${words} to 20/12`, NOW);
    expect(r?.text).toMatch(/moved/);
    expect(all('tasks').find((t) => t.id === task.id)!.due_date).toBe('2026-12-20');
    await r!.undo!();
    expect(all('tasks').find((t) => t.id === task.id)!.due_date ?? null).toBe(before ?? null);
    const d = await paLocal(`done ${words}`);
    expect(all('tasks').find((t) => t.id === task.id)!.done_at).toBeTruthy();
    await d!.undo!();
    expect(all('tasks').find((t) => t.id === task.id)!.done_at).toBeNull();
  });
  it('is not fooled by new things that start with move', () => {
    expect(isCommand('move the sofa to the new flat')).toBe(false);
  });
});

import { allNudges, dailyPlan, runNudge, nudges, answerNudge } from '../nudges';

describe('nudges and the daily plan', () => {
  it('offers to renew a document expiring within 30 days, once', async () => {
    await loadAll();
    const n = allNudges().find((x) => x.id.startsWith('renew-'));
    expect(n?.text).toMatch(/Lebanese passport expires in 25 days/);
    answerNudge(n!.id);
    expect(nudges().some((x) => x.id === n!.id)).toBe(false);
  });
  it('a Yes from a notification carries the nudge out', async () => {
    await loadAll();
    const id = allNudges().find((x) => x.id.startsWith('renew-'))!.id;
    expect(await runNudge(id)).toMatch(/Added "Renew Lebanese passport"/);
    expect(all('tasks').some((t) => t.title === 'Renew Lebanese passport')).toBe(true);
    expect(allNudges().some((x) => x.id === id)).toBe(false); // the task now exists
  });
  it('plans the day with one tip', async () => {
    const p = dailyPlan();
    expect(p.lines.length).toBeGreaterThan(0);
    expect(p.tip).toBeTruthy();
  });
});
