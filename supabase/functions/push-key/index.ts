// Returns the public push key the app needs to turn on notifications (public by design).
import { admin, cors, json } from '../_shared/common.ts';
import { vapidKeys } from '../_shared/push.ts';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  const { publicKey } = await vapidKeys(admin());
  return json({ publicKey });
});
