"use client"

import { useEffect } from "react"
import { useRouter } from "next/navigation"
import { Skeleton } from "@/components/ui/skeleton"

/**
 * Redirect page - Contact list members are now managed in the unified Customer Management page
 */
export default function ContactListMembersRedirectPage() {
    const router = useRouter()

    useEffect(() => {
        router.replace("/manager-customers?tab=contact-lists")
    }, [router])

    return (
        <div className="container mx-auto py-6 space-y-6">
            <Skeleton className="h-10 w-64" />
            <Skeleton className="h-[500px] w-full" />
        </div>
    )
}
