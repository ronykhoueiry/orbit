// Finds a meeting join link in any text (invite body, notes, pasted message).
const JOIN = [
  /https?:\/\/[\w.-]*teams\.microsoft\.com\/[^\s<>"')]+/i,
  /https?:\/\/[\w.-]*teams\.live\.com\/[^\s<>"')]+/i,
  /https?:\/\/[\w.-]*zoom\.us\/(j|my|w)\/[^\s<>"')]+/i,
  /https?:\/\/meet\.google\.com\/[a-z0-9-]+/i,
  /https?:\/\/[\w.-]*webex\.com\/[^\s<>"')]+/i,
  /https?:\/\/[\w.-]*whereby\.com\/[^\s<>"')]+/i,
];

export function findJoinLink(text?: string | null): string | null {
  if (!text) return null;
  for (const re of JOIN) { const m = text.match(re); if (m) return m[0].replace(/[.,;]+$/, ''); }
  return null;
}

export function joinLabel(url: string): string {
  if (/teams/i.test(url)) return 'Teams';
  if (/zoom/i.test(url)) return 'Zoom';
  if (/meet\.google/i.test(url)) return 'Meet';
  if (/webex/i.test(url)) return 'Webex';
  return 'Join';
}
