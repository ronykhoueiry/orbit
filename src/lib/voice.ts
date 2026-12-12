// Hold-to-speak using the browser's speech recognition (Chrome on Android supports it).
type Rec = any;
const SR: any = (typeof window !== 'undefined') && ((window as any).SpeechRecognition || (window as any).webkitSpeechRecognition);
export const voiceSupported = !!SR;

export function startListening(onText: (text: string, final: boolean) => void, onEnd: () => void, lang = 'en-US'): () => void {
  if (!SR) { onEnd(); return () => {}; }
  const rec: Rec = new SR();
  rec.lang = lang; rec.interimResults = true; rec.continuous = true;
  let finalText = '';
  rec.onresult = (e: any) => {
    let interim = '';
    for (let i = e.resultIndex; i < e.results.length; i++) {
      const r = e.results[i];
      if (r.isFinal) finalText += r[0].transcript; else interim += r[0].transcript;
    }
    onText((finalText + interim).trim(), false);
  };
  rec.onend = () => { onText(finalText.trim(), true); onEnd(); };
  rec.onerror = () => {};
  rec.start();
  return () => { try { rec.stop(); } catch { /* already stopped */ } };
}
