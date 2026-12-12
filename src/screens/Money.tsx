import { useEffect, useState } from 'react';
import { Plus, MessageSquareText, ChevronLeft, ChevronRight, Trash2 } from 'lucide-react';
import { all, insert, remove, useStore } from '../lib/store';
import { CURRENCIES, fmtMoney, refreshRates, toAED } from '../lib/rates';
import { COUNTRY } from '../lib/country';
import { Empty, Header, Section, Sheet, toast } from '../components/ui';
import type { Country, Expense } from '../lib/types';

const COUNTRIES: Country[] = ['UAE', 'LB', 'KSA'];

export function monthTotals(expenses: Expense[], month: string) {
  const inMonth = expenses.filter((e) => e.spent_at.slice(0, 7) === month);
  const byCountry = COUNTRIES.map((c) => {
    const rows = inMonth.filter((e) => e.country === c);
    const local = COUNTRY[c].currency;
    return {
      country: c, count: rows.length, aed: rows.reduce((s, e) => s + e.amount_aed, 0),
      // local total: sum the rows already in the local currency, convert the rest via AED
      local: rows.reduce((s, e) => s + (e.currency === local ? e.amount : e.amount_aed / toAED(1, local)), 0), currency: local,
    };
  });
  return { inMonth, byCountry, totalAED: inMonth.reduce((s, e) => s + e.amount_aed, 0) };
}

export function Money({ country }: { country: Country }) {
  useStore();
  const [month, setMonth] = useState(new Date().toISOString().slice(0, 7));
  const [adding, setAdding] = useState(false);
  const [detail, setDetail] = useState<Expense | null>(null);
  useEffect(() => { void refreshRates(); }, []);
  const { inMonth, byCountry, totalAED } = monthTotals(all('expenses'), month);
  const max = Math.max(1, ...byCountry.map((c) => c.aed));
  const shift = (n: number) => { const d = new Date(month + '-15'); d.setMonth(d.getMonth() + n); setMonth(d.toISOString().slice(0, 7)); };
  const label = new Date(month + '-15').toLocaleDateString(undefined, { month: 'long', year: 'numeric' });

  return (
    <div className="screen">
      <Header title="Money" back="#more" right={<button className="round" aria-label="Add expense" onClick={() => setAdding(true)}><Plus size={22} /></button>} />
      <div className="card">
        <div className="row" style={{ justifyContent: 'space-between' }}>
          <button className="icon-btn" aria-label="Previous month" onClick={() => shift(-1)}><ChevronLeft size={20} /></button>
          <span className="muted" style={{ fontWeight: 560 }}>{label}</span>
          <button className="icon-btn" aria-label="Next month" onClick={() => shift(1)}><ChevronRight size={20} /></button>
        </div>
        <div className="center" style={{ margin: '6px 0 4px' }}><div className="big-num">{fmtMoney(totalAED, 'AED')}</div><div className="small muted">All countries, in AED</div></div>
        <div className="bar-chart">
          {byCountry.filter((c) => c.count || c.country !== 'KSA').map((c) => (
            <div className="b" key={c.country}>
              <span>{COUNTRY[c.country].name}</span>
              <div className="track"><div className="fill" style={{ width: `${(c.aed / max) * 100}%` }} /></div>
              <span className="small" style={{ textAlign: 'right' }}>{fmtMoney(c.local, c.currency)}{c.currency !== 'AED' && <span className="muted"> · {fmtMoney(c.aed, 'AED')}</span>}</span>
            </div>
          ))}
        </div>
      </div>

      <Section title="Expenses">
        {inMonth.length ? [...inMonth].sort((a, b) => b.spent_at.localeCompare(a.spent_at)).map((e) => (
          <button key={e.id} className="row-item" style={{ width: '100%', textAlign: 'left' }} onClick={() => setDetail(e)}>
            <div className="dot violet">{e.source === 'sms' ? <MessageSquareText size={17} /> : <span style={{ fontSize: 12, fontWeight: 700 }}>{e.currency}</span>}</div>
            <div className="main"><div className="t">{e.merchant || e.category || 'Expense'}</div><div className="s">{new Date(e.spent_at).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })} · {COUNTRY[e.country].name}{e.source === 'sms' && ' · from bank text'}</div></div>
            <div style={{ textAlign: 'right' }}><div style={{ fontWeight: 600 }}>{fmtMoney(e.amount, e.currency)}</div>{e.currency !== 'AED' && <div className="small muted">{fmtMoney(e.amount_aed, 'AED')}</div>}</div>
          </button>
        )) : <div className="card"><Empty>No expenses this month.</Empty></div>}
      </Section>
      <p className="small muted" style={{ marginTop: 18 }}>Tracking only. Bank texts are added automatically once MacroDroid is set up (Settings → Bank texts).</p>

      <AddExpense open={adding} country={country} onClose={() => setAdding(false)} />
      <Sheet open={!!detail} onClose={() => setDetail(null)} title={detail?.merchant || 'Expense'}>
        {detail && <>
          <div className="big-num">{fmtMoney(detail.amount, detail.currency)}</div>
          <p className="muted">{fmtMoney(detail.amount_aed, 'AED')} · {new Date(detail.spent_at).toLocaleString()} · {COUNTRY[detail.country].name}</p>
          {detail.raw && <div className="card small muted" style={{ whiteSpace: 'pre-wrap' }}>{detail.raw}</div>}
          <button className="btn soft block" style={{ marginTop: 14 }} onClick={async () => { await remove('expenses', detail.id); setDetail(null); }}><Trash2 size={18} />Delete</button>
        </>}
      </Sheet>
    </div>
  );
}

function AddExpense({ open, country, onClose }: { open: boolean; country: Country; onClose: () => void }) {
  const [f, setF] = useState({ amount: '', currency: COUNTRY[country].currency, merchant: '', category: '', country });
  const amt = Number(f.amount);
  const save = async () => {
    if (!amt) return;
    await insert('expenses', { amount: amt, currency: f.currency, amount_aed: toAED(amt, f.currency), country: f.country, merchant: f.merchant || null, category: f.category || null, spent_at: new Date().toISOString(), source: 'manual' });
    toast('Expense added'); setF({ ...f, amount: '', merchant: '', category: '' }); onClose();
  };
  return (
    <Sheet open={open} onClose={onClose} title="Add expense">
      <div className="grid2">
        <div className="field"><label>Amount</label><input autoFocus inputMode="decimal" value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} /></div>
        <div className="field"><label>Currency</label><select value={f.currency} onChange={(e) => setF({ ...f, currency: e.target.value })}>{CURRENCIES.map((c) => <option key={c}>{c}</option>)}</select></div>
      </div>
      {amt > 0 && f.currency !== 'AED' && <p className="small muted" style={{ marginTop: -6 }}>≈ {fmtMoney(toAED(amt, f.currency), 'AED')} at today's rate</p>}
      <div className="field"><label>Where</label><input placeholder="Merchant" value={f.merchant} onChange={(e) => setF({ ...f, merchant: e.target.value })} /></div>
      <div className="grid2">
        <div className="field"><label>Category</label><input placeholder="Optional" value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })} /></div>
        <div className="field"><label>Country</label><select value={f.country} onChange={(e) => setF({ ...f, country: e.target.value as Country })}>{COUNTRIES.map((c) => <option key={c} value={c}>{COUNTRY[c].name}</option>)}</select></div>
      </div>
      <button className="btn primary block" onClick={save}>Add</button>
    </Sheet>
  );
}
