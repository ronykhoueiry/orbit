// Push notifications: the morning summary, reminders and expiry warnings are sent by the server
// (edge function "morning-summary"), so they arrive even when the app is closed.
import { supabase } from './supabase';

/** The server makes the push key pair itself; the app asks for the public half. */
async function publicKey(): Promise<string> {
  const { data, error } = await supabase!.functions.invoke('push-key', { method: 'GET' });
  if (error || !data?.publicKey) throw error ?? new Error('no key');
  return data.publicKey as string;
}

function keyBytes(base64: string) {
  const pad = '='.repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + pad).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

export const pushSupported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
export const pushReady = () => pushSupported() && !!supabase;

export async function enablePush(): Promise<'on' | 'denied' | 'unavailable'> {
  if (!pushReady()) return 'unavailable';
  const perm = await Notification.requestPermission();
  if (perm !== 'granted') return 'denied';
  const reg = await navigator.serviceWorker.ready;
  const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(await publicKey()) }));
  const json = sub.toJSON();
  await supabase!.from('push_subscriptions').upsert({
    endpoint: json.endpoint, p256dh: json.keys?.p256dh, auth: json.keys?.auth,
    tz: Intl.DateTimeFormat().resolvedOptions().timeZone,
  }, { onConflict: 'endpoint' });
  return 'on';
}

/** A local test notification so he can see what it looks like. */
export async function testNotification(body: string) {
  if (!('Notification' in window)) return;
  if (Notification.permission !== 'granted' && (await Notification.requestPermission()) !== 'granted') return;
  const reg = await navigator.serviceWorker?.ready;
  const opts = { body, icon: 'icons/icon-192.png', badge: 'icons/icon-192.png', data: { url: './#home' } };
  if (reg) reg.showNotification('Good morning', opts); else new Notification('Good morning', opts);
}
