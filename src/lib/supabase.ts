import { createClient, SupabaseClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

/** null when the app runs in demo mode (no Supabase project configured yet). */
export const supabase: SupabaseClient | null = url && key ? createClient(url, key) : null;
export const demoMode = !supabase;

/** Calls a Supabase edge function. Throws when in demo mode or on error. */
export async function callFunction<T>(name: string, body: Record<string, unknown>): Promise<T> {
  if (!supabase) throw new Error('demo');
  const { data, error } = await supabase.functions.invoke(name, { body });
  if (error) throw error;
  return data as T;
}
