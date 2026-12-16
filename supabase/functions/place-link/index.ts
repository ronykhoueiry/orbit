// Follows a Google Maps link (short links included) to its full address and reads the place's name
// and pin from it. Free: no web search and no Claude. Area and type are looked up by the phone itself
// on OpenStreetMap (OSM's free services refuse requests from cloud servers like this one).
import { cors, json, userFrom } from '../_shared/common.ts';

const GOOGLE = /^(?:[a-z0-9-]+\.)*(?:google\.[a-z.]+|goo\.gl|g\.co)$/i;
// Without these Google answers EU servers with its cookie-consent page.
const HEADERS = { 'User-Agent': 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/131 Mobile Safari/537.36', 'Accept-Language': 'en', Cookie: 'SOCS=CAESEwgDEgk0ODE3Nzk3MjQaAmVuIAEaBgiA_LyaBg; CONSENT=YES+cb' };
const done = (url: string) => /\/maps\/(place|search)\/|[?&](q|query)=/.test(url);

async function follow(url: string): Promise<string> {
  for (let i = 0; i < 6; i++) {
    const u = new URL(url);
    if (!GOOGLE.test(u.hostname)) break; // never follow links off Google
    if (u.hostname.startsWith('consent.')) { const c = u.searchParams.get('continue'); if (c) { url = c; continue; } }
    if (done(url) && !/goo\.gl|g\.co/.test(u.hostname)) return url;
    const r = await fetch(url, { redirect: 'manual', headers: HEADERS });
    const next = r.headers.get('location');
    await r.body?.cancel();
    if (!next) return url;
    url = new URL(next, url).href;
  }
  return url;
}

function parse(url: string) {
  let name: string | null = null, lat: number | null = null, lng: number | null = null;
  try {
    const u = new URL(url);
    const place = u.pathname.match(/\/maps\/(?:place|search)\/([^/@]+)/);
    if (place) name = decodeURIComponent(place[1].replace(/\+/g, ' '));
    const q = u.searchParams.get('q') ?? u.searchParams.get('query');
    if (!name && q && !/^-?\d+(\.\d+)?,\s*-?\d+(\.\d+)?$/.test(q)) name = q.replace(/\+/g, ' ');
    const pick = url.match(/!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/) ?? (q ?? '').match(/^(-?\d+\.\d+),\s*(-?\d+\.\d+)$/) ?? url.match(/@(-?\d+\.\d+),(-?\d+\.\d+)/);
    if (pick) { lat = Number(pick[1]); lng = Number(pick[2]); }
  } catch { /* not a URL */ }
  if (name && /^-?\d+(\.\d+)?,\s*-?\d+/.test(name)) name = null;
  return { name: name?.split(',')[0].trim() || null, address: name?.includes(',') ? name.split(',').slice(1).join(',').trim() : null, lat, lng };
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (!(await userFrom(req))) return json({ error: 'sign in' }, 401);
  const { input } = await req.json();
  if (!input || typeof input !== 'string' || input.length > 1000) return json({ error: 'input' }, 400);
  const link = input.match(/https?:\/\/\S+/)?.[0];
  if (!link) return json({});
  let url = link;
  try { url = await follow(link); } catch { /* keep the link as given */ }
  return json({ ...parse(url), url });
});
