// Sample data for demo mode only (no Supabase project yet). Never synced anywhere.
import type { TableName, TableRow } from './types';
import { addDays, todayISO } from './dates';

export function sampleData(): { [K in TableName]: TableRow[K][] } {
  const t = todayISO();
  const now = new Date();
  const at = (days: number, h: number, m = 0) => { const d = new Date(now); d.setDate(d.getDate() + days); d.setHours(h, m, 0, 0); return d.toISOString(); };
  const c = new Date().toISOString();
  const id = (s: string) => 'demo-' + s;
  return {
    tasks: [
      { id: id('t1'), created_at: c, title: 'Pay DEWA bill', kind: 'task', due_date: t, due_time: null, repeat: 'monthly', pinned: true, shared_with: [], source: 'manual' },
      { id: id('t2'), created_at: c, title: 'Call the landlord about AC', kind: 'task', due_date: t, due_time: '17:30', repeat: 'none', pinned: false, shared_with: [], source: 'manual' },
      { id: id('t3'), created_at: c, title: 'Send site photos to the contractor', kind: 'task', due_date: t, due_time: null, repeat: 'none', pinned: false, shared_with: ['Maya'], source: 'manual' },
      { id: id('t4'), created_at: c, title: 'Book car service', kind: 'reminder', due_date: addDays(t, 4), due_time: '09:00', repeat: 'none', pinned: false, shared_with: [], source: 'manual' },
      { id: id('t5'), created_at: c, title: 'Renew car registration', kind: 'reminder', due_date: addDays(t, 60), due_time: null, repeat: 'yearly', pinned: false, shared_with: [], source: 'manual' },
      { id: id('t6'), created_at: c, title: 'Buy a gift for Mum', kind: 'task', due_date: null, due_time: null, repeat: 'none', pinned: false, shared_with: [], source: 'manual' },
    ],
    meetings: [
      { id: id('m1'), created_at: c, title: 'Site progress review', starts_at: at(0, now.getHours() + 1, 0), ends_at: at(0, now.getHours() + 2, 0), join_url: 'https://teams.microsoft.com/l/meetup-join/demo', location: null, kind: 'meeting' },
      { id: id('m2'), created_at: c, title: 'Weekly vendor call', starts_at: at(0, 16, 0), ends_at: at(0, 16, 30), join_url: 'https://zoom.us/j/1234567890', location: null, kind: 'meeting' },
      { id: id('m3'), created_at: c, title: 'DXB → BEY  ME 427', starts_at: at(9, 10, 15), ends_at: at(9, 12, 0), join_url: null, location: 'DXB Terminal 1', kind: 'flight' },
    ],
    expenses: [
      { id: id('e1'), created_at: c, amount: 42, currency: 'AED', amount_aed: 42, country: 'UAE', merchant: 'Carrefour', category: 'Groceries', spent_at: at(0, 9), source: 'sms' },
      { id: id('e2'), created_at: c, amount: 18.5, currency: 'AED', amount_aed: 18.5, country: 'UAE', merchant: 'Careem', category: 'Transport', spent_at: at(-1, 19), source: 'sms' },
      { id: id('e3'), created_at: c, amount: 25, currency: 'USD', amount_aed: 91.8, country: 'LB', merchant: 'Pharmacy', category: 'Health', spent_at: at(-6, 12), source: 'manual' },
    ],
    notes: [
      { id: id('n1'), created_at: c, title: 'Warehouse ideas', body: 'Racking supplier shortlist, ask about lead times.', pinned: true },
    ],
    lists: [{ id: id('l1'), created_at: c, name: 'Groceries' }, { id: id('l2'), created_at: c, name: 'Packing — Beirut' }],
    list_items: [
      { id: id('li1'), created_at: c, list_id: id('l1'), text: 'Milk', done: false },
      { id: id('li2'), created_at: c, list_id: id('l1'), text: 'Coffee', done: true },
      { id: id('li3'), created_at: c, list_id: id('l2'), text: 'Chargers', done: false },
    ],
    documents: [
      { id: id('d1'), created_at: c, title: 'Emirates ID', tab: 'UAE', category: 'emirates_id', file_name: 'UAE - Emirates ID.pdf', expires_on: addDays(t, 75), doc_number: '784-XXXX-XXXXXXX-X', aliases: ['eid', 'emirates id', 'id card'] },
      { id: id('d2'), created_at: c, title: 'UAE Residence visa', tab: 'UAE', category: 'residency', file_name: 'UAE - Residence.pdf', expires_on: addDays(t, 290), aliases: ['visa', 'residency'] },
      { id: id('d3'), created_at: c, title: 'Lebanese passport', tab: 'LB', category: 'passport', file_name: 'Lebanon - Passport.pdf', expires_on: addDays(t, 25), aliases: ['passport'] },
      { id: id('d4'), created_at: c, title: 'Saudi Iqama', tab: 'KSA', category: 'residency', file_name: 'KSA - Iqama.pdf', expires_on: addDays(t, 400), aliases: ['iqama'] },
      { id: id('d5'), created_at: c, title: 'Engineering degree', tab: 'Personal', category: 'degree', file_name: 'Degree.pdf', aliases: ['degree', 'diploma'] },
    ],
  };
}
