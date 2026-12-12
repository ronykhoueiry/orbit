// Data model. Mirrors supabase/migrations/0001_init.sql — keep the two in step.

export type Country = 'UAE' | 'KSA' | 'LB';
export type DocTab = Country | 'Personal';
export type Repeat = 'none' | 'daily' | 'weekly' | 'monthly' | 'yearly';

export interface Base {
  id: string;
  created_at: string;
  updated_at?: string;
}

export interface Task extends Base {
  title: string;
  notes?: string | null;
  kind: 'task' | 'reminder';
  due_date?: string | null; // YYYY-MM-DD
  due_time?: string | null; // HH:MM
  repeat: Repeat;
  pinned: boolean;
  shared_with: string[];
  done_at?: string | null;
  source?: string | null; // manual | capture | ticket | sms
}

export interface Meeting extends Base {
  title: string;
  starts_at: string; // ISO
  ends_at?: string | null;
  location?: string | null;
  join_url?: string | null;
  notes?: string | null;
  kind: 'meeting' | 'flight' | 'event';
}

export interface Expense extends Base {
  amount: number;
  currency: string; // ISO 4217
  amount_aed: number; // converted at time of entry
  country: Country;
  merchant?: string | null;
  category?: string | null;
  spent_at: string; // ISO
  source: 'manual' | 'sms' | 'capture';
  raw?: string | null;
}

export interface Note extends Base {
  title: string;
  body: string;
  pinned: boolean;
}

export interface List extends Base {
  name: string;
}

export interface ListItem extends Base {
  list_id: string;
  text: string;
  done: boolean;
}

export interface Doc extends Base {
  title: string;
  tab: DocTab;
  category?: string | null; // passport, emirates_id, residency, degree, photo...
  file_name?: string | null;
  file_path?: string | null; // Supabase storage path (bucket: vault)
  onedrive_url?: string | null;
  doc_number?: string | null;
  expires_on?: string | null; // YYYY-MM-DD
  aliases: string[]; // voice lookup words, e.g. ["EID", "emirates id"]
}

export interface Settings {
  first_used_on: string; // YYYY-MM-DD, starts the 2-week confirm period
  auto_file: boolean | null; // null = not asked yet
  home_country: Country;
  travel_override: Country | null;
  morning_time: string; // HH:MM local
  name: string;
  ingest_token?: string; // secret for MacroDroid bank-text forwarding (server generated)
}

export type TableName = 'tasks' | 'meetings' | 'expenses' | 'notes' | 'lists' | 'list_items' | 'documents';

export interface TableRow {
  tasks: Task;
  meetings: Meeting;
  expenses: Expense;
  notes: Note;
  lists: List;
  list_items: ListItem;
  documents: Doc;
}

/** What Claude (or the local fallback) returns for one captured line. */
export type Captured =
  | { type: 'task' | 'reminder'; title: string; due_date?: string | null; due_time?: string | null; repeat?: Repeat }
  | { type: 'expense'; amount: number; currency: string; merchant?: string | null; category?: string | null; country?: Country }
  | { type: 'note'; title: string; body: string }
  | { type: 'meeting'; title: string; starts_at: string; join_url?: string | null; location?: string | null }
  | { type: 'document'; title: string; tab: DocTab; expires_on?: string | null; doc_number?: string | null };
