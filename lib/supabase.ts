import { createBrowserClient } from "@supabase/ssr"
import type { Database } from "@/lib/database.types"

import { demoFetch } from "./demo"

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!

if (!supabaseUrl || !supabaseAnonKey) {
}

export const supabase = process.env.NEXT_PUBLIC_DEMO === "1"
  ? createBrowserClient<Database>("https://atlas-demo.invalid", "guest", {
      global: { fetch: demoFetch }, auth: { persistSession: false, autoRefreshToken: false }
    })
  : createBrowserClient<Database>(supabaseUrl, supabaseAnonKey)

