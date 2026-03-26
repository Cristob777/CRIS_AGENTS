import { createBrowserClient } from '@supabase/ssr'
import type { SupabaseClient } from '@supabase/supabase-js'

/** Browser client — only when public env vars exist (avoids build failure on Vercel before env is set). */
export function createBrowserSupabase(): SupabaseClient | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim()
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim()
  if (!url || !key) return null
  return createBrowserClient(url, key)
}

/** @deprecated Prefer createBrowserSupabase() in UI that must tolerate missing env at build time. */
export function createClient(): SupabaseClient {
  const client = createBrowserSupabase()
  if (!client) {
    throw new Error(
      '@supabase/ssr: Your project\'s URL and API key are required to create a Supabase client! ' +
        'Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY.',
    )
  }
  return client
}
