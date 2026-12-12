import { useState } from 'react';
import { Plus, Pin, Trash2 } from 'lucide-react';
import { all, insert, remove, update, useStore } from '../lib/store';
import { Empty, Header, Sheet, Switch } from '../components/ui';
import type { Note } from '../lib/types';

export function Notes() {
  useStore();
  const [edit, setEdit] = useState<Partial<Note> | null>(null);
  const notes = [...all('notes')].sort((a, b) => Number(b.pinned) - Number(a.pinned) || (b.updated_at ?? b.created_at).localeCompare(a.updated_at ?? a.created_at));
  const save = async () => {
    if (!edit) return;
    const body = edit.body?.trim() ?? '';
    const title = edit.title?.trim() || body.split('\n')[0].slice(0, 60);
    if (!title && !body) { setEdit(null); return; }
    if (edit.id) await update('notes', edit.id, { title, body, pinned: !!edit.pinned });
    else await insert('notes', { title, body, pinned: !!edit.pinned });
    setEdit(null);
  };
  return (
    <div className="screen">
      <Header title="Notes" back="#more" right={<button className="round" aria-label="New note" onClick={() => setEdit({ pinned: false })}><Plus size={22} /></button>} />
      {notes.length ? <div className="stack">{notes.map((n) => (
        <button key={n.id} className="card tap" style={{ textAlign: 'left' }} onClick={() => setEdit(n)}>
          <div className="row"><div style={{ fontWeight: 600 }} className="grow">{n.title}</div>{n.pinned && <Pin size={15} className="muted" />}</div>
          {n.body && <div className="small muted" style={{ marginTop: 4, display: '-webkit-box', WebkitLineClamp: 3, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>{n.body}</div>}
        </button>
      ))}</div> : <div className="card"><Empty>No notes yet.</Empty></div>}
      <Sheet open={!!edit} onClose={save} title={edit?.id ? 'Note' : 'New note'}>
        {edit && <>
          <div className="field"><input placeholder="Title" value={edit.title ?? ''} onChange={(e) => setEdit({ ...edit, title: e.target.value })} /></div>
          <div className="field"><textarea autoFocus placeholder="Write…" style={{ minHeight: 180 }} value={edit.body ?? ''} onChange={(e) => setEdit({ ...edit, body: e.target.value })} /></div>
          <div className="toggle-row"><span>Pin</span><Switch on={!!edit.pinned} onChange={(v) => setEdit({ ...edit, pinned: v })} label="Pin" /></div>
          <div className="row">
            {edit.id && <button className="btn soft" aria-label="Delete" onClick={async () => { await remove('notes', edit.id!); setEdit(null); }}><Trash2 size={18} /></button>}
            <button className="btn primary grow" onClick={save}>Done</button>
          </div>
        </>}
      </Sheet>
    </div>
  );
}
