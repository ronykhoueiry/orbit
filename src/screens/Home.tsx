import { useState } from 'react';
import { Video, MapPin, CalendarDays, Plane, AlertTriangle, Bell, ChevronRight, Pin, Repeat, Users, CheckCircle2, Sun, Sparkles } from 'lucide-react';
import { all, getSettings, update, useStore } from '../lib/store';
import { dueToday, headsUp, nextMeeting, summaryLine } from '../lib/summary';
import { fmtIn, fmtTime, greeting, nextDue } from '../lib/dates';
import { joinLabel } from '../lib/links';
import { COUNTRY } from '../lib/country';
import { Check, Empty, Section, toast } from '../components/ui';
import { answerNudge, dailyPlan, nudges } from '../lib/nudges';
import type { Country, Task } from '../lib/types';

export function completeTask(t: Task) {
  if (t.done_at) { void update('tasks', t.id, { done_at: null }); return; }
  const next = t.due_date && t.repeat !== 'none' ? nextDue(t.due_date, t.repeat) : null;
  if (next) { void update('tasks', t.id, { due_date: next }); toast(`Done. Next one ${next}`); }
  else void update('tasks', t.id, { done_at: new Date().toISOString() });
}

export function TaskRow({ t, onOpen }: { t: Task; onOpen?: () => void }) {
  return (
    <div className={`row-item ${t.done_at ? 'done' : ''}`} onClick={onOpen} style={onOpen ? { cursor: 'pointer' } : undefined}>
      <Check on={!!t.done_at} onClick={() => completeTask(t)} reminder={t.kind === 'reminder'} />
      <div className="main">
        <div className="t">{t.title}</div>
        {(t.due_time || t.repeat !== 'none' || t.shared_with.length > 0 || t.kind === 'reminder') && (
          <div className="s">
            {t.kind === 'reminder' && <span className="row" style={{ gap: 3 }}><Bell size={13} />Reminder</span>}
            {t.due_time && <span>{fmtTime(t.due_time)}</span>}
            {t.repeat !== 'none' && <span className="row" style={{ gap: 3 }}><Repeat size={13} />{t.repeat}</span>}
            {t.shared_with.length > 0 && <span className="row" style={{ gap: 3 }}><Users size={13} />{t.shared_with.join(', ')}</span>}
          </div>
        )}
      </div>
      {t.pinned && <Pin size={16} className="muted" />}
    </div>
  );
}

export function Home({ country }: { country: Country }) {
  useStore();
  const now = new Date();
  const tasks = all('tasks'), docs = all('documents'), meetings = all('meetings');
  const s = getSettings();
  const next = nextMeeting(meetings, now);
  const due = dueToday(tasks, now);
  const heads = headsUp(tasks, docs, meetings, now);
  const away = country !== s.home_country;
  const plan = dailyPlan(now);
  const [, redraw] = useState(0);
  const asks = nudges(now).slice(0, 2);
  const answer = async (id: string, yes: boolean, run: () => Promise<string>) => {
    answerNudge(id);
    if (yes) toast(await run());
    redraw((n) => n + 1);
  };
  const PLAN_ICON = { meeting: Video, task: CheckCircle2, flight: Plane, free: Sun };

  return (
    <div className="screen">
      <div className="hello">
        <div className="date">
          <CalendarDays size={15} />
          {now.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}
          {away && <span className="chip blue" style={{ marginLeft: 4 }}><Plane size={12} />{COUNTRY[country].name}</span>}
        </div>
        <h1>{greeting(now)}, {s.name}</h1>
        <p>{summaryLine(tasks, docs, meetings, now)[0].toUpperCase() + summaryLine(tasks, docs, meetings, now).slice(1)}</p>
      </div>

      {asks.map((n) => (
        <div key={n.id} className={`card nudge tint-${n.tone}`}>
          <div className="row" style={{ alignItems: 'flex-start' }}>
            <Sparkles size={18} style={{ color: `var(--${n.tone === 'red' ? 'red' : n.tone})`, marginTop: 2, flexShrink: 0 }} />
            <div className="grow">{n.text}</div>
          </div>
          <div className="row" style={{ justifyContent: 'flex-end', marginTop: 10 }}>
            <button className="btn ghost small" onClick={() => answer(n.id, false, n.run)}>Not now</button>
            <button className="btn primary small" onClick={() => answer(n.id, true, n.run)}>{n.yes}</button>
          </div>
        </div>
      ))}

      <Section title="Your day" action={<a href="#ask">Ask your PA</a>}>
        <div className="card plan">
          {plan.lines.map((l, i) => { const I = PLAN_ICON[l.kind]; return (
            <a key={i} href={l.link} className="plan-line"><I size={16} className={l.kind === 'meeting' || l.kind === 'flight' ? 'blue' : 'green'} /><span className="time">{l.time ?? ''}</span><span className="grow">{l.text}</span></a>
          ); })}
          {plan.tip && <div className="plan-tip small"><Sparkles size={14} />{plan.tip}</div>}
        </div>
      </Section>

      <Section title="Next meeting" action={<a href="#meetings">All</a>}>
        {next ? (
          <div className="card tint-blue meeting-card">
            <div className="when"><Video size={15} />{fmtTime(next.starts_at)} · {fmtIn(next.starts_at, now)}</div>
            <div className="title">{next.title}</div>
            <div className="row">
              {next.join_url
                ? <a className="btn blue" href={next.join_url} target="_blank" rel="noreferrer"><Video size={18} />Join {joinLabel(next.join_url)}</a>
                : next.location ? <span className="muted row" style={{ gap: 4 }}><MapPin size={15} />{next.location}</span> : <span className="muted small">No join link</span>}
            </div>
          </div>
        ) : <div className="card"><Empty>No more meetings today.</Empty></div>}
      </Section>

      <Section title="Due today" action={<a href="#tasks">Tasks</a>}>
        {due.length ? due.slice(0, 6).map((t) => <TaskRow key={t.id} t={t} />) : <div className="card"><Empty>Nothing due. Enjoy the day.</Empty></div>}
        {due.length > 6 && <a href="#tasks" className="small muted" style={{ display: 'block', padding: '10px 4px' }}>+{due.length - 6} more</a>}
      </Section>

      <Section title="Heads up">
        {heads.length ? (
          <div className="stack">
            {heads.slice(0, 5).map((h) => (
              <a key={h.id} href={h.link} className={`card tap tint-${h.tone}`} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: 14 }}>
                <div className={`dot ${h.tone}`} style={{ background: 'var(--surface)' }}>
                  {h.tone === 'blue' ? <Plane size={18} /> : h.tone === 'green' ? <Bell size={18} /> : <AlertTriangle size={18} />}
                </div>
                <div className="grow"><div style={{ fontWeight: 580 }}>{h.title}</div><div className="small muted">{h.detail}</div></div>
                <ChevronRight size={18} className="muted" />
              </a>
            ))}
          </div>
        ) : <div className="card"><Empty>All clear.</Empty></div>}
      </Section>
    </div>
  );
}
