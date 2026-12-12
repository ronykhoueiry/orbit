// Files: uploads go to the private "vault" bucket; Claude reads them (edge function "read-file")
// to find expiry dates, document numbers, and flight details on plane tickets.
import { supabase, callFunction } from './supabase';
import { insert, uid } from './store';
import { tabFromFileName } from './country';
import { addDays } from './dates';
import type { Doc, DocTab } from './types';

export interface FlightInfo { flight: string; from: string; to: string; departs_at: string; arrives_at?: string | null; booking_ref?: string | null }
export interface FileReading {
  kind: 'ticket' | 'document';
  title?: string;
  category?: string | null;
  doc_number?: string | null;
  expires_on?: string | null;
  aliases?: string[];
  flights?: FlightInfo[];
}

const toBase64 = (f: File) => new Promise<string>((res, rej) => {
  const r = new FileReader();
  r.onload = () => res(String(r.result).split(',')[1]);
  r.onerror = rej;
  r.readAsDataURL(f);
});

export async function uploadFile(file: File): Promise<string | null> {
  if (!supabase) return null;
  const { data: u } = await supabase.auth.getUser();
  if (!u.user) return null;
  const path = `${u.user.id}/${uid()}-${file.name.replace(/[^\w.\- ]+/g, '_')}`;
  const { error } = await supabase.storage.from('vault').upload(path, file, { contentType: file.type });
  if (error) throw error;
  return path;
}

/** A link valid for 2 minutes — files are never public. */
export async function openFile(doc: Doc) {
  if (doc.onedrive_url) { window.open(doc.onedrive_url, '_blank'); return; }
  if (!supabase || !doc.file_path) return;
  const { data } = await supabase.storage.from('vault').createSignedUrl(doc.file_path, 120);
  if (data?.signedUrl) window.open(data.signedUrl, '_blank');
}

export async function readFile(file: File): Promise<FileReading | null> {
  if (file.size > 8 * 1024 * 1024) return null;
  try {
    return await callFunction<FileReading>('read-file', { name: file.name, media_type: file.type || 'application/pdf', data: await toBase64(file) });
  } catch { return null; }
}

const looksLikeTicket = (name: string) => /\b(ticket|boarding|e-?ticket|itinerary|flight)\b/i.test(name.replace(/[_\-.]/g, ' '));

/** Adds a document (and, for plane tickets, the flight + check-in task + leave reminder). Returns a short summary. */
export async function addFile(file: File, opts: { tab?: DocTab; onedrive_url?: string } = {}): Promise<string> {
  const [path, reading] = await Promise.all([uploadFile(file).catch(() => null), readFile(file)]);
  if (reading?.kind === 'ticket' && reading.flights?.length) return addFlights(reading.flights, path, file.name);
  if (!reading && looksLikeTicket(file.name)) {
    await insert('documents', { title: file.name.replace(/\.[^.]+$/, ''), tab: 'Personal', category: 'ticket', file_name: file.name, file_path: path, aliases: ['ticket'] });
    return 'Saved the ticket. Flight details are read automatically once Onhand is connected to Claude.';
  }
  const tab = opts.tab ?? tabFromFileName(file.name);
  await insert('documents', {
    title: reading?.title || file.name.replace(/\.[^.]+$/, ''), tab, category: reading?.category ?? null,
    file_name: file.name, file_path: path, onedrive_url: opts.onedrive_url ?? null,
    doc_number: reading?.doc_number ?? null, expires_on: reading?.expires_on ?? null, aliases: reading?.aliases ?? [],
  });
  return reading?.expires_on ? `Saved to ${tab}. Expires ${reading.expires_on} — Expiry watch will remind you.` : `Saved to ${tab}.`;
}

export async function addFlights(flights: FlightInfo[], path: string | null, fileName: string): Promise<string> {
  for (const f of flights) {
    const title = `${f.from} → ${f.to}  ${f.flight}`;
    await insert('meetings', { title, starts_at: f.departs_at, ends_at: f.arrives_at ?? null, location: f.from, join_url: null, notes: f.booking_ref ? `Booking ${f.booking_ref}` : null, kind: 'flight' });
    const day = f.departs_at.slice(0, 10);
    await insert('tasks', { title: `Check in online — ${f.flight}`, kind: 'task', due_date: addDays(day, -1), due_time: null, repeat: 'none', pinned: false, shared_with: [], source: 'ticket' });
    const leave = new Date(new Date(f.departs_at).getTime() - 3 * 3600000);
    await insert('tasks', { title: `Leave for the airport — ${f.flight}`, kind: 'reminder', due_date: day, due_time: leave.toTimeString().slice(0, 5), repeat: 'none', pinned: false, shared_with: [], source: 'ticket' });
  }
  await insert('documents', { title: `Ticket ${flights.map((f) => f.flight).join(', ')}`, tab: 'Personal', category: 'ticket', file_name: fileName, file_path: path, aliases: ['ticket', 'boarding pass'] });
  return `Added ${flights.length === 1 ? 'the flight' : flights.length + ' flights'} to your calendar, with a check-in task and a reminder to leave.`;
}
