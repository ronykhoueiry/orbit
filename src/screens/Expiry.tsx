import { ShieldAlert, ShieldCheck } from 'lucide-react';
import { all, useStore } from '../lib/store';
import { daysUntil, fmtDay } from '../lib/dates';
import { EXPIRY_STEPS } from '../lib/summary';
import { TAB_LABEL } from '../lib/country';
import { Empty, Header, Section } from '../components/ui';

export function Expiry() {
  useStore();
  const docs = all('documents').filter((d) => d.expires_on).sort((a, b) => a.expires_on!.localeCompare(b.expires_on!));
  const soon = docs.filter((d) => daysUntil(d.expires_on!) <= EXPIRY_STEPS[0]);
  const later = docs.filter((d) => daysUntil(d.expires_on!) > EXPIRY_STEPS[0]);
  const row = (d: typeof docs[number]) => {
    const n = daysUntil(d.expires_on!);
    const tone = n <= 7 ? 'red' : n <= 90 ? 'amber' : 'green';
    const next = EXPIRY_STEPS.find((s) => n > s);
    return (
      <a key={d.id} href={'#docs/' + d.id} className="row-item">
        <div className={`dot ${tone}`}>{tone === 'green' ? <ShieldCheck size={18} /> : <ShieldAlert size={18} />}</div>
        <div className="main"><div className="t">{d.title}</div><div className="s">{TAB_LABEL[d.tab]} · {fmtDay(d.expires_on!)}{next && ` · next reminder at ${next} days`}</div></div>
        <span className={`chip ${tone}`}>{n < 0 ? 'Expired' : `${n} d`}</span>
      </a>
    );
  };
  return (
    <div className="screen">
      <Header title="Expiry watch" back="#more" />
      <p className="muted small" style={{ margin: '-8px 4px 6px' }}>Reminders at 90, 30 and 7 days before anything expires. Dates are read from your documents automatically.</p>
      <Section title="Within 90 days">{soon.length ? soon.map(row) : <div className="card"><Empty>Nothing expiring soon.</Empty></div>}</Section>
      {later.length > 0 && <Section title="Later">{later.map(row)}</Section>}
    </div>
  );
}
