import { createServerComponentClient } from '@supabase/auth-helpers-nextjs';
import { cookies } from 'next/headers';
import type { Database } from '@/types/supabase';

export const createClient = () => {
  // @ts-expect-error - cookies() type mismatch between Next.js 14 and @supabase/auth-helpers-nextjs
  return createServerComponentClient<Database>({ cookies });
};
