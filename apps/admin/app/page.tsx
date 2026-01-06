import { redirect } from 'next/navigation'
import { createServerComponentClient } from '@supabase/auth-helpers-nextjs'
import { cookies } from 'next/headers'

/**
 * Root page component
 * Redirects authenticated users to dashboard, unauthenticated to login
 */
export default async function RootPage() {
  const supabase = createServerComponentClient({ cookies })
  
  try {
    const {
      data: { session },
    } = await supabase.auth.getSession()

    if (session) {
      // User is authenticated, redirect to dashboard
      redirect('/dashboard')
    } else {
      // User is not authenticated, redirect to login
      redirect('/login')
    }
  } catch (error) {
    console.error('Error checking session:', error)
    // On error, redirect to login
    redirect('/login')
  }
}
