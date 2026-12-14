import { useEffect, useRef, useState } from 'react';
import { Fingerprint, Plus, FileText, Link2, Upload, Copy, ExternalLink, Trash2, Lock, IdCard, GraduationCap, Image, Plane, BookUser } from 'lucide-react';
import { all, getSettings, insert, remove, update, useStore } from '../lib/store';
import { biometricsAvailable, enroll, isEnrolled, isUnlocked, lock, unlock } from '../lib/vault';
import { TAB_LABEL, tabFromFileName } from '../lib/country';
import { daysUntil, fmtDay } from '../lib/dates';
import { addFile, openFile } from '../lib/files';
import { demoMode } from '../lib/supabase';
import { Empty, Header, Sheet, go, toast } from '../components/ui';
import type { Country, Doc, DocTab } from '../lib/types';

const TABS: DocTab[] = ['UAE', 'KSA', 'LB', 'Personal'];
const CAT_ICON: Record<string, typeof FileText> = { emirates_id: IdCard, residency: BookUser, passport: BookUser, degree: GraduationCap, photo: Image, ticket: Plane };

export function expiryChip(iso?: string | null) {
  if (!iso) return null;
  const d = daysUntil(iso);
  const tone = d <= 7 ? 'red' : d <= 90 ? 'amber' : '';
  return <span className={`chip ${tone}`}>{d < 0 ? 'Expired' : d <= 90 ? `${d} days left` : `Exp. ${fmtDay(iso)}`}</span>;
}

export function Docs({ country, docId }: { country: Country; docId?: string }) {
  useStore();
  const [open, setOpen] = useState(isUnlocked());
  const [canBio, setCanBio] = useState<boolean | null>(null);
  const [tab, setTab] = useState<DocTab>(country);
  const [adding, setAdding] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => { biometricsAvailable().then(setCanBio); }, []);
  useEffect(() => { const d = docId && all('documents').find((x) => x.id === docId); if (d) setTab(d.tab); }, [docId]);

  const tryUnlock = async () => {
    if (!canBio) { setOpen(true); return; } // no fingerprint hardware (e.g. desktop): signed-in session is the lock
    setBusy(true); setErr(null);
    try {
      const ok = isEnrolled() ? await unlock() : await enroll(getSettings().name);
      if (ok) setOpen(true); else setErr('Not unlocked. Try again.');
    } catch (e) {
      // The phone refused (no screen lock set, passkeys off, or cancelled): say so instead of doing nothing.
      const name = (e as Error)?.name ?? 'Error';
      setErr(name === 'NotAllowedError' ? 'Cancelled or timed out. Try again.' : `Your phone could not set up the lock (${name}). Check that a screen lock and fingerprint are set in Android settings.`);
    } finally { setBusy(false); }
  };
  useEffect(() => { if (!open && canBio !== null && isEnrolled()) void tryUnlock(); }, [canBio]);

  if (!open) {
    return (
      <div className="screen">
        <div className="vault-lock">
          <div className="ring"><Fingerprint size={44} strokeWidth={1.6} /></div>
          <h1 style={{ margin: '0 0 6px', fontSize: 24 }}>Documents</h1>
          <p className="muted" style={{ margin: '0 0 24px' }}>{canBio === false ? 'Fingerprint or face unlock is not available on this device.' : isEnrolled() ? 'Unlock with your fingerprint or face.' : 'Set up fingerprint or face unlock to protect your documents.'}</p>
          <button className="btn primary" disabled={busy} onClick={tryUnlock}><Fingerprint size={18} />{busy ? 'Waiting for your phone…' : canBio === false ? 'Open' : isEnrolled() ? 'Unlock' : 'Set up unlock'}</button>
          {err && <p className="small" style={{ color: 'var(--red)', margin: '16px 0 0' }}>{err}</p>}
          {err && !isEnrolled() && <button className="btn ghost small" style={{ marginTop: 10 }} onClick={() => setOpen(true)}>Open without a lock for now</button>}
        </div>
      </div>
    );
  }

  const docs = all('documents').filter((d) => d.tab === tab).sort((a, b) => (a.expires_on ?? '9999').localeCompare(b.expires_on ?? '9999'));
  const current = docId ? all('documents').find((d) => d.id === docId) : undefined;

  return (
    <div className="screen">
      <Header title="Documents" right={<>
        <button className="icon-btn" aria-label="Lock" onClick={() => { lock(); setOpen(false); }}><Lock size={20} /></button>
        <button className="round" aria-label="Add document" onClick={() => setAdding(true)}><Plus size={22} /></button>
      </>} />
      <div className="tabs" role="tablist">
        {TABS.map((t) => <button key={t} role="tab" aria-selected={tab === t} className={tab === t ? 'on' : ''} onClick={() => setTab(t)}>{TAB_LABEL[t]}</button>)}
      </div>
      {docs.length ? docs.map((d) => {
        const Icon = CAT_ICON[d.category ?? ''] ?? FileText;
        return (
          <a key={d.id} href={'#docs/' + d.id} className="row-item">
            <div className="dot amber"><Icon size={18} /></div>
            <div className="main"><div className="t">{d.title}</div><div className="s">{d.file_name ?? (d.onedrive_url ? 'OneDrive' : 'No file')}</div></div>
            {expiryChip(d.expires_on)}
          </a>
        );
      }) : <div className="card"><Empty>No {TAB_LABEL[tab]} documents yet.<br />Name files with the country (e.g. “UAE - Emirates ID.pdf”) and they land in the right tab.</Empty></div>}

      <AddDocSheet open={adding} tab={tab} onClose={() => setAdding(false)} />
      {current && <DocSheet key={current.id} doc={current} onClose={() => go('#docs')} />}
    </div>
  );
}

function AddDocSheet({ open, tab, onClose }: { open: boolean; tab: DocTab; onClose: () => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [link, setLink] = useState({ title: '', url: '' });

  const onFiles = async (files: FileList | null) => {
    if (!files?.length) return;
    setBusy(true);
    try {
      for (const f of Array.from(files)) toast(await addFile(f));
    } catch (e) { toast('Upload failed'); console.error(e); }
    setBusy(false); onClose();
  };
  const addLink = async () => {
    if (!link.url) return;
    const title = link.title || 'OneDrive document';
    await insert('documents', { title, tab: tabFromFileName(title) === 'Personal' ? tab : tabFromFileName(title), onedrive_url: link.url, aliases: [] });
    setLink({ title: '', url: '' }); onClose();
  };

  return (
    <Sheet open={open} onClose={onClose} title="Add a document">
      <button className="card tap row" style={{ width: '100%', textAlign: 'left' }} onClick={() => input.current?.click()} disabled={busy}>
        <div className="dot green"><Upload size={18} /></div>
        <div className="grow"><div style={{ fontWeight: 600 }}>{busy ? 'Reading…' : 'Upload a file'}</div><div className="small muted">PDF or photo. Claude reads the expiry date. Plane tickets go to your calendar.</div></div>
      </button>
      <input ref={input} type="file" accept="application/pdf,image/*" multiple hidden onChange={(e) => onFiles(e.target.files)} />
      {demoMode && <p className="small muted">Demo mode: files are not stored yet. Uploads start working once Supabase is connected.</p>}
      <div className="section-title"><h2>Or link from OneDrive</h2></div>
      <div className="field"><input placeholder="Name, e.g. UAE - Tenancy contract" value={link.title} onChange={(e) => setLink({ ...link, title: e.target.value })} /></div>
      <div className="field"><input placeholder="OneDrive share link" inputMode="url" value={link.url} onChange={(e) => setLink({ ...link, url: e.target.value })} /></div>
      <button className="btn soft block" onClick={addLink}><Link2 size={18} />Add link</button>
    </Sheet>
  );
}

function DocSheet({ doc, onClose }: { doc: Doc; onClose: () => void }) {
  const [f, setF] = useState(doc);
  const set = (p: Partial<Doc>) => setF({ ...f, ...p });
  const save = async () => { await update('documents', doc.id, { title: f.title, tab: f.tab, doc_number: f.doc_number, expires_on: f.expires_on || null, aliases: f.aliases }); onClose(); };
  return (
    <Sheet open onClose={onClose} title={doc.title}>
      <div className="row" style={{ marginBottom: 14 }}>
        {(doc.file_path || doc.onedrive_url) && <button className="btn primary grow" onClick={() => openFile(doc)}><ExternalLink size={18} />Open</button>}
        {doc.doc_number && <button className="btn soft grow" onClick={() => { navigator.clipboard?.writeText(doc.doc_number!); toast('Number copied'); }}><Copy size={18} />Copy number</button>}
      </div>
      {!doc.file_path && !doc.onedrive_url && <p className="small muted">No file attached yet.</p>}
      <div className="field"><label>Name</label><input value={f.title} onChange={(e) => set({ title: e.target.value })} /></div>
      <div className="grid2">
        <div className="field"><label>Tab</label><select value={f.tab} onChange={(e) => set({ tab: e.target.value as DocTab })}>{TABS.map((t) => <option key={t} value={t}>{TAB_LABEL[t]}</option>)}</select></div>
        <div className="field"><label>Expires</label><input type="date" value={f.expires_on ?? ''} onChange={(e) => set({ expires_on: e.target.value })} /></div>
      </div>
      <div className="field"><label>Number</label><input value={f.doc_number ?? ''} onChange={(e) => set({ doc_number: e.target.value })} /></div>
      <div className="field"><label>Voice names</label><input placeholder="e.g. EID, emirates id" value={f.aliases.join(', ')} onChange={(e) => set({ aliases: e.target.value.split(',').map((x) => x.trim().toLowerCase()).filter(Boolean) })} /></div>
      {f.expires_on && <p className="small muted">Expiry watch reminds you 90, 30 and 7 days before.</p>}
      <div className="row">
        <button className="btn soft" aria-label="Delete" onClick={async () => { await remove('documents', doc.id); onClose(); }}><Trash2 size={18} /></button>
        <button className="btn primary grow" onClick={save}>Save</button>
      </div>
    </Sheet>
  );
}
