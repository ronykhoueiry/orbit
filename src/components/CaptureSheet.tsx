import { useEffect, useState } from 'react';
import { CheckCircle2, Bell, Wallet, StickyNote, Video, FileText, X } from 'lucide-react';
import { Sheet, toast } from './ui';
import { captureMode, describe, file, sortCapture } from '../lib/capture';
import { getSettings, saveSettings } from '../lib/store';
import type { Captured, Country } from '../lib/types';

const ICON = { task: CheckCircle2, reminder: Bell, expense: Wallet, note: StickyNote, meeting: Video, document: FileText };
const TONE = { task: 'green', reminder: 'green', expense: 'violet', note: 'grey', meeting: 'blue', document: 'amber' } as const;
const TYPES: Captured['type'][] = ['task', 'reminder', 'expense', 'note', 'meeting'];

/** Sorts a captured line, then confirms (first 2 weeks), asks once, or files automatically. */
export function CaptureSheet({ text, country, onDone }: { text: string | null; country: Country; onDone: () => void }) {
  const [items, setItems] = useState<Captured[] | null>(null);
  const [askOnce, setAskOnce] = useState(false);

  useEffect(() => {
    if (!text) { setItems(null); return; }
    let live = true;
    sortCapture(text, country).then(async (found) => {
      if (!live) return;
      const mode = captureMode(getSettings());
      if (mode === 'auto') {
        const where = await Promise.all(found.map((i) => file(i, country)));
        toast(`Added to ${[...new Set(where)].join(' & ')}`);
        onDone();
      } else {
        setItems(found);
        setAskOnce(mode === 'ask-once');
      }
    });
    return () => { live = false; };
  }, [text]);

  if (!text) return null;

  const confirm = async () => {
    if (!items) return;
    const where = await Promise.all(items.map((i) => file(i, country)));
    toast(`Added to ${[...new Set(where)].join(' & ')}`);
    onDone();
  };

  const retype = (idx: number, type: Captured['type']) => {
    setItems((list) => list!.map((it, i) => {
      if (i !== idx) return it;
      switch (type) {
        case 'task': case 'reminder': return { type, title: it.type === 'task' || it.type === 'reminder' ? it.title : text, due_date: (it as any).due_date ?? null, due_time: (it as any).due_time ?? null, repeat: 'none' };
        case 'expense': return { type, amount: Number(text.match(/\d+(?:\.\d+)?/)?.[0] ?? 0), currency: country === 'LB' ? 'USD' : 'AED', merchant: null, country };
        case 'note': return { type, title: text.slice(0, 60), body: text };
        case 'meeting': return { type, title: text, starts_at: new Date().toISOString(), join_url: null };
        default: return it;
      }
    }));
  };

  return (
    <Sheet open onClose={onDone} title={items ? 'File this?' : 'Sorting…'}>
      <p className="muted small" style={{ marginTop: -8 }}>“{text}”</p>
      {!items && <div className="card"><div className="muted">Working out where this goes…</div></div>}
      {items?.map((it, i) => {
        const d = describe(it);
        const Icon = ICON[it.type];
        return (
          <div className="card" key={i}>
            <div className="row">
              <div className={`dot ${TONE[it.type]}`}><Icon size={18} /></div>
              <div className="grow" style={{ minWidth: 0 }}>
                <div style={{ fontWeight: 600 }}>{d.title}</div>
                <div className="muted small">{d.detail}</div>
              </div>
              {items.length > 1 && <button className="icon-btn" aria-label="Remove" onClick={() => setItems(items.filter((_, j) => j !== i))}><X size={18} /></button>}
            </div>
            <div className="row wrap" style={{ marginTop: 12, gap: 6 }}>
              {TYPES.map((t) => <button key={t} className={`chip ${it.type === t ? 'green' : ''}`} style={{ padding: '6px 12px' }} onClick={() => retype(i, t)}>{t[0].toUpperCase() + t.slice(1)}</button>)}
            </div>
          </div>
        );
      })}
      {items && (
        <>
          {askOnce && (
            <div className="card tint-green" style={{ marginTop: 12 }}>
              <div style={{ fontWeight: 600, marginBottom: 4 }}>Two weeks in. File automatically from now on?</div>
              <div className="small muted" style={{ marginBottom: 10 }}>You can change this any time in Settings.</div>
              <div className="row">
                <button className="btn primary small" onClick={async () => { await saveSettings({ auto_file: true }); setAskOnce(false); toast('Onhand will file automatically'); }}>Yes, for good</button>
                <button className="btn soft small" onClick={async () => { await saveSettings({ auto_file: false }); setAskOnce(false); }}>Keep asking</button>
              </div>
            </div>
          )}
          <div className="row" style={{ marginTop: 16 }}>
            <button className="btn soft grow" onClick={onDone}>Discard</button>
            <button className="btn primary grow" onClick={confirm} disabled={!items.length}>Add</button>
          </div>
        </>
      )}
    </Sheet>
  );
}
