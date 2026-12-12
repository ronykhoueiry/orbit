// Live exchange rates (base AED), cached for 6 hours. Free source, no key needed.
const KEY = 'onhand:rates:v1';
const TTL = 6 * 3600 * 1000;

// Fallbacks so money still works offline. AED is pegged to USD (3.6725); SAR to USD (3.75).
const FALLBACK: Record<string, number> = { AED: 1, USD: 0.2723, SAR: 1.0211, EUR: 0.25, GBP: 0.215, LBP: 24370 };

let rates: Record<string, number> = (() => {
  try { const c = JSON.parse(localStorage.getItem(KEY) || 'null'); return c?.rates ?? FALLBACK; } catch { return FALLBACK; }
})();

export async function refreshRates(): Promise<void> {
  try {
    const c = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (c && Date.now() - c.at < TTL) { rates = c.rates; return; }
    const r = await fetch('https://open.er-api.com/v6/latest/AED');
    const j = await r.json();
    if (j?.result === 'success' && j.rates) {
      rates = j.rates;
      localStorage.setItem(KEY, JSON.stringify({ at: Date.now(), rates }));
    }
  } catch { /* keep cached or fallback */ }
}

/** Converts an amount in `currency` to AED. */
export function toAED(amount: number, currency: string, table = rates): number {
  const r = table[currency.toUpperCase()];
  if (!r) return amount;
  return Math.round((amount / r) * 100) / 100;
}

export function fmtMoney(amount: number, currency: string): string {
  try { return new Intl.NumberFormat(undefined, { style: 'currency', currency, maximumFractionDigits: amount % 1 ? 2 : 0 }).format(amount); }
  catch { return `${currency} ${amount.toFixed(2)}`; }
}

export const CURRENCIES = ['AED', 'USD', 'SAR', 'EUR', 'GBP', 'LBP'];
