// Speech to text using the browser's speech recognition (Chrome on Android supports it).
// Listening ends when the person stops talking, or when stop() is called (the Done button).
// It does not depend on keeping a finger on the screen: Android often cancels long presses.
const SR: any = (typeof window !== 'undefined') && ((window as any).SpeechRecognition || (window as any).webkitSpeechRecognition);
export const voiceSupported = !!SR;

/** Why listening stopped without words, in plain language (null when there is nothing to say). */
export function voiceErrorText(code: string | null): string | null {
  if (!code || code === 'aborted') return null;
  if (code === 'not-allowed' || code === 'service-not-allowed') return 'On It can\'t use the microphone. In Chrome: ⋮ → Settings → Site settings → Microphone, and allow this site.';
  if (code === 'no-speech') return 'I didn\'t hear anything. Try again and speak after the beep.';
  if (code === 'network') return 'Speech needs an internet connection. Try again or type instead.';
  if (code === 'audio-capture') return 'No microphone found.';
  return 'Listening stopped. Try again or type instead.';
}

export function startListening(onText: (text: string, final: boolean) => void, onEnd: (error: string | null) => void, lang = 'en-US'): () => void {
  if (!SR) { onEnd('unsupported'); return () => {}; }
  const rec = new SR();
  // Not "continuous": Android repeats words in continuous mode; one phrase, ending on a pause, is reliable.
  rec.lang = lang; rec.interimResults = true; rec.continuous = false; rec.maxAlternatives = 1;
  let text = '';
  let error: string | null = null;
  rec.onresult = (e: any) => {
    // Rebuild from all results each time so nothing is counted twice.
    text = Array.from(e.results as ArrayLike<any>).map((r: any) => r[0].transcript).join(' ').replace(/\s+/g, ' ').trim();
    onText(text, false);
  };
  rec.onerror = (e: any) => { error = e?.error ?? 'error'; };
  rec.onend = () => { onText(text, true); onEnd(text ? null : error); };
  try { rec.start(); } catch { onEnd('error'); }
  return () => { try { rec.stop(); } catch { /* already stopped */ } };
}
