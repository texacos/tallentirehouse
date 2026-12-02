import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/integrations/supabase/types';
export async function ownerCurrencyDb(userId: string, client: SupabaseClient<Database>) {
  const { data, error } = await client.from('user_roles').select('role').eq('user_id', userId).in('role', ['admin', 'owner']).limit(1);
  if (error || !data?.length) throw new Error('Not authorised.');
  const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
  return supabaseAdmin;
}