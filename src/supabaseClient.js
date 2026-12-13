import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

// Same project, same anon/publishable key the iOS app already ships with —
// safe to embed client-side; every table it can reach is protected by
// row-level security tied to the authenticated session, not this key.
const SUPABASE_URL = 'https://jgokrdcduiqdxcnsbcdb.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_SKuXoc09J5HmG_ZpuOpYYg_WO7rDmFG';

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
