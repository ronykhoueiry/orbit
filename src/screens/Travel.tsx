import { Plane, Clock, Wallet, FileText, CalendarPlus } from 'lucide-react';
import { all, getSettings, saveSettings, useStore } from '../lib/store';
import { COUNTRY, countryFromTimeZone, TAB_LABEL } from '../lib/country';
import { fmtMoney, toAED } from '../lib/rates';
import { fmtDay, fmtTime } from '../lib/dates';
import { downloadICS } from '../lib/ics';
import { Header, Section, Empty } from '../components/ui';
import { expiryChip } from './Docs';
import type { Country } from '../lib/types';

const CHOICES: Country[] = ['UAE', 'LB', 'KSA'];

export function Travel({ country }: { country: Country }) {
  useStore();
  const s = getSettings();
  const home = s.home_country;
  const c = COUNTRY[country];
  const detected = countryFromTimeZone();
  const now = new Date();
  const flights = all('meetings').filter((m) => m.kind === 'flight' && new Date(m.starts_at) > new Date(now.getTime() - 86400000)).sort((a, b) => a.starts_at.localeCompare(b.starts_at));
  const docs = all('documents').filter((d) => d.tab === country || (country !== 'KSA' && d.category === 'passport'));

  return (
    <div className="screen">
      <Header title="Travel" back="#more" />
      <div className="card tint-blue">
        <div className="row"><Plane size={20} style={{ color: 'var(--blue)' }} /><div className="grow"><div style={{ fontWeight: 620, fontSize: 18 }}>{country === home ? `At home in ${c.name}` : `Travel mode: ${c.name}`}</div>
          <div className="small muted">{s.travel_override ? 'Set by hand' : detected ? 'Switched automatically from your phone\'s time zone' : 'Using your home country'}</div></div></div>
      </div>
      <div className="stack" style={{ marginTop: 10 }}>
        <div className="card row"><div className="dot blue"><Clock size={18} /></div><div className="grow"><div style={{ fontWeight: 560 }}>Time</div><div className="small muted">
          {c.name} {now.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit', timeZone: c.tz })}
          {country !== home && ` · ${COUNTRY[home].name} ${now.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit', timeZone: COUNTRY[home].tz })}`}</div></div></div>
        <div className="card row"><div className="dot violet"><Wallet size={18} /></div><div className="grow"><div style={{ fontWeight: 560 }}>Currency: {c.currency}</div><div className="small muted">
          {c.currency === 'AED' ? 'New expenses default to AED' : `${fmtMoney(1, c.currency)} = ${fmtMoney(toAED(1, c.currency), 'AED')} · new expenses default to ${c.currency}`}</div></div></div>
      </div>

      <Section title="Flights">
        {flights.length ? flights.map((f) => (
          <div key={f.id} className="row-item">
            <div className="dot blue"><Plane size={17} /></div>
            <div className="main"><div className="t">{f.title}</div><div className="s">{fmtDay(f.starts_at.slice(0, 10))} · {fmtTime(f.starts_at)}{f.notes && ` · ${f.notes}`}</div></div>
            <button className="icon-btn" aria-label="Add to phone calendar" onClick={() => downloadICS(f)}><CalendarPlus size={19} /></button>
          </div>
        )) : <div className="card"><Empty>Attach a plane ticket in Ask and the flight shows up here.</Empty></div>}
      </Section>

      <Section title={`Documents for ${TAB_LABEL[country]}`} action={<a href="#docs">Open vault</a>}>
        {docs.length ? docs.map((d) => <a key={d.id} href={'#docs/' + d.id} className="row-item"><div className="dot amber"><FileText size={17} /></div><div className="main"><div className="t">{d.title}</div></div>{expiryChip(d.expires_on)}</a>)
          : <div className="card"><Empty>No documents for {TAB_LABEL[country]}.</Empty></div>}
        <p className="small muted" style={{ margin: '10px 4px' }}>No visa checks — only residency and ID expiry reminders.</p>
      </Section>

      <Section title="Switch by hand">
        <div className="tabs">
          <button className={!s.travel_override ? 'on' : ''} onClick={() => saveSettings({ travel_override: null })}>Auto</button>
          {CHOICES.map((x) => <button key={x} className={s.travel_override === x ? 'on' : ''} onClick={() => saveSettings({ travel_override: x })}>{COUNTRY[x].name}</button>)}
        </div>
        <p className="small muted" style={{ margin: '0 4px' }}>Automatic switching covers the UAE and Lebanon. KSA switches by hand for now.</p>
      </Section>
    </div>
  );
}
