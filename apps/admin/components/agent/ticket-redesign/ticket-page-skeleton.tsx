'use client'

/**
 * TicketPageSkeleton — Task 11.1
 *
 * Skeleton loading state for the complete ticket page.
 * Uses HSA `skeleton` class for branded shimmer effect.
 * Mimics the final 2-column layout structure.
 */

import { cn } from '@/lib/utils'

interface TicketPageSkeletonProps {
    className?: string
}

export function TicketPageSkeleton({ className }: TicketPageSkeletonProps) {
    return (
        <div
            className={cn(
                'h-[calc(100vh-120px)] flex flex-col gap-4 bg-background page-enter',
                className
            )}
            role="status"
            aria-label="جاري تحميل التذكرة..."
            aria-busy="true"
        >
            {/* Header skeleton */}
            <div className="flex items-center gap-4 shrink-0 px-4 py-3">
                <div className="skeleton h-9 w-9 rounded-lg" />
                <div className="flex-1 space-y-2">
                    <div className="skeleton h-5 w-72 rounded-md" />
                    <div className="flex gap-2">
                        <div className="skeleton h-4 w-20 rounded-full" />
                        <div className="skeleton h-4 w-24 rounded-full" />
                    </div>
                </div>
                <div className="skeleton h-9 w-20 rounded-lg" />
            </div>

            {/* Context bar skeleton */}
            <div className="mx-4 skeleton h-10 rounded-xl" />

            {/* Main content area */}
            <div className="flex-1 grid gap-4 lg:grid-cols-[1fr_320px] xl:grid-cols-[1fr_340px] min-h-0 px-4 pb-4">
                {/* Conversation panel skeleton */}
                <div className="flex flex-col gap-3 min-h-0">
                    <div className="flex-1 skeleton rounded-2xl" />
                    {/* Composer skeleton */}
                    <div className="skeleton h-24 rounded-xl" />
                </div>

                {/* Sidebar skeleton */}
                <div className="hidden lg:flex flex-col gap-3">
                    {/* Customer card */}
                    <div className="skeleton h-24 rounded-2xl" />
                    {/* Actions */}
                    <div className="skeleton h-48 rounded-2xl" />
                    {/* Details */}
                    <div className="skeleton h-32 rounded-2xl" />
                    <div className="skeleton h-20 rounded-2xl" />
                </div>
            </div>
        </div>
    )
}
