// Called every 15 minutes by pg_cron. For each push subscription it sends, in the person's own time zone:
//  - the morning summary at their chosen time (tap opens the app),
//  - reminders on the day they are due (at their time if set),
//  - long-term reminders when they come into view (14 days before),
//  - expiry warnings at 90, 30 and 7 days.
import { admin, json } from '../_shared/common.ts';
import { vapidKeys, webpush } from '../_shared/push.ts';

const EXPIRY_STEPS = [90, 30, 7];
const REVEAL_DAYS = 14;

function localParts(tz: string, now = new Date()) {
  const f = new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false });
  const p = Object.fromEntries(f.formatToParts(now).map((x) => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, minutes: (Number(p.hour) % 24) * 60 + Number(p.minute) };
}
const toMin = (hhmm: string) => { const [h, m] = hhmm.split(':').map(Number); return h * 60 + m; };
const daysBetween = (a: string, b: string) => Math.round((new Date(b + 'T12:00:00Z').getTime() - new Date(a + 'T12:00:00Z').getTime()) / 86400000);
const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`;

Deno.serve(async (req) => {
  const db = admin();
  const { data: ok } = await db.rpc('cron_secret_ok', { s: req.headers.get('x-cron-secret') ?? '' });
  if (ok !== true) return json({ error: 'forbidden' }, 403);
  const keys = await vapidKeys(db);
  webpush.setVapidDetails('https://ronykhoueiry.github.io/onhand/', keys.publicKey, keys.privateKey);
  const { data: subs } = await db.from('push_subscriptions').select('*');
  let sent = 0;

  const byUser = new Map<string, typeof subs>();
  for (const s of subs ?? []) byUser.set(s.user_id, [...(byUser.get(s.user_id) ?? []), s]);

  for (const [userId, devices] of byUser) {
    const tz = devices![0].tz || 'Asia/Dubai';
    const { date: today, minutes: nowMin } = localParts(tz);
    const { data: st } = await db.from('settings').select('morning_time, name').eq('user_id', userId).maybeSingle();
    const morning = toMin(String(st?.morning_time ?? '07:00').slice(0, 5));
    const messages: { title: string; body: string; tag: string; url: string }[] = [];

    // Morning summary, once a day, in the first run at/after the chosen time.
    if (nowMin >= morning && devices!.some((d) => d.last_morning_on !== today)) {
      const dayStart = new Date(`${today}T00:00:00`), dayEnd = new Date(dayStart.getTime() + 86400000 * 1.5);
      const [{ data: meetings }, { data: tasks }, { data: docs }] = await Promise.all([
        db.from('meetings').select('title, starts_at, kind').eq('user_id', userId).gte('starts_at', new Date(dayStart.getTime() - 86400000).toISOString()).lt('starts_at', dayEnd.toISOString()),
        db.from('tasks').select('title, due_date').eq('user_id', userId).is('done_at', null).lte('due_date', today),
        db.from('documents').select('title, expires_on').eq('user_id', userId).not('expires_on', 'is', null),
      ]);
      const todays = (meetings ?? []).filter((m) => localParts(tz, new Date(m.starts_at)).date === today && m.kind !== 'flight');
      const urgent = (docs ?? []).filter((d) => daysBetween(today, d.expires_on) <= 7).length + (tasks ?? []).filter((t) => t.due_date < today).length;
      const first = todays.sort((a, b) => a.starts_at.localeCompare(b.starts_at))[0];
      const line = `${todays.length ? plural(todays.length, 'meeting') : 'No meetings'}, ${tasks?.length ? `${plural(tasks.length, 'thing')} due` : 'nothing due'}, ${urgent ? `${urgent} urgent` : 'nothing urgent'}.`;
      const firstLine = first ? ` First: ${first.title} at ${new Date(first.starts_at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: tz })}.` : '';
      messages.push({ title: `Good morning${st?.name ? ', ' + st.name : ''}`, body: line + firstLine, tag: 'morning', url: './#home' });
      await db.from('push_subscriptions').update({ last_morning_on: today }).eq('user_id', userId);

      // Expiry watch: 90 / 30 / 7 days (sent with the morning run so it arrives once).
      for (const d of docs ?? []) {
        const left = daysBetween(today, d.expires_on);
        if (EXPIRY_STEPS.includes(left)) messages.push({ title: `${d.title} expires in ${left} days`, body: `On ${d.expires_on}. Time to start the renewal.`, tag: 'exp-' + d.title, url: './#expiry' });
      }
      // Long-term reminders coming into view today.
      const { data: reveal } = await db.from('tasks').select('title, due_date').eq('user_id', userId).eq('kind', 'reminder').is('done_at', null).eq('due_date', new Date(new Date(today + 'T12:00:00Z').getTime() + REVEAL_DAYS * 86400000).toISOString().slice(0, 10));
      for (const r of reveal ?? []) messages.push({ title: 'Coming up in 2 weeks', body: r.title, tag: 'rv-' + r.title, url: './#tasks' });
    }

    // Reminders due now (today, at or after their time; all-day ones with the morning run).
    const { data: due } = await db.from('tasks').select('id, title, due_time, notified_on').eq('user_id', userId).eq('kind', 'reminder').is('done_at', null).eq('due_date', today);
    for (const r of due ?? []) {
      if (r.notified_on === today) continue;
      const at = r.due_time ? toMin(String(r.due_time).slice(0, 5)) : morning;
      if (nowMin < at) continue;
      messages.push({ title: 'Reminder', body: r.title, tag: 'rm-' + r.id, url: './#tasks' });
      await db.from('tasks').update({ notified_on: today }).eq('id', r.id);
    }

    for (const m of messages) {
      for (const d of devices!) {
        try {
          await webpush.sendNotification({ endpoint: d.endpoint, keys: { p256dh: d.p256dh, auth: d.auth } }, JSON.stringify(m), { TTL: 3600 * 6 });
          sent++;
        } catch (e) {
          const code = (e as { statusCode?: number }).statusCode;
          if (code === 404 || code === 410) await db.from('push_subscriptions').delete().eq('id', d.id); // phone unsubscribed
        }
      }
    }
  }
  return json({ ok: true, sent });
});
