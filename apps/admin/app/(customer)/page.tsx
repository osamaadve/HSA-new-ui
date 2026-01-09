/**
 * Customer Portal Home - Redirect to Tickets
 */

'use client'

import { useEffect } from 'react'
import { useRouter } from 'next/navigation'

export default function CustomerHomePage() {
    const router = useRouter()

    useEffect(() => {
        router.replace('/my-tickets')
    }, [router])

    return (
        <div className="flex h-screen items-center justify-center">
            <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
        </div>
    )
}
