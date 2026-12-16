import { useState } from 'react';
import { Plus, MapPin, Navigation, Trash2, UtensilsCrossed, Coffee, Wine, Music, Dumbbell, Umbrella, Trees, BedDouble, ShoppingBag, Landmark, Camera, Sparkles, Check } from 'lucide-react';
import { all, remove, update, useStore } from '../lib/store';
import { findPlace, googleMapsUrl, mapEmbedUrl, savePlace, TYPE_LABEL, type FoundPlace } from '../lib/places';
import { Empty, Header, Sheet, go, toast } from '../components/ui';
import type { Country, Place, PlaceType } from '../lib/types';

export const TYPE_ICON: Record<PlaceType, typeof MapPin> = {
  restaurant: UtensilsCrossed, cafe: Coffee, bar: Wine, club: Music, gym: Dumbbell, beach: Umbrella, park: Trees,
  hotel: BedDouble, shop: ShoppingBag, museum: Landmark, sight: Camera, spa: Sparkles, other: MapPin,
};
const TYPE_TONE: Partial<Record<PlaceType, string>> = { restaurant: 'amber', cafe: 'amber', bar: 'violet', club: 'violet', gym: 'green', beach: 'blue', park: 'green', hotel: 'blue', museum: 'grey', sight: 'grey' };
const tone = (t: PlaceType) => TYPE_TONE[t] ?? 'grey';

/** Add-place sheet, also opened from capture, Ask and Android's Share menu. */
export function AddPlace({ input, country, onClose }: { input: string | null; country: Country; onClose: () => void }) {
  const [text, setText] = useState('');
  const [found, setFound] = useState<FoundPlace | null>(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [started, setStarted] = useState<string | null>(null);

  const look = async (q: string) => {
    if (!q.trim()) return;
    setBusy(true);
    setFound(await findPlace(q, country));
    setBusy(false);
  };
  if (input && started !== input) { setStarted(input); setText(input); void look(input); }
  const close = () => { setText(''); setFound(null); setNote(''); setStarted(null); onClose(); };
  const save = async () => {
    if (!found) return;
    const p = await savePlace(found, note.trim() || null);
    toast(`Added ${p.name} to Places`);
    close();
    go('#places');
  };

  return (
    <Sheet open={input !== null} onClose={close} title="Add a place">
      {!found && <>
        <div className="field"><textarea autoFocus placeholder="Paste a Google Maps link, or type a name and area" style={{ minHeight: 80 }} value={text} onChange={(e) => setText(e.target.value)} /></div>
        <button className="btn primary block" disabled={busy || !text.trim()} onClick={() => look(text)}>{busy ? 'Looking it up…' : 'Find it'}</button>
        <p className="small muted" style={{ marginBottom: 0 }}>Tip: in Google Maps, tap Share → On It.</p>
      </>}
      {found && <>
        <div className="row-item" style={{ boxShadow: 'none', background: 'var(--surface-2)' }}>
          <div className={`dot ${tone(found.type)}`}>{(() => { const I = TYPE_ICON[found.type]; return <I size={18} />; })()}</div>
          <div className="main">
            <input className="input" style={{ fontWeight: 600, width: '100%', background: 'transparent', border: 0, padding: 0 }} value={found.name} onChange={(e) => setFound({ ...found, name: e.target.value })} aria-label="Name" />
            <div className="s">{[found.area, found.lat != null ? 'Location found' : 'No location yet'].filter(Boolean).join(' · ')}</div>
          </div>
        </div>
        <div className="field" style={{ marginTop: 12 }}><label>Type</label>
          <select value={found.type} onChange={(e) => setFound({ ...found, type: e.target.value as PlaceType })}>
            {(Object.keys(TYPE_LABEL) as PlaceType[]).map((t) => <option key={t} value={t}>{TYPE_LABEL[t]}</option>)}
          </select></div>
        <div className="field"><label>Note (optional)</label><input placeholder="e.g. try the brunch, book ahead" value={note} onChange={(e) => setNote(e.target.value)} /></div>
        <div className="row"><button className="btn soft" onClick={() => setFound(null)}>Back</button><button className="btn primary grow" onClick={save}>Save place</button></div>
      </>}
    </Sheet>
  );
}

export function Places({ placeId, onAdd }: { placeId?: string; onAdd: () => void }) {
  useStore();
  const [type, setType] = useState<PlaceType | 'all'>('all');
  const [been, setBeen] = useState(false);
  const places = all('places');
  if (placeId) {
    const p = places.find((x) => x.id === placeId);
    return p ? <PlaceDetail p={p} /> : <div className="screen"><Header title="Place" back="#places" /><div className="card"><Empty>This place was removed.</Empty></div></div>;
  }
  const pool = places.filter((p) => p.visited === been);
  const types = [...new Set(pool.map((p) => p.type))].sort((a, b) => TYPE_LABEL[a].localeCompare(TYPE_LABEL[b]));
  const shown = pool.filter((p) => type === 'all' || p.type === type).sort((a, b) => b.created_at.localeCompare(a.created_at));

  return (
    <div className="screen">
      <Header title="Places" back="#more" right={<button className="round" aria-label="Add a place" onClick={onAdd}><Plus size={22} /></button>} />
      <div className="tabs">
        <button className={!been ? 'on' : ''} onClick={() => { setBeen(false); setType('all'); }}>To visit</button>
        <button className={been ? 'on' : ''} onClick={() => { setBeen(true); setType('all'); }}>Been there</button>
      </div>
      {types.length > 1 && <div className="chips-row">
        <button className={`chip-btn ${type === 'all' ? 'on' : ''}`} onClick={() => setType('all')}>All {pool.length}</button>
        {types.map((t) => <button key={t} className={`chip-btn ${type === t ? 'on' : ''}`} onClick={() => setType(t)}>{TYPE_LABEL[t]} {pool.filter((p) => p.type === t).length}</button>)}
      </div>}
      {shown.length ? shown.map((p) => {
        const I = TYPE_ICON[p.type];
        return (
          <a key={p.id} href={'#places/' + p.id} className="row-item">
            <div className={`dot ${tone(p.type)}`}><I size={17} /></div>
            <div className="main"><div className="t">{p.name}</div><div className="s">{[TYPE_LABEL[p.type], p.area].filter(Boolean).join(' · ')}</div></div>
          </a>
        );
      }) : <div className="card"><Empty>{been ? 'Places you mark as visited show up here.' : <>No places yet.<br />Paste a Google Maps link to your PA, or share a place from Google Maps to On It.</>}</Empty></div>}
    </div>
  );
}

function PlaceDetail({ p }: { p: Place }) {
  const [note, setNote] = useState(p.note ?? '');
  const I = TYPE_ICON[p.type];
  return (
    <div className="screen">
      <Header title={p.name} back="#places" />
      {p.lat != null && p.lng != null
        ? <iframe className="map" title={`Map of ${p.name}`} src={mapEmbedUrl(p.lat, p.lng)} loading="lazy" />
        : <div className="card tint-blue small">No pin for this place yet. Open in Google Maps to find it.</div>}
      <div className="card" style={{ marginTop: 12 }}>
        <div className="row"><div className={`dot ${tone(p.type)}`}><I size={18} /></div>
          <div className="grow"><div style={{ fontWeight: 600 }}>{TYPE_LABEL[p.type]}</div><div className="small muted">{p.address ?? p.area ?? 'Address not known'}</div></div></div>
      </div>
      <div className="row" style={{ marginTop: 12 }}>
        <a className="btn primary grow" href={googleMapsUrl(p)} target="_blank" rel="noreferrer"><Navigation size={18} />Open in Google Maps</a>
      </div>
      <div className="row" style={{ marginTop: 10 }}>
        <button className={`btn ${p.visited ? 'primary' : 'soft'} grow`} onClick={() => { void update('places', p.id, { visited: !p.visited }); toast(p.visited ? 'Back on your list' : 'Marked as visited'); }}><Check size={18} />{p.visited ? 'Been there' : 'Mark as been there'}</button>
      </div>
      <div className="card" style={{ marginTop: 12 }}>
        <div className="field" style={{ marginBottom: 10 }}><label>Type</label>
          <select value={p.type} onChange={(e) => update('places', p.id, { type: e.target.value as PlaceType })}>
            {(Object.keys(TYPE_LABEL) as PlaceType[]).map((t) => <option key={t} value={t}>{TYPE_LABEL[t]}</option>)}
          </select></div>
        <div className="field" style={{ marginBottom: 0 }}><label>Note</label>
          <textarea placeholder="What to order, who recommended it…" value={note} onChange={(e) => setNote(e.target.value)} onBlur={() => note !== (p.note ?? '') && update('places', p.id, { note: note.trim() || null })} /></div>
      </div>
      <button className="btn ghost block" style={{ marginTop: 14, color: 'var(--red)' }} onClick={async () => { await remove('places', p.id); toast('Place removed'); go('#places'); }}><Trash2 size={17} />Remove place</button>
    </div>
  );
}
