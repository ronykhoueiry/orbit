import { useState } from 'react';
import { Plus, Video, MapPin, CalendarPlus, Plane, Trash2 } from 'lucide-react';
import { all, insert, remove, update, useStore } from '../lib/store';
import { findJoinLink, joinLabel } from '../lib/links';
import { fmtDay, fmtTime } from '../lib/dates';
import { downloadICS } from '../lib/ics';
import { Empty, Header, Section, Sheet } from '../components/ui';
import type { Meeting } from '../lib/types';

export function Meetings() {
  useStore();
  const [edit, setEdit] = useState<Partial<Meeting> | null>(null);
  const now = Date.now();
  const list = all('meetings').filter((m) => new Date(m.ends_at ?? m.starts_at).getTime() > now - 3600000).sort((a, b) => a.starts_at.localeCompare(b.starts_at));
  const days = [...new Set(list.map((m) => m.starts_at.slice(0, 10)))];
  return (
    <div className="screen">
      <Header title="Meetings" back="#more" right={<button className="round" aria-label="New meeting" onClick={() => setEdit({ kind: 'meeting' })}><Plus size={22} /></button>} />
      {days.length ? days.map((d) => (
        <Section key={d} title={fmtDay(d)}>
          {list.filter((m) => m.starts_at.slice(0, 10) === d).map((m) => (
            <div key={m.id} className="row-item" onClick={() => setEdit(m)}>
              <div className="dot blue">{m.kind === 'flight' ? <Plane size={17} /> : <Video size={17} />}</div>
              <div className="main"><div className="t">{m.title}</div><div className="s">{fmtTime(m.starts_at)}{m.ends_at && `–${fmtTime(m.ends_at)}`}{m.location && <><MapPin size={12} />{m.location}</>}</div></div>
              {m.join_url && <a className="btn blue small" href={m.join_url} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()}>{joinLabel(m.join_url)}</a>}
            </div>
          ))}
        </Section>
      )) : <div className="card"><Empty>No meetings coming up.</Empty></div>}
      <p className="small muted" style={{ margin: '18px 4px' }}>Paste an invite into a meeting's notes and the join link is found automatically.</p>
      <MeetingSheet m={edit} onClose={() => setEdit(null)} />
    </div>
  );
}

const local = (iso?: string | null) => { if (!iso) return ''; const d = new Date(iso); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 16); };

function MeetingSheet({ m, onClose }: { m: Partial<Meeting> | null; onClose: () => void }) {
  const [f, setF] = useState<Partial<Meeting>>({});
  const [k, setK] = useState<string>();
  if (m && (m.id ?? 'new') !== k) { setK(m.id ?? 'new'); setF(m); }
  if (!m) { if (k) setK(undefined); return null; }
  const found = findJoinLink(f.notes) ?? findJoinLink(f.location);
  const save = async () => {
    if (!f.title || !f.starts_at) return;
    const row = { title: f.title, starts_at: new Date(f.starts_at).toISOString(), ends_at: f.ends_at ? new Date(f.ends_at).toISOString() : null, location: f.location || null, notes: f.notes || null, join_url: f.join_url || found || null, kind: f.kind ?? 'meeting' } as const;
    if (f.id) await update('meetings', f.id, row); else await insert('meetings', row);
    onClose();
  };
  return (
    <Sheet open onClose={onClose} title={f.id ? 'Meeting' : 'New meeting'}>
      <div className="field"><input placeholder="Title" value={f.title ?? ''} onChange={(e) => setF({ ...f, title: e.target.value })} /></div>
      <div className="grid2">
        <div className="field"><label>Starts</label><input type="datetime-local" value={local(f.starts_at)} onChange={(e) => setF({ ...f, starts_at: e.target.value })} /></div>
        <div className="field"><label>Ends</label><input type="datetime-local" value={local(f.ends_at)} onChange={(e) => setF({ ...f, ends_at: e.target.value })} /></div>
      </div>
      <div className="field"><label>Place</label><input value={f.location ?? ''} onChange={(e) => setF({ ...f, location: e.target.value })} /></div>
      <div className="field"><label>Notes or invite text</label><textarea value={f.notes ?? ''} onChange={(e) => setF({ ...f, notes: e.target.value })} /></div>
      <div className="field"><label>Join link</label><input placeholder={found ?? 'Found automatically from the invite'} value={f.join_url ?? ''} onChange={(e) => setF({ ...f, join_url: e.target.value })} /></div>
      {found && !f.join_url && <p className="small" style={{ color: 'var(--blue)', marginTop: -6 }}>Found a {joinLabel(found)} link.</p>}
      <div className="row">
        {f.id && <button className="btn soft" aria-label="Delete" onClick={async () => { await remove('meetings', f.id!); onClose(); }}><Trash2 size={18} /></button>}
        {f.id && <button className="btn soft" aria-label="Add to phone calendar" onClick={() => downloadICS(f as Meeting)}><CalendarPlus size={18} /></button>}
        <button className="btn primary grow" onClick={save}>Save</button>
      </div>
    </Sheet>
  );
}
