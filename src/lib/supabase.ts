// The app now runs on a local SQLite database instead of hosted Supabase.
// `supabaseAdmin` keeps the same name + query-builder API (see ./db.ts) so
// every existing API route and server component works without changes.
//
// To go back to hosted Supabase, restore the @supabase/supabase-js client
// here and the NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY env vars.
export { supabaseAdmin } from "./db";
