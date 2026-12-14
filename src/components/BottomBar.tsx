import { useRef } from 'react';
import { Home, CheckCircle2, FileLock2, LayoutGrid, Sparkles } from 'lucide-react';

const W = 400; // drawing width; the SVG stretches to the bar
const H = 100;
// Bar background with a smooth notch cut around the raised Ask button.
const NOTCH = `M0 0 H${W / 2 - 52} C${W / 2 - 38} 0 ${W / 2 - 38} 38 ${W / 2} 38 C${W / 2 + 38} 38 ${W / 2 + 38} 0 ${W / 2 + 52} 0 H${W} V${H} H0 Z`;

const MORE = ['more', 'money', 'travel', 'meetings', 'lists', 'notes', 'expiry', 'prefs'];

export function BottomBar({ route, onAskTap, onHoldStart, listening }: {
  route: string; onAskTap: () => void; onHoldStart: () => void; listening: boolean;
}) {
  const timer = useRef<number>();
  const held = useRef(false);
  const down = (e: React.PointerEvent) => {
    try { (e.currentTarget as Element).setPointerCapture?.(e.pointerId); } catch { /* not all phones allow it; the hold still works */ }
    held.current = false;
    timer.current = window.setTimeout(() => { held.current = true; navigator.vibrate?.(15); onHoldStart(); }, 320);
  };
  // A short tap opens Ask; a hold has already started listening, so lifting the finger does nothing.
  const up = () => {
    clearTimeout(timer.current);
    if (!held.current) onAskTap();
    held.current = false;
  };
  // Android may cancel the press (finger moved, permission prompt): never stop listening because of it.
  const cancel = () => { clearTimeout(timer.current); held.current = false; };
  const on = (r: string) => (r === 'more' ? MORE.includes(route) : route === r) ? 'on' : '';

  return (
    <nav className="bar" aria-label="Main">
      <div className="bar-inner">
        <svg className="bar-bg" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden="true"><path d={NOTCH} /></svg>
        <div className="bar-items">
          <a href="#home" className={on('home')}><Home size={22} strokeWidth={1.8} />Home</a>
          <a href="#tasks" className={on('tasks')}><CheckCircle2 size={22} strokeWidth={1.8} />Tasks</a>
          <span />
          <a href="#docs" className={on('docs')}><FileLock2 size={22} strokeWidth={1.8} />Docs</a>
          <a href="#more" className={on('more')}><LayoutGrid size={22} strokeWidth={1.8} />More</a>
        </div>
        <button
          className={`ask-btn ${listening ? 'listening' : ''}`}
          aria-label="Ask or add. Tap to type, hold to speak."
          onPointerDown={down} onPointerUp={up} onPointerCancel={cancel} onContextMenu={(e) => e.preventDefault()}
        >
          <Sparkles size={26} strokeWidth={1.9} />
        </button>
        <span className="ask-label" aria-hidden="true">Ask</span>
      </div>
    </nav>
  );
}
