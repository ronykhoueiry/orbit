import { useEffect, useRef, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { BottomBar } from './components/BottomBar';
import { CaptureSheet } from './components/CaptureSheet';
import { Toaster, go, useRoute } from './components/ui';
import { getSettings, loadAll, useStore } from './lib/store';
import { currentCountry } from './lib/country';
import { refreshRates } from './lib/rates';
import { isQuestion } from './lib/ask';
import { startListening, voiceSupported } from './lib/voice';
import { supabase } from './lib/supabase';
import { Home } from './screens/Home';
import { Tasks } from './screens/Tasks';
import { Docs } from './screens/Docs';
import { Ask } from './screens/Ask';
import { More } from './screens/More';
import { Money } from './screens/Money';
import { Travel } from './screens/Travel';
import { Meetings } from './screens/Meetings';
import { Lists } from './screens/Lists';
import { Notes } from './screens/Notes';
import { Expiry } from './screens/Expiry';
import { Settings } from './screens/Settings';
import { SignIn } from './screens/SignIn';
import { Mic } from 'lucide-react';

function useTheme() {
  const [theme, setTheme] = useState(() => localStorage.getItem('onhand:theme') ?? (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'));
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem('onhand:theme', theme);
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
  useEffect(() => { void refreshRates(); }, []);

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
  const [listening, setListening] = useState(false);
  const [heard, setHeard] = useState('');
  const stop = useRef<() => void>();
  const s = getSettings();
  const country = currentCountry(s.home_country, s.travel_override);

  // Hold the green button: speak; release: questions go to Ask, everything else is captured.
  const holdStart = () => {
    if (!voiceSupported) { go('#ask'); return; }
    setHeard(''); setListening(true);
    stop.current = startListening((t, final) => {
      setHeard(t);
      if (final) {
        setListening(false);
        if (!t) return;
        if (isQuestion(t)) { setPendingAsk(t); go('#ask'); } else setCapture(t);
      }
    }, () => setListening(false));
  };
  const holdEnd = () => stop.current?.();

  let screen;
  switch (route) {
    case 'tasks': screen = <Tasks />; break;
    case 'docs': screen = <Docs country={country} docId={arg} />; break;
    case 'ask': screen = <Ask pending={pendingAsk} onPendingUsed={() => setPendingAsk(null)} onCapture={setCapture} />; break;
    case 'more': screen = <More country={country} />; break;
    case 'money': screen = <Money country={country} />; break;
    case 'travel': screen = <Travel country={country} />; break;
    case 'meetings': screen = <Meetings />; break;
    case 'lists': screen = <Lists listId={arg} />; break;
    case 'notes': screen = <Notes />; break;
    case 'expiry': screen = <Expiry />; break;
    case 'settings': screen = <Settings theme={theme} setTheme={setTheme} />; break;
    default: screen = <Home country={country} />;
  }

  return (
    <div className="app">
      <main key={route}>{screen}</main>
      <BottomBar route={route} listening={listening} onAskTap={() => go('#ask')} onHoldStart={holdStart} onHoldEnd={holdEnd} />
      {listening && (
        <div className="listen" onPointerUp={holdEnd}>
          <div><div className="orb"><Mic size={40} /></div><div className="heard">{heard || 'Listening…'}</div><div className="hint">Release to finish. Ask a question or say what to add.</div></div>
        </div>
      )}
      <CaptureSheet text={capture} country={country} onDone={() => setCapture(null)} />
      <Toaster />
    </div>
  );
}
