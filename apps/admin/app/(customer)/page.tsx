/**
 * Customer Portal Home - Server-side Redirect to Tickets
 * 
 * PERFORMANCE: Uses server-side redirect instead of client-side
 * for instant navigation without JS hydration.
 */

import { redirect } from 'next/navigation'

export const dynamic = 'force-dynamic'

export default function CustomerHomePage() {
    redirect('/my-tickets')
}
