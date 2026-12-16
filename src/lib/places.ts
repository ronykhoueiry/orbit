// Places to visit. A Google Maps link or a few words becomes a saved place, for free:
// no web search and no Claude. The server follows short Maps links and looks the place up on
// OpenStreetMap (free) for its area; the type comes from the simple rules below.
import { callFunction } from './supabase';
import { insert } from './store';
import type { Country, Place, PlaceType } from './types';

export const TYPE_LABEL: Record<PlaceType, string> = {
  restaurant: 'Restaurant', cafe: 'Café', bar: 'Bar', club: 'Club', gym: 'Gym', beach: 'Beach', park: 'Park',
  hotel: 'Hotel', shop: 'Shop', museum: 'Museum', sight: 'Sight', spa: 'Spa', other: 'Other',
};

// Checked in order: the first match wins.
const RULES: [PlaceType, RegExp][] = [
  ['gym', /\b(gym|fitness|crossfit|yoga|pilates|boxing|martial|climb|padel|tennis|sports? club|f45|barry'?s|leisure cent)/i],
  ['spa', /\b(spa|massage|hammam|wellness|salon|barber|nails?)\b/i],
  ['cafe', /\b(caf[eé]|coffee|espresso|roaster|bakery|patisserie|boulangerie|tea ?house|brunch|juice)/i],
  ['bar', /\b(bar|pub|lounge|rooftop|speakeasy|brewery|wine|cocktail|taproom|tavern)\b/i],
  ['club', /\b(night ?club|club|disco)\b/i],
  ['restaurant', /\b(restaurant|bistro|brasserie|grill|kitchen|steak|sushi|pizza|pizzeria|burger|shawarma|manakish|trattoria|osteria|diner|eatery|ramen|noodle|tapas|taverna|mezze|dining|food|fast ?food|seafood|bbq|chicken)/i],
  ['hotel', /\b(hotel|resort|inn|hostel|suites|motel|lodge|guest ?house|airbnb)\b/i],
  ['beach', /\b(beach|plage|shore|seaside|marina beach|beach club)\b/i],
  ['park', /\b(park|garden|nature|reserve|trail|hike|hiking|mountain|valley|forest|waterfall|lake|camp)/i],
  ['museum', /\b(museum|gallery|exhibition|art cent|louvre|theatre|theater|opera|cinema)/i],
  ['shop', /\b(mall|souk|souq|market|shop|store|boutique|outlet|supermarket)\b/i],
  ['sight', /\b(tower|mosque|church|cathedral|castle|fort|palace|ruins|temple|old town|viewpoint|landmark|burj|monument|citadel|souk)/i],
];

// OpenStreetMap categories → our types.
const OSM: Record<string, PlaceType> = {
  restaurant: 'restaurant', fast_food: 'restaurant', food_court: 'restaurant', cafe: 'cafe', ice_cream: 'cafe',
  bar: 'bar', pub: 'bar', biergarten: 'bar', nightclub: 'club', fitness_centre: 'gym', sports_centre: 'gym',
  beach: 'beach', beach_resort: 'beach', park: 'park', garden: 'park', nature_reserve: 'park', peak: 'park',
  hotel: 'hotel', hostel: 'hotel', guest_house: 'hotel', resort: 'hotel', motel: 'hotel', apartment: 'hotel',
  mall: 'shop', supermarket: 'shop', marketplace: 'shop', department_store: 'shop', clothes: 'shop',
  museum: 'museum', gallery: 'museum', arts_centre: 'museum', theatre: 'museum', cinema: 'museum',
  attraction: 'sight', viewpoint: 'sight', monument: 'sight', castle: 'sight', place_of_worship: 'sight', ruins: 'sight',
  spa: 'spa', beauty: 'spa', massage: 'spa', hairdresser: 'spa',
};

/** The type of a place from its name, words he said, and (when known) its OpenStreetMap category. */
export function placeType(text: string, osmType?: string | null): PlaceType {
  for (const [type, re] of RULES) if (re.test(text)) return type;
  if (osmType && OSM[osmType]) return OSM[osmType];
  return 'other';
}

const MAPS = /https?:\/\/(?:maps\.app\.goo\.gl|goo\.gl\/maps|(?:www\.)?google\.[a-z.]+\/maps|maps\.google\.[a-z.]+|g\.co\/kgs)\S*/i;
export const mapsLink = (text: string): string | null => text.match(MAPS)?.[0] ?? null;
export const isMapsLink = (text: string) => !!mapsLink(text);

/** Reads name and coordinates from a full Google Maps address (no network). */
export function parseMapsUrl(url: string): { name: string | null; lat: number | null; lng: number | null } {
  let name: string | null = null, lat: number | null = null, lng: number | null = null;
  try {
    const u = new URL(url);
    const place = u.pathname.match(/\/maps\/place\/([^/]+)/);
    if (place) name = decodeURIComponent(place[1].replace(/\+/g, ' '));
    const q = u.searchParams.get('q') ?? u.searchParams.get('query');
    if (!name && q && !/^-?\d+(\.\d+)?,\s*-?\d+(\.\d+)?$/.test(q)) name = q.replace(/\+/g, ' ');
    const exact = url.match(/!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/); // the pin itself
    const at = url.match(/@(-?\d+\.\d+),(-?\d+\.\d+)/); // the map's centre
    const ll = (q ?? '').match(/^(-?\d+\.\d+),\s*(-?\d+\.\d+)$/);
    const pick = exact ?? ll ?? at;
    if (pick) { lat = Number(pick[1]); lng = Number(pick[2]); }
  } catch { /* not a URL */ }
  if (name) name = name.split(',')[0].trim();
  return { name, lat, lng };
}

const countryOf = (code?: string | null): Country | null => code === 'ae' ? 'UAE' : code === 'lb' ? 'LB' : code === 'sa' ? 'KSA' : null;

export interface FoundPlace { name: string; type: PlaceType; area: string | null; address: string | null; lat: number | null; lng: number | null; maps_url: string | null; country: Country | null }

/** Turns a pasted link or text into place details. Never fails: falls back to what can be read locally. */
export async function findPlace(input: string, country: Country): Promise<FoundPlace> {
  const link = mapsLink(input);
  const words = input.replace(link ?? '', '').trim();
  let r: { name?: string | null; lat?: number | null; lng?: number | null; area?: string | null; address?: string | null; osm_type?: string | null; country_code?: string | null; url?: string | null } = {};
  try { r = await callFunction('place-link', { input, country }); } catch { /* demo mode or offline */ }
  const local = link ? parseMapsUrl(link) : { name: null, lat: null, lng: null };
  const name = r.name || local.name || words || 'Place';
  return {
    name,
    type: placeType(`${name} ${words}`, r.osm_type),
    area: r.area ?? null,
    address: r.address ?? null,
    lat: r.lat ?? local.lat, lng: r.lng ?? local.lng,
    maps_url: r.url ?? link ?? null,
    country: countryOf(r.country_code) ?? (link ? null : country),
  };
}

export async function savePlace(f: FoundPlace, note: string | null = null): Promise<Place> {
  return insert('places', { ...f, note, visited: false });
}

/** Opens Google Maps at the place (the app on Android). */
export function googleMapsUrl(p: Pick<Place, 'name' | 'lat' | 'lng' | 'maps_url' | 'area'>): string {
  if (p.maps_url) return p.maps_url;
  const q = p.lat != null && p.lng != null ? `${p.lat},${p.lng}` : `${p.name} ${p.area ?? ''}`.trim();
  return 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(q);
}

/** A small free map (OpenStreetMap) around the place. */
export function mapEmbedUrl(lat: number, lng: number): string {
  const d = 0.006;
  return `https://www.openstreetmap.org/export/embed.html?bbox=${lng - d}%2C${lat - d}%2C${lng + d}%2C${lat + d}&layer=mapnik&marker=${lat}%2C${lng}`;
}
