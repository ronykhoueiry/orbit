import { Wallet, Plane, Video, ListChecks, StickyNote, ShieldAlert, Settings as Cog } from 'lucide-react';
import { all, useStore } from '../lib/store';
import { daysUntil } from '../lib/dates';
import { COUNTRY } from '../lib/country';
import { Header } from '../components/ui';
import type { Country } from '../lib/types';

export function More({ country }: { country: Country }) {
  useStore();
  const month = new Date().toISOString().slice(0, 7);
  const spent = all('expenses').filter((e) => e.spent_at.slice(0, 7) === month).reduce((s, e) => s + e.amount_aed, 0);
  const expiring = all('documents').filter((d) => d.expires_on && daysUntil(d.expires_on) <= 90).length;
  const upcoming = all('meetings').filter((m) => new Date(m.starts_at) > new Date()).length;
  const tiles = [
    { href: '#money', label: 'Money', sub: `AED ${Math.round(spent).toLocaleString()} this month`, icon: Wallet, tone: 'violet' },
    { href: '#travel', label: 'Travel', sub: `In ${COUNTRY[country].name}`, icon: Plane, tone: 'blue' },
    { href: '#meetings', label: 'Meetings', sub: `${upcoming} coming up`, icon: Video, tone: 'blue' },
    { href: '#lists', label: 'Lists', sub: `${all('lists').length} ${all('lists').length === 1 ? 'list' : 'lists'}`, icon: ListChecks, tone: 'green' },
    { href: '#notes', label: 'Notes', sub: `${all('notes').length} ${all('notes').length === 1 ? 'note' : 'notes'}`, icon: StickyNote, tone: 'grey' },
    { href: '#expiry', label: 'Expiry watch', sub: expiring ? `${expiring} within 90 days` : 'All fine', icon: ShieldAlert, tone: 'amber' },
  ];
  return (
    <div className="screen">
      <Header title="More" right={<a className="icon-btn" href="#prefs" aria-label="Settings"><Cog size={21} /></a>} />
      <div className="tiles">
        {tiles.map((t) => (
          <a key={t.href} href={t.href} className="tile">
            <div className={`dot ${t.tone}`}><t.icon size={19} /></div>
            <div className="lbl">{t.label}</div>
            <div className="sub">{t.sub}</div>
          </a>
        ))}
      </div>
    </div>
  );
}
