import { useState } from 'react';
import { Plus, EyeOff, Trash2 } from 'lucide-react';
import { all, insert, remove, update, useStore } from '../lib/store';
import { bucketOf, fmtDay, REVEAL_DAYS, type TaskBucket } from '../lib/dates';
import { Empty, Header, Section, Sheet, Switch } from '../components/ui';
import { TaskRow } from './Home';
import type { Repeat, Task } from '../lib/types';

const ORDER: [TaskBucket, string][] = [['overdue', 'Overdue'], ['today', 'Today'], ['upcoming', 'Next 2 weeks'], ['someday', 'Anytime']];

export function Tasks() {
  useStore();
  const [edit, setEdit] = useState<Partial<Task> | null>(null);
  const [showLater, setShowLater] = useState(false);
  const [showDone, setShowDone] = useState(false);
  const tasks = all('tasks');
  const by = (b: TaskBucket) => tasks.filter((t) => bucketOf(t) === b)
    .sort((a, b2) => Number(b2.pinned) - Number(a.pinned) || (a.due_date ?? '').localeCompare(b2.due_date ?? '') || (a.due_time ?? '99').localeCompare(b2.due_time ?? '99'));
  const later = by('hidden');
  const done = by('done').sort((a, b) => (b.done_at ?? '').localeCompare(a.done_at ?? '')).slice(0, 20);
  const open = (t: Partial<Task>) => setEdit(t);

  return (
    <div className="screen">
      <Header title="Tasks" right={<button className="round" aria-label="New task" onClick={() => open({ kind: 'task', repeat: 'none', pinned: false, shared_with: [] })}><Plus size={22} /></button>} />
      {ORDER.map(([b, label]) => {
        const list = by(b);
        if (!list.length) return null;
        return (
          <Section key={b} title={label}>
            {list.map((t) => <TaskRow key={t.id} t={t} onOpen={() => open(t)} />)}
          </Section>
        );
      })}
      {ORDER.every(([b]) => !by(b).length) && <div className="card"><Empty>You're all caught up.</Empty></div>}

      {later.length > 0 && (
        <Section title="Later" action={<button onClick={() => setShowLater(!showLater)}>{showLater ? 'Hide' : `Show ${later.length}`}</button>}>
          {!showLater
            ? <div className="card row small muted" style={{ padding: 14 }}><EyeOff size={16} />{later.length} long-term {later.length === 1 ? 'reminder stays' : 'reminders stay'} out of sight until {REVEAL_DAYS} days before due.</div>
            : later.map((t) => <TaskRow key={t.id} t={{ ...t, title: `${t.title} · ${fmtDay(t.due_date!)}` }} onOpen={() => open(t)} />)}
        </Section>
      )}
      {done.length > 0 && (
        <Section title="Done" action={<button onClick={() => setShowDone(!showDone)}>{showDone ? 'Hide' : 'Show'}</button>}>
          {showDone && done.map((t) => <TaskRow key={t.id} t={t} />)}
        </Section>
      )}
      <TaskSheet task={edit} onClose={() => setEdit(null)} />
    </div>
  );
}

const REPEATS: Repeat[] = ['none', 'daily', 'weekly', 'monthly', 'yearly'];

export function TaskSheet({ task, onClose }: { task: Partial<Task> | null; onClose: () => void }) {
  const [f, setF] = useState<Partial<Task>>({});
  const [key, setKey] = useState<string | undefined>();
  if (task && (task.id ?? 'new') !== key) { setKey(task.id ?? 'new'); setF(task); }
  if (!task) { if (key) setKey(undefined); return null; }
  const set = (p: Partial<Task>) => setF({ ...f, ...p });

  const save = async () => {
    if (!f.title?.trim()) return;
    const row = {
      title: f.title.trim(), notes: f.notes ?? null, kind: f.kind ?? 'task', due_date: f.due_date || null, due_time: f.due_time || null,
      repeat: f.repeat ?? 'none', pinned: !!f.pinned, shared_with: f.shared_with ?? [], source: f.source ?? 'manual',
    } as const;
    if (f.id) await update('tasks', f.id, row); else await insert('tasks', { ...row, done_at: null });
    onClose();
  };

  return (
    <Sheet open onClose={onClose} title={f.id ? 'Edit' : 'New task'}>
      <div className="tabs">
        <button className={f.kind !== 'reminder' ? 'on' : ''} onClick={() => set({ kind: 'task' })}>Task</button>
        <button className={f.kind === 'reminder' ? 'on' : ''} onClick={() => set({ kind: 'reminder' })}>Reminder</button>
      </div>
      <div className="field"><input autoFocus placeholder="What needs doing?" value={f.title ?? ''} onChange={(e) => set({ title: e.target.value })} onKeyDown={(e) => e.key === 'Enter' && save()} /></div>
      <div className="grid2">
        <div className="field"><label>Date</label><input type="date" value={f.due_date ?? ''} onChange={(e) => set({ due_date: e.target.value })} /></div>
        <div className="field"><label>Time</label><input type="time" value={f.due_time ?? ''} onChange={(e) => set({ due_time: e.target.value })} /></div>
      </div>
      <div className="field"><label>Repeat</label>
        <select value={f.repeat ?? 'none'} onChange={(e) => set({ repeat: e.target.value as Repeat })}>
          {REPEATS.map((r) => <option key={r} value={r}>{r === 'none' ? 'Does not repeat' : r[0].toUpperCase() + r.slice(1)}</option>)}
        </select>
      </div>
      <div className="field"><label>Shared with</label><input placeholder="Names, separated by commas" value={(f.shared_with ?? []).join(', ')} onChange={(e) => set({ shared_with: e.target.value.split(',').map((x) => x.trim()).filter(Boolean) })} /></div>
      <div className="toggle-row"><span>Pin to top</span><Switch on={!!f.pinned} onChange={(v) => set({ pinned: v })} label="Pin to top" /></div>
      {f.kind === 'reminder' && f.due_date && <p className="small muted">Long-term reminders stay hidden until 2 weeks before the date, then stay on Home until done. You'll get a notification on the day.</p>}
      <div className="row" style={{ marginTop: 10 }}>
        {f.id && <button className="btn soft" aria-label="Delete" onClick={async () => { await remove('tasks', f.id!); onClose(); }}><Trash2 size={18} /></button>}
        <button className="btn primary grow" onClick={save}>Save</button>
      </div>
    </Sheet>
  );
}
