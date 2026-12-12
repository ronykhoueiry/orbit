import type { Country, DocTab } from './types';

export const COUNTRY: Record<Country, { name: string; currency: string; tz: string; enabled: boolean }> = {
  UAE: { name: 'UAE', currency: 'AED', tz: 'Asia/Dubai', enabled: true },
  LB: { name: 'Lebanon', currency: 'USD', tz: 'Asia/Beirut', enabled: true }, // day-to-day spending in Lebanon is mostly USD
  KSA: { name: 'KSA', currency: 'SAR', tz: 'Asia/Riyadh', enabled: false }, // travel mode for KSA comes later
};

/** Country from the phone's time zone; it changes by itself when he lands. */
export function countryFromTimeZone(tz = Intl.DateTimeFormat().resolvedOptions().timeZone): Country | null {
  if (tz === 'Asia/Dubai' || tz === 'Asia/Muscat') return 'UAE';
  if (tz === 'Asia/Beirut') return 'LB';
  if (tz === 'Asia/Riyadh') return 'KSA';
  return null;
}

/** The country Onhand acts in right now: manual override, else time zone (KSA only once enabled), else home. */
export function currentCountry(home: Country, override: Country | null, tz?: string): Country {
  if (override) return override;
  const c = countryFromTimeZone(tz);
  if (c && COUNTRY[c].enabled) return c;
  return home;
}

const PATTERNS: [DocTab, RegExp][] = [
  ['UAE', /\b(uae|emirates|dubai|abu ?dhabi|sharjah|dxb)\b/i],
  ['KSA', /\b(ksa|saudi|riyadh|jeddah|iqama)\b/i],
  ['LB', /\b(lb|leb|lebanon|lebanese|beirut)\b/i],
];

/** Docs tab from the file name, e.g. "UAE - Emirates ID.pdf" → UAE. Anything else is Personal. */
export function tabFromFileName(name: string): DocTab {
  const clean = name.replace(/[_\-.]+/g, ' ');
  for (const [tab, re] of PATTERNS) if (re.test(clean)) return tab;
  return 'Personal';
}

export const TAB_LABEL: Record<DocTab, string> = { UAE: 'UAE', KSA: 'KSA', LB: 'Lebanon', Personal: 'Personal' };
