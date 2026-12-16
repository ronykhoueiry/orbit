import { useEffect, useState } from 'react';
import { Bell, Fingerprint, Moon, LogOut, RotateCcw } from 'lucide-react';
import { getSettings, resetDemo, saveSettings, useStore } from '../lib/store';
import { demoMode, supabase } from '../lib/supabase';
import { enablePush, pushReady, testNotification } from '../lib/notify';
import { forget, isEnrolled } from '../lib/vault';
import { dailyPlan } from '../lib/nudges';
import { COUNTRY } from '../lib/country';
import { Header, Section, Switch, toast } from '../components/ui';
import type { Country } from '../lib/types';

export function Settings({ theme, setTheme }: { theme: string; setTheme: (t: string) => void }) {
  useStore();
  const s = getSettings();
  const [email, setEmail] = useState('');
  useEffect(() => { supabase?.auth.getUser().then(({ data }) => setEmail(data.user?.email ?? '')); }, []);

  return (
    <div className="screen">
      <Header title="Settings" back="#more" />
      {demoMode && <div className="banner">Demo mode — sample data on this device only. Connect Supabase to sync and sign in.</div>}
      <div className="card">
        <div className="field"><label>Your name</label><input value={s.name} onChange={(e) => saveSettings({ name: e.target.value })} /></div>
        <div className="grid2">
          <div className="field"><label>Home country</label><select value={s.home_country} onChange={(e) => saveSettings({ home_country: e.target.value as Country })}>{(['UAE', 'LB', 'KSA'] as Country[]).map((c) => <option key={c} value={c}>{COUNTRY[c].name}</option>)}</select></div>
          <div className="field"><label>Morning plan at</label><input type="time" value={s.morning_time} onChange={(e) => saveSettings({ morning_time: e.target.value })} /></div>
        </div>
      </div>

      <Section title="Notifications">
        <div className="card">
          <div className="row"><Bell size={19} className="muted" /><div className="grow">Your morning plan, reminders, and a few yes/no nudges from your PA (at most 3 a day, none between 10 pm and 7 am)</div></div>
          <div className="row" style={{ marginTop: 12 }}>
            <button className="btn primary small" disabled={!pushReady()} onClick={async () => { const r = await enablePush(); toast(r === 'on' ? 'Notifications on' : r === 'denied' ? 'Notifications blocked in browser settings' : 'Not available yet'); }}>Turn on</button>
            <button className="btn soft small" onClick={() => { const p = dailyPlan(); testNotification(p.lines.map((l) => (l.time ? l.time + ' ' : '') + l.text).join(' · ') + (p.tip ? ' ' + p.tip : '')); }}>Preview</button>
          </div>
          <div className="toggle-row" style={{ marginTop: 10 }}><span>Evening wrap-up at 8 pm</span><Switch on={!!s.evening_wrap} onChange={(v) => saveSettings({ evening_wrap: v })} label="Evening wrap-up" /></div>
          {!pushReady() && <p className="small muted" style={{ marginBottom: 0 }}>Push notifications start working once On It is connected to Supabase.</p>}
        </div>
      </Section>

      <Section title="Capture">
        <div className="card toggle-row" style={{ padding: '14px 16px' }}>
          <div><div>File automatically</div><div className="small muted">{s.auto_file === null ? 'Confirming each item for the first 2 weeks' : s.auto_file ? 'Claude files without asking' : 'Asking before filing'}</div></div>
          <Switch on={!!s.auto_file} onChange={(v) => saveSettings({ auto_file: v })} label="File automatically" />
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
      <p className="small muted center" style={{ marginTop: 18 }}>On It 0.1</p>
    </div>
  );
}
