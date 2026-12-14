import { useEffect, useRef, useState } from 'react';
import { ArrowUp, Mic, Paperclip, ExternalLink, FileText, CheckCircle2, StickyNote, Video, Sparkles } from 'lucide-react';
import { askClaude, continueInClaude, isQuestion, lookup, type Turn } from '../lib/ask';
import { addFile } from '../lib/files';
import { startListening, voiceErrorText, voiceSupported } from '../lib/voice';
import { go, toast } from '../components/ui';

const KIND_ICON = { document: FileText, task: CheckCircle2, note: StickyNote, meeting: Video };

export function Ask({ pending, onPendingUsed, onCapture }: { pending: string | null; onPendingUsed: () => void; onCapture: (text: string) => void }) {
  const [turns, setTurns] = useState<Turn[]>(() => JSON.parse(sessionStorage.getItem('onhand:ask') || '[]'));
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [listening, setListening] = useState(false);
  const stop = useRef<() => void>();
  const fileInput = useRef<HTMLInputElement>(null);
  const end = useRef<HTMLDivElement>(null);

  useEffect(() => { sessionStorage.setItem('onhand:ask', JSON.stringify(turns.slice(-30))); end.current?.scrollIntoView({ behavior: 'smooth' }); }, [turns]);
  useEffect(() => { if (pending) { onPendingUsed(); void send(pending); } }, [pending]);

  async function send(q: string) {
    q = q.trim();
    if (!q) return;
    setText('');
    if (!isQuestion(q)) { onCapture(q); return; } // not a question: it's something to file
    const hits = lookup(q);
    // A short lookup with a single document match ("EID") opens it straight away.
    if (hits.length === 1 && hits[0].kind === 'document' && q.split(/\s+/).length <= 3) { go(hits[0].link); return; }
    const history = turns;
    setTurns([...history, { role: 'user', text: q }]);
    setBusy(true);
    const answer = await askClaude(history, q);
    setTurns((t) => [...t, { role: 'assistant', text: answer, hits: hits.length ? hits : undefined }]);
    setBusy(false);
  }

  const mic = () => {
    if (listening) { stop.current?.(); return; }
    setListening(true);
    stop.current = startListening((t, final) => { setText(t); if (final && t) void send(t); }, (err) => { setListening(false); const m = voiceErrorText(err); if (m) toast(m); });
  };

  const onFile = async (f?: File) => {
    if (!f) return;
    setTurns((t) => [...t, { role: 'user', text: `Attached: ${f.name}` }]);
    setBusy(true);
    const msg = await addFile(f).catch(() => 'Could not read that file.');
    setTurns((t) => [...t, { role: 'assistant', text: msg }]);
    setBusy(false);
  };

  return (
    <div className="screen">
      <div className="head">
        <h1>Ask</h1>
        {turns.length > 0 && <button className="btn ghost small" onClick={() => setTurns([])}>Clear</button>}
      </div>
      {turns.length === 0 && (
        <>
          <div className="card tint-green" style={{ marginBottom: 14 }}>
            <div className="row" style={{ alignItems: 'flex-start' }}>
              <Sparkles size={20} style={{ color: 'var(--green)', marginTop: 2 }} />
              <div className="small">Ask about anything in Orbit, or just say what to add. Claude only sees what's in this app. Hold the green button anywhere to speak.</div>
            </div>
          </div>
          <div className="suggest">
            {['EID', 'What do I have this week?', 'How much did I spend this month?', 'When does my passport expire?', 'Remind me to renew the car insurance on 1/2'].map((s) =>
              <button key={s} onClick={() => send(s)}>{s}</button>)}
          </div>
        </>
      )}
      <div className="chat" aria-live="polite">
        {turns.map((t, i) => (
          <div key={i} style={{ display: 'grid', gap: 6 }}>
            <div className={`bubble ${t.role}`}>{t.text}</div>
            {t.hits?.map((h) => {
              const Icon = KIND_ICON[h.kind];
              return <a key={h.id} href={h.link} className="row-item" style={{ maxWidth: '86%' }}><div className="dot amber"><Icon size={16} /></div><div className="main"><div className="t">{h.title}</div>{h.detail && <div className="s">{h.detail}</div>}</div></a>;
            })}
          </div>
        ))}
        {busy && <div className="bubble assistant muted">Thinking…</div>}
        <div ref={end} />
      </div>
      {turns.length > 1 && (
        <a className="btn soft small" style={{ marginBottom: 12 }} href={continueInClaude(turns)} target="_blank" rel="noreferrer"><ExternalLink size={16} />Continue in Claude Duet</a>
      )}
      <div className="composer">
        <input placeholder={listening ? 'Listening…' : 'Ask or add something'} value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && send(text)} aria-label="Ask or add" />
        <button className="round soft" aria-label="Attach a file" onClick={() => fileInput.current?.click()}><Paperclip size={18} /></button>
        <input ref={fileInput} type="file" hidden accept="application/pdf,image/*" onChange={(e) => onFile(e.target.files?.[0])} />
        {text.trim()
          ? <button className="round" aria-label="Send" onClick={() => send(text)}><ArrowUp size={20} /></button>
          : voiceSupported && <button className={`round ${listening ? '' : 'soft'}`} aria-label={listening ? 'Stop' : 'Speak'} onClick={mic}><Mic size={18} /></button>}
      </div>
    </div>
  );
}
