import { ReactNode, useEffect, useState } from 'react';
import { ChevronLeft, Check as CheckIcon } from 'lucide-react';

/* ---------- hash routing ---------- */
export function useRoute(): string[] {
  const read = () => (location.hash.replace(/^#\/?/, '') || 'home').split('/');
  const [r, setR] = useState(read);
  useEffect(() => { const on = () => { setR(read()); window.scrollTo(0, 0); }; addEventListener('hashchange', on); return () => removeEventListener('hashchange', on); }, []);
  return r;
}
export const go = (path: string) => { location.hash = path.startsWith('#') ? path : '#' + path; };

/* ---------- toast ---------- */
let showToast: (m: string) => void = () => {};
export const toast = (m: string) => showToast(m);
export function Toaster() {
  const [msg, setMsg] = useState<string | null>(null);
  useEffect(() => {
    let t: number;
    showToast = (m) => { setMsg(m); clearTimeout(t); t = window.setTimeout(() => setMsg(null), 3200); };
  }, []);
  return msg ? <div className="toast" role="status">{msg}</div> : null;
}

/* ---------- layout ---------- */
export function Header({ title, back, right }: { title: string; back?: string; right?: ReactNode }) {
  return (
    <div className="head">
      {back && <a className="back" href={back} aria-label="Back"><ChevronLeft size={20} /></a>}
      <h1>{title}</h1>
      {right}
    </div>
  );
}

export function Section({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section>
      <div className="section-title"><h2>{title}</h2>{action}</div>
      {children}
    </section>
  );
}

export function Sheet({ open, onClose, title, children }: { open: boolean; onClose: () => void; title?: string; children: ReactNode }) {
  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    addEventListener('keydown', k); return () => removeEventListener('keydown', k);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <>
      <div className="scrim" onClick={onClose} />
      <div className="sheet" role="dialog" aria-modal="true" aria-label={title}>
        <div className="grab" />
        {title && <h2>{title}</h2>}
        {children}
      </div>
    </>
  );
}

export function Check({ on, onClick, reminder }: { on: boolean; onClick: () => void; reminder?: boolean }) {
  return (
    <button className={`check ${on ? 'on' : ''} ${reminder ? 'reminder' : ''}`} onClick={(e) => { e.stopPropagation(); onClick(); }} aria-label={on ? 'Mark not done' : 'Mark done'} aria-pressed={on}>
      <CheckIcon size={15} strokeWidth={3} />
    </button>
  );
}

export function Switch({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return <button className={`switch ${on ? 'on' : ''}`} role="switch" aria-checked={on} aria-label={label} onClick={() => onChange(!on)} />;
}

export function Empty({ children }: { children: ReactNode }) { return <div className="empty">{children}</div>; }
