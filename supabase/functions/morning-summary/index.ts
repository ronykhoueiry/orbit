// Called every 15 minutes by pg_cron. The PA's voice when the app is closed. For each person, in their
// own time zone, it sends:
//  - the morning plan at their chosen time (meetings in order, what's due, one tip); tap opens the app,
//  - reminders on the day they are due (at their time if set),
//  - yes/no nudges with buttons (same ids and rules as src/lib/nudges.ts): join a meeting starting
//    soon, move overdue things to tomorrow, add a renewal task for a document expiring within 30 days,
//    a leave-for-the-airport reminder before a flight, pin a long-term reminder that came into view.
//    At most 3 a day (join excepted) and none in quiet hours (22:00-07:00),
//  - a 90-day expiry heads-up, and the optional evening wrap-up at 20:00.
// All rule-based: no Claude, no cost.
import { admin, json } from '../_shared/common.ts';
import { vapidKeys, webpush } from '../_shared/push.ts';

const REVEAL_DAYS = 14;
const MAX_NUDGES = 3;
const QUIET_FROM = 22 * 60, QUIET_TO = 7 * 60;
const EVENING = 20 * 60;

function localParts(tz: string, now = new Date()) {
  const f = new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false });
  const p = Object.fromEntries(f.formatToParts(now).map((x) => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, minutes: (Number(p.hour) % 24) * 60 + Number(p.minute) };
}
const toMin = (hhmm: string) => { const [h, m] = hhmm.split(':').map(Number); return h * 60 + m; };
const addDays = (iso: string, n: number) => new Date(new Date(iso + 'T12:00:00Z').getTime() + n * 86400000).toISOString().slice(0, 10);
const daysBetween = (a: string, b: string) => Math.round((new Date(b + 'T12:00:00Z').getTime() - new Date(a + 'T12:00:00Z').getTime()) / 86400000);
const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`;

type Msg = { title: string; body: string; tag: string; url: string; nudge?: string; yes?: string; open?: string };

Deno.serve(async (req) => {
  const db = admin();
  const { data: ok } = await db.rpc('cron_secret_ok', { s: req.headers.get('x-cron-secret') ?? '' });
  if (ok !== true) return json({ error: 'forbidden' }, 403);
  const keys = await vapidKeys(db);
  webpush.setVapidDetails('https://ronykhoueiry.github.io/orbit/', keys.publicKey, keys.privateKey);
  const { data: subs } = await db.from('push_subscriptions').select('*');
  let sent = 0;

  const byUser = new Map<string, typeof subs>();
  for (const s of subs ?? []) byUser.set(s.user_id, [...(byUser.get(s.user_id) ?? []), s]);

  for (const [userId, devices] of byUser) {
    const tz = devices![0].tz || 'Asia/Dubai';
    const { date: today, minutes: nowMin } = localParts(tz);
    const hhmm = (iso: string) => new Date(iso).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: tz });
    const { data: st } = await db.from('settings').select('morning_time, name, evening_wrap').eq('user_id', userId).maybeSingle();
    const morning = toMin(String(st?.morning_time ?? '07:00').slice(0, 5));
    const quiet = nowMin >= QUIET_FROM || nowMin < QUIET_TO;
    const messages: Msg[] = [];

    const [{ data: tasks }, { data: meetings }, { data: docs }, { data: log }] = await Promise.all([
      db.from('tasks').select('id, title, kind, due_date, due_time, pinned, notified_on, done_at').eq('user_id', userId).is('done_at', null),
      db.from('meetings').select('id, title, starts_at, kind, join_url').eq('user_id', userId)
        .gte('starts_at', new Date(Date.now() - 86400000).toISOString()).lt('starts_at', new Date(Date.now() + 2 * 86400000).toISOString()),
      db.from('documents').select('id, title, expires_on').eq('user_id', userId).not('expires_on', 'is', null),
      db.from('nudge_log').select('nudge_id, sent_on').eq('user_id', userId),
    ]);
    const sentIds = new Set((log ?? []).map((l) => l.nudge_id));
    let nudgesToday = (log ?? []).filter((l) => l.sent_on === today && !l.nudge_id.startsWith('join-')).length;
    const open = tasks ?? [];
    const localDay = (iso: string) => localParts(tz, new Date(iso)).date;
    const todays = (meetings ?? []).filter((m) => localDay(m.starts_at) === today && m.kind !== 'flight').sort((a, b) => a.starts_at.localeCompare(b.starts_at));
    const overdue = open.filter((t) => t.due_date && t.due_date < today);
    const hasTask = (words: string) => open.some((t) => t.title.toLowerCase().includes(words.toLowerCase()));

    /** Queues a yes/no nudge once, within the daily cap and outside quiet hours. */
    const nudge = (id: string, m: Omit<Msg, 'nudge' | 'url'>, urgent = false) => {
      if (sentIds.has(id)) return;
      if (!urgent && (quiet || nudgesToday >= MAX_NUDGES)) return;
      sentIds.add(id);
      if (!urgent) nudgesToday++;
      messages.push({ ...m, nudge: id, url: './#home' });
    };

    // Morning plan, once a day, in the first run at/after the chosen time.
    if (nowMin >= morning && devices!.some((d) => d.last_morning_on !== today)) {
      const due = open.filter((t) => t.due_date === today);
      const soon = (docs ?? []).filter((d) => { const n = daysBetween(today, d.expires_on); return n >= 0 && n <= 45; }).sort((a, b) => a.expires_on.localeCompare(b.expires_on))[0];
      const parts = [
        todays.length ? todays.slice(0, 3).map((m) => `${m.title} ${hhmm(m.starts_at)}`).join(', ') + (todays.length > 3 ? ` +${todays.length - 3}` : '') : 'No meetings',
        due.length ? `${plural(due.length, 'thing')} due` : 'nothing due',
      ];
      const tip = overdue.length ? ` Start with "${overdue[0].title}".` : soon ? ` Tip: your ${soon.title} expires in ${plural(daysBetween(today, soon.expires_on), 'day')}.` : '';
      messages.push({ title: `Good morning${st?.name ? ', ' + st.name : ''}. Your day`, body: parts.join(' · ') + '.' + tip, tag: 'morning', url: './#home' });
      await db.from('push_subscriptions').update({ last_morning_on: today }).eq('user_id', userId);

      // 90-day heads-up (information only).
      for (const d of docs ?? []) if (daysBetween(today, d.expires_on) === 90) messages.push({ title: `${d.title} expires in 90 days`, body: `On ${d.expires_on}. Plenty of time; I'll check in again at 30 days.`, tag: 'exp-' + d.id, url: './#expiry' });
    }

    // Reminders due now (today, at or after their time; all-day ones with the morning run).
    for (const r of open.filter((t) => t.kind === 'reminder' && t.due_date === today)) {
      if (r.notified_on === today) continue;
      if (nowMin < (r.due_time ? toMin(String(r.due_time).slice(0, 5)) : morning)) continue;
      messages.push({ title: 'Reminder', body: r.title, tag: 'rm-' + r.id, url: './#tasks' });
      await db.from('tasks').update({ notified_on: today }).eq('id', r.id);
    }

    // Nudges (yes / not now). A meeting starting within 15 minutes is sent even in quiet hours.
    for (const m of todays) {
      const mins = (new Date(m.starts_at).getTime() - Date.now()) / 60000;
      if (m.join_url && mins > 0 && mins <= 15) nudge(`join-${m.id}`, { title: `${m.title} in ${Math.round(mins)} min`, body: 'Join now?', tag: 'join-' + m.id, yes: 'Join', open: m.join_url }, true);
    }
    if (nowMin >= morning) {
      if (overdue.length) nudge(`overdue-${today}`, { title: `${plural(overdue.length, 'thing')} overdue`, body: `${overdue.slice(0, 2).map((t) => t.title).join(', ')}${overdue.length > 2 ? '…' : ''}. Move to tomorrow?`, tag: 'overdue', yes: 'Move' });
      for (const d of docs ?? []) {
        const n = daysBetween(today, d.expires_on);
        if (n < 0 || n > 30 || hasTask(`renew ${d.title}`)) continue;
        nudge(`renew-${d.id}-${n <= 7 ? 7 : 30}`, { title: `${d.title} expires in ${plural(n, 'day')}`, body: 'Add a renewal task for this week?', tag: 'renew-' + d.id, yes: 'Add task' });
      }
      for (const f of (meetings ?? []).filter((x) => x.kind === 'flight')) {
        const h = (new Date(f.starts_at).getTime() - Date.now()) / 3600000;
        if (h > 3.5 && h <= 36 && !hasTask('leave for the airport')) {
          const leave = hhmm(new Date(new Date(f.starts_at).getTime() - 3 * 3600000).toISOString());
          nudge(`leave-${f.id}`, { title: `${f.title} at ${hhmm(f.starts_at)}`, body: `Remind you to leave for the airport at ${leave}?`, tag: 'leave-' + f.id, yes: 'Remind me' });
        }
      }
      for (const t of open.filter((x) => x.kind === 'reminder' && !x.pinned && x.due_date)) {
        const n = daysBetween(today, t.due_date);
        if (n >= 12 && n <= REVEAL_DAYS) nudge(`pin-${t.id}`, { title: 'Coming up in 2 weeks', body: `${t.title}. Pin it to the top?`, tag: 'pin-' + t.id, yes: 'Pin it' });
      }
    }

    // Evening wrap-up (optional).
    if (st?.evening_wrap && nowMin >= EVENING && !quiet && devices!.some((d) => d.last_evening_on !== today)) {
      const { count: doneToday } = await db.from('tasks').select('id', { count: 'exact', head: true }).eq('user_id', userId).gte('done_at', new Date(Date.now() - 18 * 3600000).toISOString());
      const tomorrow = addDays(today, 1);
      const first = (meetings ?? []).filter((m) => localDay(m.starts_at) === tomorrow && m.kind !== 'flight').sort((a, b) => a.starts_at.localeCompare(b.starts_at))[0];
      const left = open.filter((t) => t.due_date && t.due_date <= today).length;
      messages.push({ title: 'Your day, wrapped', body: `${doneToday ? `${plural(doneToday, 'thing')} done` : 'A quiet day'}${left ? `, ${left} still open` : ', all clear'}. Tomorrow: ${first ? `${first.title} at ${hhmm(first.starts_at)}` : 'no meetings'}.`, tag: 'evening', url: './#home' });
      await db.from('push_subscriptions').update({ last_evening_on: today }).eq('user_id', userId);
    }

    for (const m of messages) {
      if (m.nudge) await db.from('nudge_log').upsert({ user_id: userId, nudge_id: m.nudge, sent_on: today });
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
