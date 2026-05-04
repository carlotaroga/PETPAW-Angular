import { createClient, SupabaseClient } from '@supabase/supabase-js';

export const petPawSupabaseUrl = 'https://hfwkaedcpvpfccwbcrie.supabase.co';
export const petPawSupabaseAnonKey =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imhmd2thZWRjcHZwZmNjd2JjcmllIiwicm9sZSI6ImFub24iLCJpYXQiOjE3Njg5MjEwOTcsImV4cCI6MjA4NDQ5NzA5N30.WTkRsnOpDEnqzffLzNQ0AZl18ROu59dlLCupkDatwHQ';

export function createPetPawSupabaseClient(): SupabaseClient {
  return createClient(petPawSupabaseUrl, petPawSupabaseAnonKey, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
    },
  });
}
