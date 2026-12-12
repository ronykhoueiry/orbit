import { useEffect, useState } from 'react';
import { Bell, Fingerprint, MessageSquareText, Moon, LogOut, RotateCcw, Copy } from 'lucide-react';
import { getSettings, resetDemo, saveSettings, useStore } from '../lib/store';
import { demoMode, supabase } from '../lib/supabase';
import { enablePush, pushReady, testNotification } from '../lib/notify';
import { forget, isEnrolled } from '../lib/vault';
import { summaryLine } from '../lib/summary';
import { all } from '../lib/store';
import { COUNTRY } from '../lib/country';
import { Header, Section, Switch, toast } from '../components/ui';
import type { Country } from '../lib/types';

export function Settings({ theme, setTheme }: { theme: string; setTheme: (t: string) => void }) {
  useStore();
  const s = getSettings();
  const [email, setEmail] = useState('');
  useEffect(() => { supabase?.auth.getUser().then(({ data }) => setEmail(data.user?.email ?? '')); }, []);
  const fnUrl = `${import.meta.env.VITE_SUPABASE_URL ?? 'https://YOUR-PROJECT.supabase.co'}/functions/v1/bank-sms`;

  return (
    <div className="screen">
      <Header title="Settings" back="#more" />
      {demoMode && <div className="banner">Demo mode — sample data on this device only. Connect Supabase to sync and sign in.</div>}
      <div className="card">
        <div className="field"><label>Your name</label><input value={s.name} onChange={(e) => saveSettings({ name: e.target.value })} /></div>
        <div className="grid2">
          <div className="field"><label>Home country</label><select value={s.home_country} onChange={(e) => saveSettings({ home_country: e.target.value as Country })}>{(['UAE', 'LB', 'KSA'] as Country[]).map((c) => <option key={c} value={c}>{COUNTRY[c].name}</option>)}</select></div>
          <div className="field"><label>Morning summary</label><input type="time" value={s.morning_time} onChange={(e) => saveSettings({ morning_time: e.target.value })} /></div>
        </div>
      </div>

      <Section title="Notifications">
        <div className="card">
          <div className="row"><Bell size={19} className="muted" /><div className="grow">Morning summary, reminders and expiry warnings</div></div>
          <div className="row" style={{ marginTop: 12 }}>
            <button className="btn primary small" disabled={!pushReady()} onClick={async () => { const r = await enablePush(); toast(r === 'on' ? 'Notifications on' : r === 'denied' ? 'Notifications blocked in browser settings' : 'Not available yet'); }}>Turn on</button>
            <button className="btn soft small" onClick={() => testNotification(summaryLine(all('tasks'), all('documents'), all('meetings')))}>Preview</button>
          </div>
          {!pushReady() && <p className="small muted" style={{ marginBottom: 0 }}>Push notifications start working once Onhand is connected to Supabase.</p>}
        </div>
      </Section>

      <Section title="Capture">
        <div className="card toggle-row" style={{ padding: '14px 16px' }}>
          <div><div>File automatically</div><div className="small muted">{s.auto_file === null ? 'Confirming each item for the first 2 weeks' : s.auto_file ? 'Claude files without asking' : 'Asking before filing'}</div></div>
          <Switch on={!!s.auto_file} onChange={(v) => saveSettings({ auto_file: v })} label="File automatically" />
        </div>
      </Section>

      <Section title="Bank texts (MacroDroid)">
        <div className="card small">
          <div className="row" style={{ marginBottom: 8 }}><MessageSquareText size={18} className="muted" /><b>Add card spending from bank SMS automatically</b></div>
          <ol style={{ paddingLeft: 18, margin: '0 0 10px' }}>
            <li>MacroDroid trigger: SMS received, from your bank(s).</li>
            <li>Action: HTTP Request, POST to the address below, body <code>{'{"text": "[sms_message]", "from": "[sms_number]"}'}</code>, content type JSON.</li>
            <li>Add a header <code>x-onhand-token</code> with your token.</li>
          </ol>
          <div className="field"><label>Address</label><input readOnly value={fnUrl} onFocus={(e) => e.target.select()} /></div>
          <div className="row">
            <input className="input grow" readOnly value={s.ingest_token ? '••••••••' + s.ingest_token.slice(-4) : 'Available after sign-in'} />
            <button className="btn soft small" disabled={!s.ingest_token} onClick={() => { navigator.clipboard?.writeText(s.ingest_token!); toast('Token copied'); }}><Copy size={16} />Copy</button>
          </div>
        </div>
      </Section>

      <Section title="Appearance & security">
        <div className="card">
          <div className="toggle-row"><span className="row"><Moon size={18} className="muted" />Dark mode</span><Switch on={theme === 'dark'} onChange={(v) => setTheme(v ? 'dark' : 'light')} label="Dark mode" /></div>
          <div className="toggle-row"><span className="row"><Fingerprint size={18} className="muted" />Docs unlock {isEnrolled() ? 'is set up' : 'not set up'}</span>
            {isEnrolled() && <button className="btn soft small" onClick={() => { forget(); toast('Unlock removed. Set it up again in Docs.'); }}>Reset</button>}</div>
        </div>
      </Section>

      <div className="spacer" />
      {supabase && <button className="btn soft block" onClick={() => supabase!.auth.signOut()}><LogOut size={18} />Sign out {email && `(${email})`}</button>}
      {demoMode && <button className="btn soft block" onClick={() => { resetDemo(); toast('Sample data restored'); }}><RotateCcw size={18} />Reset sample data</button>}
      <p className="small muted center" style={{ marginTop: 18 }}>Onhand 0.1</p>
    </div>
  );
}
