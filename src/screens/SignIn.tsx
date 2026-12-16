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
        <h1 className="center row" style={{ margin: '0 0 6px', fontSize: 28, justifyContent: 'center', gap: 10 }}>
          <svg width="36" height="36" viewBox="16 22 76 56" aria-hidden="true"><path d="M20 26h18l24 24-24 24H20l24-24z" fill="#1e8e5a" /><path d="M46 26h18l24 24-24 24H46l24-24z" fill="#1e8e5a" opacity=".55" /></svg>
          On It</h1>
        <p className="center muted" style={{ marginTop: 0 }}>Your personal assistant. On it, so you don't have to be.</p>
        {sent ? <div className="card center">Check your email and tap the sign-in link.</div> : <>
          <div className="field"><input type="email" inputMode="email" autoComplete="email" placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && send()} /></div>
          <button className="btn primary block" onClick={send} disabled={!email.includes('@')}><Mail size={18} />Email me a sign-in link</button>
          {err && <p className="small" style={{ color: 'var(--red)' }}>{err}</p>}
        </>}
      </div>
    </div>
  );
}
