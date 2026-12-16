// Place details from a Google Maps link or a few words, for free: no web search and no Claude.
// Follows short Maps links (Google hosts only), reads the name and pin from the address, then asks
// OpenStreetMap's free Nominatim service for the area and category. The app picks the type.
import { cors, json, userFrom } from '../_shared/common.ts';

const GOOGLE = /^(?:[a-z0-9-]+\.)*(?:google\.[a-z.]+|goo\.gl|g\.co|app\.goo\.gl)$/i;
const UA = 'OnIt-personal-organizer/1.0';

async function follow(url: string): Promise<string> {
  for (let i = 0; i < 6; i++) {
    const u = new URL(url);
    if (!GOOGLE.test(u.hostname)) break;
    if (u.hostname.startsWith('consent.')) { const c = u.searchParams.get('continue'); if (c) { url = c; continue; } }
    if (/\/maps\/place\/|[?&](q|query)=/.test(url) && !/goo\.gl|g\.co/.test(u.hostname)) return url;
    const r = await fetch(url, { redirect: 'manual', headers: { 'User-Agent': UA } });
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
    const place = u.pathname.match(/\/maps\/place\/([^/]+)/);
    if (place) name = decodeURIComponent(place[1].replace(/\+/g, ' '));
    const q = u.searchParams.get('q') ?? u.searchParams.get('query');
    if (!name && q && !/^-?\d+(\.\d+)?,\s*-?\d+(\.\d+)?$/.test(q)) name = q.replace(/\+/g, ' ');
    const pick = url.match(/!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/) ?? (q ?? '').match(/^(-?\d+\.\d+),\s*(-?\d+\.\d+)$/) ?? url.match(/@(-?\d+\.\d+),(-?\d+\.\d+)/);
    if (pick) { lat = Number(pick[1]); lng = Number(pick[2]); }
  } catch { /* not a URL */ }
  return { name: name?.split(',')[0].trim() || null, lat, lng };
}

type Nom = { name?: string; type?: string; lat?: string; lon?: string; display_name?: string; address?: Record<string, string> };
const area = (a?: Record<string, string>) => a ? (a.neighbourhood ?? a.suburb ?? a.quarter ?? a.city_district ?? a.village ?? a.town ?? a.city ?? null) : null;
const city = (a?: Record<string, string>) => a ? (a.city ?? a.town ?? a.state ?? null) : null;

async function nominatim(path: string): Promise<Nom | null> {
  try {
    const r = await fetch('https://nominatim.openstreetmap.org/' + path, { headers: { 'User-Agent': UA, 'Accept-Language': 'en' } });
    if (!r.ok) return null;
    const j = await r.json();
    return Array.isArray(j) ? j[0] ?? null : j;
  } catch { return null; }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (!(await userFrom(req))) return json({ error: 'sign in' }, 401);
  const { input, country } = await req.json();
  if (!input || typeof input !== 'string' || input.length > 1000) return json({ error: 'input' }, 400);

  const link = input.match(/https?:\/\/\S+/)?.[0] ?? null;
  let url: string | null = null, name: string | null = null, lat: number | null = null, lng: number | null = null;
  if (link) {
    try { url = await follow(link); ({ name, lat, lng } = parse(url)); } catch { url = link; }
  }
  const words = input.replace(link ?? '', '').trim();
  let hit: Nom | null = null;
  if (lat != null && lng != null) {
    hit = await nominatim(`reverse?format=jsonv2&addressdetails=1&zoom=18&lat=${lat}&lon=${lng}`);
  } else {
    const q = name || words;
    if (q) {
      const cc = country === 'LB' ? 'lb' : country === 'KSA' ? 'sa' : 'ae';
      hit = await nominatim(`search?format=jsonv2&addressdetails=1&limit=1&countrycodes=${cc}&q=${encodeURIComponent(q)}`)
        ?? await nominatim(`search?format=jsonv2&addressdetails=1&limit=1&q=${encodeURIComponent(q)}`);
      if (hit?.lat) { lat = Number(hit.lat); lng = Number(hit.lon); }
    }
  }
  const a = area(hit?.address), c = city(hit?.address);
  return json({
    name: name ?? hit?.name ?? (words || null),
    lat, lng,
    area: a && c && a !== c ? `${a}, ${c}` : a ?? c,
    address: hit?.display_name?.split(',').slice(0, 4).join(',').trim() ?? null,
    osm_type: hit?.type ?? null,
    country_code: hit?.address?.country_code ?? null,
    url: url ?? null,
  });
});
