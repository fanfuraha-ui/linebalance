// Deployment settings. Leave SUPABASE_URL empty to run fully on the tablet
// (demo, paper study, or a factory with no server yet).
export const CONFIG = {
  SUPABASE_URL: '', // e.g. https://abcd1234.supabase.co
  SUPABASE_ANON_KEY: '', // public anon key; row-level security protects the data
  FACTORY_JOIN_CODE: '', // printed on the setup sheet; links this tablet to a factory
  SYNC_INTERVAL_MS: 30_000,
};
