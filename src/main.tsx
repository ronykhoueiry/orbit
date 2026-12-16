import './lib/legacyKeys';
import React from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import './styles.css';

// Where browser storage is blocked (some sandboxed previews), fall back to memory so the app still runs.
for (const name of ['localStorage', 'sessionStorage'] as const) {
  try { window[name].getItem('x'); } catch {
    const mem = new Map<string, string>();
    Object.defineProperty(window, name, { value: { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => mem.set(k, String(v)), removeItem: (k: string) => mem.delete(k), clear: () => mem.clear(), key: () => null, get length() { return mem.size; } } });
  }
}

createRoot(document.getElementById('root')!).render(<React.StrictMode><App /></React.StrictMode>);

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
}
