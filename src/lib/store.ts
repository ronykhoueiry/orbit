// One small in-memory store for every table. Reads are synchronous from memory;
// writes update memory first (so the UI feels instant), then persist:
//  - demo mode: localStorage
//  - signed in: Supabase (row level security keeps each person's rows private)
import { useSyncExternalStore } from 'react';
import { supabase } from './supabase';
import type { Settings, TableName, TableRow } from './types';
import { sampleData } from './sample';
import { todayISO } from './dates';

type Data = { [K in TableName]: TableRow[K][] };
const TABLES: TableName[] = ['tasks', 'meetings', 'notes', 'lists', 'list_items', 'documents', 'places'];
const LS_KEY = 'onit:data:v1';
const LS_SETTINGS = 'onit:settings:v1';

// Storage can be missing or throw (private mode, sandboxed previews): never let that break the app.
const ls = {
  get: (k: string): string | null => { try { return localStorage.getItem(k); } catch { return null; } },
  set: (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* memory only */ } },
  del: (k: string) => { try { localStorage.removeItem(k); } catch { /* ignore */ } },
};

const emptyData = (): Data => ({ tasks: [], meetings: [], notes: [], lists: [], list_items: [], documents: [], places: [] });

export const defaultSettings = (): Settings => ({
  first_used_on: todayISO(),
  auto_file: null,
  home_country: 'UAE',
  travel_override: null,
  morning_time: '07:00',
  evening_wrap: false,
  name: 'Rony',
});

let data: Data = emptyData();
let settings: Settings = defaultSettings();
let version = 0;
const listeners = new Set<() => void>();
const emit = () => { version++; listeners.forEach((l) => l()); };

export function subscribe(l: () => void) { listeners.add(l); return () => listeners.delete(l); }

export const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).slice(2) + Date.now().toString(36));

function saveLocal() {
  if (supabase) return;
  ls.set(LS_KEY, JSON.stringify(data));
}

/** Load everything. Call once at start, and again after sign-in. */
export async function loadAll(): Promise<void> {
  if (!supabase) {
    const raw = ls.get(LS_KEY);
    data = raw ? { ...emptyData(), ...JSON.parse(raw) } : sampleData();
    if (!raw) saveLocal();
    const s = ls.get(LS_SETTINGS);
    settings = s ? { ...defaultSettings(), ...JSON.parse(s) } : defaultSettings();
    if (!s) ls.set(LS_SETTINGS, JSON.stringify(settings));
    emit();
    return;
  }
  const results = await Promise.all(TABLES.map((t) => supabase!.from(t).select('*')));
  const next = emptyData();
  results.forEach((r, i) => { if (!r.error && r.data) (next as any)[TABLES[i]] = r.data; });
  data = next;
  const { data: s } = await supabase.from('settings').select('*').maybeSingle();
  if (s) settings = { ...defaultSettings(), ...s };
  else {
    settings = defaultSettings();
    await supabase.from('settings').insert(settings);
  }
  emit();
}

export function all<K extends TableName>(table: K): TableRow[K][] { return data[table] as TableRow[K][]; }
export function getSettings(): Settings { return settings; }

export async function insert<K extends TableName>(table: K, row: Omit<TableRow[K], 'id' | 'created_at'> & Partial<Pick<TableRow[K], 'id'>>): Promise<TableRow[K]> {
  const full = { id: uid(), created_at: new Date().toISOString(), ...row } as TableRow[K];
  (data[table] as TableRow[K][]) = [...(data[table] as TableRow[K][]), full];
  emit(); saveLocal();
  if (supabase) {
    const { error } = await supabase.from(table).insert(full as any);
    if (error) { console.error(error); throw error; }
  }
  return full;
}

export async function update<K extends TableName>(table: K, id: string, patch: Partial<TableRow[K]>): Promise<void> {
  const stamped = { ...patch, updated_at: new Date().toISOString() };
  (data[table] as TableRow[K][]) = (data[table] as TableRow[K][]).map((r) => (r.id === id ? { ...r, ...stamped } : r));
  emit(); saveLocal();
  if (supabase) {
    const { error } = await supabase.from(table).update(stamped as any).eq('id', id);
    if (error) console.error(error);
  }
}

export async function remove(table: TableName, id: string): Promise<void> {
  (data as any)[table] = (data[table] as { id: string }[]).filter((r) => r.id !== id);
  emit(); saveLocal();
  if (supabase) {
    const { error } = await supabase.from(table).delete().eq('id', id);
    if (error) console.error(error);
  }
}

export async function saveSettings(patch: Partial<Settings>): Promise<void> {
  settings = { ...settings, ...patch };
  emit();
  if (!supabase) { ls.set(LS_SETTINGS, JSON.stringify(settings)); return; }
  const { data: u } = await supabase.auth.getUser();
  if (u.user) await supabase.from('settings').upsert({ user_id: u.user.id, ...settings });
}

/** Demo only: wipe local data back to the sample set. */
export function resetDemo() { ls.del(LS_KEY); ls.del(LS_SETTINGS); void loadAll(); }

/** Re-render on any store change. */
export function useStore(): number {
  return useSyncExternalStore(subscribe, () => version);
}
