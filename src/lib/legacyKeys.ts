// One-time copy of saved data from the app's old name (onhand:*) to the new one (onit:*),
// so the theme, demo data and Docs unlock survive the rename. Imported first in main.tsx.
for (const name of ['localStorage', 'sessionStorage'] as const) {
  try {
    const s = window[name];
    const old: string[] = [];
    for (let i = 0; i < s.length; i++) { const k = s.key(i); if (k?.startsWith('onhand:')) old.push(k); }
    for (const k of old) {
      const nk = 'onit:' + k.slice('onhand:'.length);
      if (s.getItem(nk) === null) s.setItem(nk, s.getItem(k)!);
      s.removeItem(k);
    }
  } catch { /* storage blocked: nothing to copy */ }
}
export {};
