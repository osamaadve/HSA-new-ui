
import { NextResponse } from 'next/server'
import { createSupabaseServerClient } from '@/lib/supabase'

export async function GET() {
    try {
        const supabase = await createSupabaseServerClient()

        // Get tickets with evaluations
        const { data: tickets, error } = await supabase
            .from('tickets')
            .select('client_evaluation, client_evaluation_rating, status, created_at')
            .not('client_evaluation', 'is', null)

        if (error) throw error

        // Get count of tickets pending evaluation (solved status)
        const { count: pendingCount, error: pendingError } = await supabase
            .from('tickets')
            .select('id', { count: 'exact', head: true })
            .in('status', ['solved', 'resolved'])
            .is('client_evaluation', null)

        if (pendingError) throw pendingError

        // Calculate metrics
        const totalEvaluations = tickets?.length || 0
        const accepted = tickets?.filter(t => t.client_evaluation === 'accepted').length || 0
        const rejected = tickets?.filter(t => t.client_evaluation === 'rejected').length || 0

        const acceptanceRate = totalEvaluations > 0
            ? Math.round((accepted / totalEvaluations) * 100)
            : 0

        // Calculate average rating (only for accepted tickets with ratings)
        const ratings = tickets
            ?.filter(t => t.client_evaluation_rating)
            .map(t => t.client_evaluation_rating as number) || []

        const averageRating = ratings.length > 0
            ? Number((ratings.reduce((a, b) => a + b, 0) / ratings.length).toFixed(1))
            : 0

        // Calculate trends (last 30 days)
        // This is a simplified trend calculation

        return NextResponse.json({
            success: true,
            data: {
                total_evaluations: totalEvaluations,
                accepted_count: accepted,
                rejected_count: rejected,
                acceptance_rate: acceptanceRate,
                average_rating: averageRating,
                pending_evaluations: pendingCount || 0
            }
        })

    } catch (error: any) {
        console.error('Error fetching evaluation metrics:', error)
        return NextResponse.json(
            { error: 'Failed to fetch metrics' },
            { status: 500 }
        )
    }
}
