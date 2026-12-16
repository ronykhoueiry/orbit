import { useEffect, useRef, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { BottomBar } from './components/BottomBar';
import { CaptureSheet } from './components/CaptureSheet';
import { Toaster, go, toast, useRoute } from './components/ui';
import { getSettings, loadAll, useStore } from './lib/store';
import { currentCountry } from './lib/country';
import { isQuestion } from './lib/ask';
import { isMapsLink } from './lib/places';
import { runNudge } from './lib/nudges';
import { startListening, voiceErrorText, voiceSupported } from './lib/voice';
import { supabase } from './lib/supabase';
import { Home } from './screens/Home';
import { Tasks } from './screens/Tasks';
import { Docs } from './screens/Docs';
import { Ask } from './screens/Ask';
import { More } from './screens/More';
import { Travel } from './screens/Travel';
import { Meetings } from './screens/Meetings';
import { Lists } from './screens/Lists';
import { Notes } from './screens/Notes';
import { Expiry } from './screens/Expiry';
import { Settings } from './screens/Settings';
import { Places, AddPlace } from './screens/Places';
import { SignIn } from './screens/SignIn';
import { Mic } from 'lucide-react';

function useTheme() {
  const [theme, setTheme] = useState(() => localStorage.getItem('onit:theme') ?? (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'));
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem('onit:theme', theme);
    document.querySelector('meta[name=theme-color]')?.setAttribute('content', theme === 'dark' ? '#0e1310' : '#f5f7f5');
  }, [theme]);
  return [theme, setTheme] as const;
}

export function App() {
  const [session, setSession] = useState<Session | null | undefined>(supabase ? undefined : null);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    if (!supabase) { loadAll().then(() => setReady(true)); return; }
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);
  useEffect(() => { if (supabase && session) loadAll().then(() => setReady(true)); }, [session?.user.id]);

  if (supabase && session === null) return <div className="app"><SignIn /></div>;
  if (!ready) return <div className="app" />;
  return <Shell />;
}

function Shell() {
  useStore();
  const [route, arg] = useRoute();
  const [theme, setTheme] = useTheme();
  const [capture, setCapture] = useState<string | null>(null);
  const [pendingAsk, setPendingAsk] = useState<string | null>(null);
  const [placeInput, setPlaceInput] = useState<string | null>(null);
  const [listening, setListening] = useState(false);
  const [heard, setHeard] = useState('');
  const [voiceErr, setVoiceErr] = useState<string | null>(null);
  const stop = useRef<() => void>();
  const s = getSettings();

  // Text shared from another app (Android Share → On It) arrives as ?title=&text=&url=.
  useEffect(() => {
    const q = new URLSearchParams(location.search);
    const shared = [q.get('title'), q.get('text'), q.get('url')].filter(Boolean).join(' ').trim();
    if (!shared) return;
    history.replaceState(null, '', location.pathname + location.hash);
    routeText(shared);
  }, []);
  // A notification's Yes button opens #nudge/<id>/yes: do it, then show Home.
  useEffect(() => {
    if (route !== 'nudge' || !arg) return;
    const id = arg;
    go('#home');
    void runNudge(id).then(toast);
  }, [route, arg]);
  /** Where a spoken, typed or shared line goes: a Maps link to Places, a question to the PA, anything else to capture. */
  const routeText = (t: string) => {
    if (isMapsLink(t)) setPlaceInput(t);
    else if (isQuestion(t)) { setPendingAsk(t); go('#ask'); }
    else setCapture(t);
  };
  const country = currentCountry(s.home_country, s.travel_override);

  // Hold the green button: listening opens and stays open until you pause or tap Done
  // (lifting the finger does not stop it: Android often cancels long presses on its own).
  // Questions then go to Ask; everything else is captured.
  const holdStart = () => {
    if (!voiceSupported) { go('#ask'); return; }
    if (listening) return;
    setHeard(''); setVoiceErr(null); setListening(true);
    stop.current = startListening((t, final) => {
      setHeard(t);
      if (final && t) {
        setListening(false);
        routeText(t);
      }
    }, (err) => { const msg = voiceErrorText(err); if (msg) setVoiceErr(msg); else setListening(false); });
  };
  const doneListening = () => { if (voiceErr) { setListening(false); setVoiceErr(null); } else stop.current?.(); };
  const cancelListening = () => { stop.current = undefined; setListening(false); setVoiceErr(null); };

  let screen;
  switch (route) {
    case 'tasks': screen = <Tasks />; break;
    case 'docs': screen = <Docs country={country} docId={arg} />; break;
    case 'ask': screen = <Ask pending={pendingAsk} onPendingUsed={() => setPendingAsk(null)} onCapture={setCapture} onPlace={setPlaceInput} />; break;
    case 'more': screen = <More country={country} />; break;
    case 'travel': screen = <Travel country={country} />; break;
    case 'meetings': screen = <Meetings />; break;
    case 'lists': screen = <Lists listId={arg} />; break;
    case 'notes': screen = <Notes />; break;
    case 'expiry': screen = <Expiry />; break;
    case 'places': screen = <Places placeId={arg} onAdd={() => setPlaceInput('')} />; break;
    case 'prefs': screen = <Settings theme={theme} setTheme={setTheme} />; break;
    default: screen = <Home country={country} />;
  }

  return (
    <div className="app">
      <main key={route}>{screen}</main>
      <BottomBar route={route} listening={listening} onAskTap={() => go('#ask')} onHoldStart={holdStart} />
      {listening && (
        <div className="listen" role="dialog" aria-label="Listening">
          <div>
            <div className={`orb ${voiceErr ? 'off' : ''}`}><Mic size={40} /></div>
            <div className="heard">{voiceErr ?? (heard || 'Listening…')}</div>
            {!voiceErr && <div className="hint">Speak, then pause or tap Done. Ask a question or say what to add.</div>}
            <div className="row" style={{ justifyContent: 'center', gap: 10, marginTop: 22 }}>
              <button className="btn soft" onClick={cancelListening}>Cancel</button>
              {voiceErr ? <button className="btn primary" onClick={() => { cancelListening(); setTimeout(holdStart, 50); }}>Try again</button>
                : <button className="btn primary" onClick={doneListening}>Done</button>}
            </div>
          </div>
        </div>
      )}
      <AddPlace input={placeInput} country={country} onClose={() => setPlaceInput(null)} />
      <CaptureSheet text={capture} country={country} onDone={() => setCapture(null)} />
      <Toaster />
    </div>
  );
}
