import 'react-native-url-polyfill/auto';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';
import { AppStore, assertHttpsUrl, createDemoProvider, createSupabaseProvider, secureFetch } from '@adv/shared';

const url = assertHttpsUrl(process.env.EXPO_PUBLIC_SUPABASE_URL);
const key = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

export const provider = url && key
  ? createSupabaseProvider(createClient(url, key, {
      auth: { storage: AsyncStorage, autoRefreshToken: true, persistSession: true, detectSessionInUrl: false },
      global: { fetch: secureFetch },
    }))
  : createDemoProvider(AsyncStorage);

// Mesmo store e regras de negócio que a Web (packages/shared)
export const store = new AppStore(provider);
