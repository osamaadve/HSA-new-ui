"use client"

import { useEffect } from "react"
import { useRouter } from "next/navigation"
import { Skeleton } from "@/components/ui/skeleton"

/**
 * Redirect page - Social Contacts are now part of the unified Customer Management page
 */
export default function SocialContactsRedirectPage() {
    const router = useRouter()

    useEffect(() => {
        router.replace("/manager-customers")
    }, [router])

    return (
        <div className="container mx-auto py-6 space-y-6">
            <Skeleton className="h-10 w-64" />
            <Skeleton className="h-[500px] w-full" />
        </div>
    )
}
