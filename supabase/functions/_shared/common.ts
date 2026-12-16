// Shared bits for On It's edge functions.
import Anthropic from 'npm:@anthropic-ai/sdk@^1.20';
import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2';

export const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

export const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

/** Claude is only called when the app cannot answer on its own, and then the smallest model is used.
 *  The model is a setting (secret CLAUDE_MODEL) so it can be changed without a deploy. */
export const MODEL = Deno.env.get('CLAUDE_MODEL') ?? 'claude-haiku-5-5';
// Built even before the key is set, so functions start; calls then fail and the app uses its built-in fallback.
export const claude = new Anthropic({ apiKey: Deno.env.get('ANTHROPIC_API_KEY') ?? 'not-set' });

/** Service-role client: only for server jobs (daily notifications). */
export const admin = () => createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);

/** Returns the signed-in user for this request, or null. */
export async function userFrom(req: Request): Promise<{ id: string; client: SupabaseClient } | null> {
  const auth = req.headers.get('Authorization');
  if (!auth) return null;
  const client = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, { global: { headers: { Authorization: auth } } });
  const { data } = await client.auth.getUser();
  return data.user ? { id: data.user.id, client } : null;
}

/** First text block of a response, or '' (checks for a refusal first). */
export function textOf(msg: Anthropic.Message): string {
  if (msg.stop_reason === 'refusal') return '';
  for (const b of msg.content) if (b.type === 'text') return b.text;
  return '';
}
