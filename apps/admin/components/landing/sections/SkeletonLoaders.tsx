'use client'

/**
 * Skeleton Loaders for Landing Page Sections
 * Provides visual placeholders while content loads
 */

interface SkeletonProps {
    className?: string
    style?: React.CSSProperties
}

/**
 * Base skeleton pulse animation
 */
function Skeleton({ className = '', style }: SkeletonProps) {
    return (
        <div
            className={`animate-pulse bg-muted/60 rounded ${className}`}
            style={style}
        />
    )
}

/**
 * Hero Section Skeleton
 */
export function HeroSkeleton() {
    return (
        <div className="min-h-[85vh] flex items-center justify-center px-6 bg-gradient-to-br from-gray-100 to-gray-200">
            <div className="text-center max-w-4xl mx-auto">
                {/* Badge */}
                <Skeleton className="h-8 w-32 mx-auto mb-6 rounded-full" />
                {/* Heading */}
                <Skeleton className="h-12 w-3/4 mx-auto mb-4" />
                <Skeleton className="h-12 w-1/2 mx-auto mb-6" />
                {/* Subheading */}
                <Skeleton className="h-6 w-2/3 mx-auto mb-2" />
                <Skeleton className="h-6 w-1/2 mx-auto mb-8" />
                {/* CTA */}
                <Skeleton className="h-14 w-48 mx-auto rounded-full" />
            </div>
        </div>
    )
}

/**
 * Section Header Skeleton
 */
export function SectionHeaderSkeleton() {
    return (
        <div className="text-center mb-12">
            <Skeleton className="h-10 w-64 mx-auto mb-4" />
            <Skeleton className="h-5 w-96 mx-auto" />
        </div>
    )
}

/**
 * Features Section Skeleton
 */
export function FeaturesSkeleton() {
    return (
        <div className="py-24 px-6">
            <div className="max-w-6xl mx-auto">
                <SectionHeaderSkeleton />
                <div className="grid md:grid-cols-3 gap-8">
                    {[1, 2, 3].map(i => (
                        <div key={i} className="p-8 rounded-2xl bg-card text-card-foreground shadow-sm">
                            <Skeleton className="h-14 w-14 rounded-xl mb-5" />
                            <Skeleton className="h-6 w-3/4 mb-3" />
                            <Skeleton className="h-4 w-full mb-2" />
                            <Skeleton className="h-4 w-5/6" />
                        </div>
                    ))}
                </div>
            </div>
        </div>
    )
}

/**
 * Services/Products Section Skeleton
 */
export function CardGridSkeleton({ count = 6 }: { count?: number }) {
    return (
        <div className="py-24 px-6">
            <div className="max-w-6xl mx-auto">
                <SectionHeaderSkeleton />
                <div className="grid md:grid-cols-3 gap-6">
                    {Array.from({ length: count }).map((_, i) => (
                        <div key={i} className="rounded-2xl bg-card text-card-foreground shadow-sm overflow-hidden">
                            <Skeleton className="h-48 w-full rounded-none" />
                            <div className="p-4">
                                <Skeleton className="h-5 w-3/4 mb-2" />
                                <Skeleton className="h-4 w-1/2 mb-4" />
                                <Skeleton className="h-6 w-1/3" />
                            </div>
                        </div>
                    ))}
                </div>
            </div>
        </div>
    )
}

/**
 * Statistics Section Skeleton
 */
export function StatisticsSkeleton() {
    return (
        <div className="py-24 px-6 bg-gradient-to-br from-gray-200 to-gray-300">
            <div className="max-w-6xl mx-auto text-center">
                <Skeleton className="h-10 w-48 mx-auto mb-12 bg-card text-card-foreground/30" />
                <div className="grid grid-cols-2 md:grid-cols-4 gap-6">
                    {[1, 2, 3, 4].map(i => (
                        <div key={i} className="p-8 rounded-2xl bg-card text-card-foreground/20 backdrop-blur-sm">
                            <Skeleton className="h-10 w-10 rounded-full mx-auto mb-3 bg-card text-card-foreground/30" />
                            <Skeleton className="h-10 w-20 mx-auto mb-2 bg-card text-card-foreground/30" />
                            <Skeleton className="h-4 w-16 mx-auto bg-card text-card-foreground/30" />
                        </div>
                    ))}
                </div>
            </div>
        </div>
    )
}

/**
 * Testimonials Section Skeleton
 */
export function TestimonialsSkeleton() {
    return (
        <div className="py-24 px-6">
            <div className="max-w-4xl mx-auto">
                <SectionHeaderSkeleton />
                <div className="space-y-6">
                    {[1, 2, 3].map(i => (
                        <div key={i} className="p-6 rounded-2xl bg-card text-card-foreground shadow-sm flex gap-4">
                            <Skeleton className="h-12 w-12 rounded-full flex-shrink-0" />
                            <div className="flex-1">
                                <Skeleton className="h-4 w-full mb-2" />
                                <Skeleton className="h-4 w-5/6 mb-4" />
                                <Skeleton className="h-5 w-32" />
                            </div>
                        </div>
                    ))}
                </div>
            </div>
        </div>
    )
}

/**
 * Gallery Section Skeleton
 */
export function GallerySkeleton() {
    return (
        <div className="py-24 px-6">
            <div className="max-w-6xl mx-auto">
                <SectionHeaderSkeleton />
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                    {[1, 2, 3, 4, 5, 6, 7, 8].map(i => (
                        <Skeleton key={i} className="aspect-square rounded-2xl" />
                    ))}
                </div>
            </div>
        </div>
    )
}

/**
 * FAQ Section Skeleton
 */
export function FaqSkeleton() {
    return (
        <div className="py-24 px-6">
            <div className="max-w-3xl mx-auto">
                <SectionHeaderSkeleton />
                <div className="space-y-4">
                    {[1, 2, 3, 4, 5].map(i => (
                        <div key={i} className="p-6 rounded-2xl bg-card text-card-foreground shadow-sm">
                            <Skeleton className="h-6 w-3/4" />
                        </div>
                    ))}
                </div>
            </div>
        </div>
    )
}

/**
 * Contact Section Skeleton
 */
export function ContactSkeleton() {
    return (
        <div className="py-24 px-6">
            <div className="max-w-4xl mx-auto">
                <SectionHeaderSkeleton />
                <div className="grid md:grid-cols-3 gap-6 mb-10">
                    {[1, 2, 3].map(i => (
                        <div key={i} className="p-6 rounded-2xl bg-card text-card-foreground shadow-sm text-center">
                            <Skeleton className="h-12 w-12 rounded-full mx-auto mb-4" />
                            <Skeleton className="h-4 w-24 mx-auto mb-2" />
                            <Skeleton className="h-5 w-32 mx-auto" />
                        </div>
                    ))}
                </div>
                {/* Form skeleton */}
                <div className="max-w-xl mx-auto p-8 rounded-2xl bg-card text-card-foreground shadow-sm">
                    <Skeleton className="h-6 w-40 mx-auto mb-6" />
                    <div className="space-y-4">
                        <Skeleton className="h-12 w-full rounded-xl" />
                        <Skeleton className="h-12 w-full rounded-xl" />
                        <Skeleton className="h-12 w-full rounded-xl" />
                        <Skeleton className="h-32 w-full rounded-xl" />
                        <Skeleton className="h-12 w-full rounded-xl" />
                    </div>
                </div>
            </div>
        </div>
    )
}

/**
 * Pricing Section Skeleton
 */
export function PricingSkeleton() {
    return (
        <div className="py-24 px-6">
            <div className="max-w-6xl mx-auto">
                <SectionHeaderSkeleton />
                <div className="grid md:grid-cols-3 gap-8">
                    {[1, 2, 3].map(i => (
                        <div key={i} className="p-8 rounded-2xl bg-card text-card-foreground shadow-sm">
                            <Skeleton className="h-6 w-24 mb-2" />
                            <Skeleton className="h-10 w-32 mb-4" />
                            <Skeleton className="h-4 w-full mb-6" />
                            <div className="space-y-3 mb-8">
                                {[1, 2, 3, 4].map(j => (
                                    <Skeleton key={j} className="h-4 w-5/6" />
                                ))}
                            </div>
                            <Skeleton className="h-12 w-full rounded-full" />
                        </div>
                    ))}
                </div>
            </div>
        </div>
    )
}

/**
 * Full Page Loading Skeleton
 */
export function LandingPageSkeleton() {
    return (
        <div className="min-h-screen bg-background">
            {/* Header skeleton */}
            <div className="h-16 bg-card text-card-foreground border-b border-border-subtle px-6 flex items-center justify-between">
                <Skeleton className="h-10 w-32" />
                <div className="flex gap-6">
                    <Skeleton className="h-4 w-16" />
                    <Skeleton className="h-4 w-16" />
                    <Skeleton className="h-4 w-16" />
                </div>
                <Skeleton className="h-10 w-28 rounded-full" />
            </div>
            
            {/* Hero skeleton */}
            <HeroSkeleton />
            
            {/* Features skeleton */}
            <FeaturesSkeleton />
            
            {/* Statistics skeleton */}
            <StatisticsSkeleton />
        </div>
    )
}
