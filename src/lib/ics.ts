// Builds an .ics file so a flight or meeting can be added to the phone's own calendar.
import type { Meeting } from './types';

const stamp = (iso: string) => new Date(iso).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
const esc = (s: string) => s.replace(/[\;,]/g, (m) => '\\' + m).replace(/\n/g, '\\n');

export function meetingToICS(m: Meeting): string {
  const end = m.ends_at ?? new Date(new Date(m.starts_at).getTime() + 3600000).toISOString();
  return [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Onhand//EN', 'BEGIN:VEVENT',
    `UID:${m.id}@onhand`, `DTSTAMP:${stamp(new Date().toISOString())}`,
    `DTSTART:${stamp(m.starts_at)}`, `DTEND:${stamp(end)}`, `SUMMARY:${esc(m.title)}`,
    m.location ? `LOCATION:${esc(m.location)}` : '', m.join_url ? `URL:${m.join_url}` : '',
    m.notes ? `DESCRIPTION:${esc(m.notes)}` : '',
    'BEGIN:VALARM', 'TRIGGER:-PT3H', 'ACTION:DISPLAY', `DESCRIPTION:${esc(m.title)}`, 'END:VALARM',
    'END:VEVENT', 'END:VCALENDAR',
  ].filter(Boolean).join('\r\n');
}

export function downloadICS(m: Meeting) {
  const blob = new Blob([meetingToICS(m)], { type: 'text/calendar' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = m.title.replace(/[^\w]+/g, '-') + '.ics';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
