import { useState } from 'react';
import { Mail } from 'lucide-react';
import { supabase } from '../lib/supabase';

export function SignIn() {
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [err, setErr] = useState('');
  const send = async () => {
    setErr('');
    const { error } = await supabase!.auth.signInWithOtp({ email, options: { emailRedirectTo: location.origin + location.pathname, shouldCreateUser: true } });
    if (error) setErr(error.message); else setSent(true);
  };
  return (
    <div className="screen" style={{ display: 'grid', placeItems: 'center', minHeight: '90dvh' }}>
      <div style={{ width: '100%', maxWidth: 360 }}>
        <img src="icons/icon.svg" width={64} height={64} alt="" style={{ display: 'block', margin: '0 auto 18px', borderRadius: 18 }} />
        <h1 className="center" style={{ margin: '0 0 6px', fontSize: 28 }}>Onhand</h1>
        <p className="center muted" style={{ marginTop: 0 }}>Everything you need, on hand.</p>
        {sent ? <div className="card center">Check your email and tap the sign-in link.</div> : <>
          <div className="field"><input type="email" inputMode="email" autoComplete="email" placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && send()} /></div>
          <button className="btn primary block" onClick={send} disabled={!email.includes('@')}><Mail size={18} />Email me a sign-in link</button>
          {err && <p className="small" style={{ color: 'var(--red)' }}>{err}</p>}
        </>}
      </div>
    </div>
  );
}
