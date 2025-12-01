import { Suspense } from "react"
import { notFound } from "next/navigation"
import { TicketDetailView } from "../../../../../../components/tenants/ticket-detail-view"
import { Skeleton } from "../../../../../../components/ui/skeleton"

interface TicketDetailPageProps {
    params: {
        id: string
        ticketId: string
    }
}

export default async function TicketDetailPage({ params }: TicketDetailPageProps) {
    return (
        <div className="flex-1 space-y-4 p-8 pt-6">
            <Suspense fallback={<TicketDetailSkeleton />}>
                <TicketDetailView tenantId={params.id} ticketId={params.ticketId} />
            </Suspense>
        </div>
    )
}

function TicketDetailSkeleton() {
    return (
        <div className="space-y-4">
            <Skeleton className="h-8 w-64" />
            <div className="grid gap-4 md:grid-cols-3">
                <div className="md:col-span-2 space-y-4">
                    <Skeleton className="h-96" />
                </div>
                <div className="space-y-4">
                    <Skeleton className="h-64" />
                </div>
            </div>
        </div>
    )
}
