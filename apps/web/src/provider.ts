import { createClient } from '@supabase/supabase-js';
import { AppStore, createDemoProvider, createSupabaseProvider } from '@adv/shared';

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

export const provider = url && key
  ? createSupabaseProvider(createClient(url, key))
  : createDemoProvider(window.localStorage);

export const store = new AppStore(provider);
