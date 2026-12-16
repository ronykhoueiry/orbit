// The one schema Claude fills when sorting a captured line.
import { z } from 'npm:zod@^4';

export const Item = z.object({
  type: z.enum(['task', 'reminder', 'note', 'meeting', 'document']),
  title: z.string().describe('Short title.'),
  due_date: z.string().nullable().describe('YYYY-MM-DD for tasks and reminders'),
  due_time: z.string().nullable().describe('HH:MM 24h'),
  repeat: z.enum(['none', 'daily', 'weekly', 'monthly', 'yearly']),
  body: z.string().nullable().describe('Full text for notes'),
  starts_at: z.string().nullable().describe('ISO 8601 with offset, for meetings'),
  join_url: z.string().nullable(),
  tab: z.enum(['UAE', 'KSA', 'LB', 'Personal']).nullable(),
  expires_on: z.string().nullable(),
});
export const Sorted = z.object({ items: z.array(Item) });
export type ItemT = z.infer<typeof Item>;

/** Shape the flat schema back into the app's Captured union. */
export function toCaptured(i: ItemT) {
  switch (i.type) {
    case 'task': case 'reminder': return { type: i.type, title: i.title, due_date: i.due_date, due_time: i.due_time, repeat: i.repeat };
    case 'note': return { type: 'note', title: i.title, body: i.body ?? i.title };
    case 'meeting': return { type: 'meeting', title: i.title, starts_at: i.starts_at ?? new Date().toISOString(), join_url: i.join_url };
    case 'document': return { type: 'document', title: i.title, tab: i.tab ?? 'Personal', expires_on: i.expires_on };
  }
}
