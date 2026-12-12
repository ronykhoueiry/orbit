// Docs vault lock using the phone's fingerprint or face unlock (WebAuthn platform authenticator).
// This gates the Docs screen on this device; the files themselves are protected by sign-in and
// row level security on the server, and served only through short-lived signed links.
const CRED_KEY = 'onhand:vault:cred';
const UNLOCK_MS = 5 * 60 * 1000; // stays open 5 minutes
let unlockedAt = 0;

const b64 = (b: ArrayBuffer) => btoa(String.fromCharCode(...new Uint8Array(b)));
const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const rand = (n = 32) => crypto.getRandomValues(new Uint8Array(n));

export async function biometricsAvailable(): Promise<boolean> {
  try { return !!window.PublicKeyCredential && (await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable()); }
  catch { return false; }
}

export const isEnrolled = () => !!localStorage.getItem(CRED_KEY);
export const isUnlocked = () => Date.now() - unlockedAt < UNLOCK_MS;
export const lock = () => { unlockedAt = 0; };

export async function enroll(name: string): Promise<boolean> {
  const cred = (await navigator.credentials.create({
    publicKey: {
      challenge: rand(),
      rp: { name: 'Onhand' },
      user: { id: rand(16), name: name || 'onhand', displayName: name || 'Onhand' },
      pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
      authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required', residentKey: 'discouraged' },
      timeout: 60000,
    },
  })) as PublicKeyCredential | null;
  if (!cred) return false;
  localStorage.setItem(CRED_KEY, b64(cred.rawId));
  unlockedAt = Date.now();
  return true;
}

export async function unlock(): Promise<boolean> {
  const id = localStorage.getItem(CRED_KEY);
  if (!id) return false;
  try {
    const a = await navigator.credentials.get({
      publicKey: { challenge: rand(), allowCredentials: [{ type: 'public-key', id: unb64(id) }], userVerification: 'required', timeout: 60000 },
    });
    if (a) { unlockedAt = Date.now(); return true; }
  } catch { /* cancelled */ }
  return false;
}

export function forget() { localStorage.removeItem(CRED_KEY); lock(); }
