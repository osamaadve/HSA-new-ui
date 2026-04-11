import { NextResponse } from "next/server"
import { createClient } from "@supabase/supabase-js"
import { withManagerContext } from "@/lib/api/with-schema-context"

/**
 * API Route: GET /api/broadcasts/analytics
 * 
 * Get aggregated broadcast analytics for a tenant.
 */

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL!
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY!

export const GET = withManagerContext(async (request, context) => {
    try {
        const searchParams = new URL(request.url).searchParams
        const days = parseInt(searchParams.get("days") || "30")

        if (!context.tenantId) {
            return NextResponse.json(
                { error: "Missing tenant context" },
                { status: 400 }
            )
        }
        
        const tenantId = context.tenantId

        const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY)

        // Get tenant schema
        const { data: tenant } = await supabase
            .from("tenants")
            .select("schema_name")
            .eq("id", tenantId)
            .single()

        if (!tenant) {
            return NextResponse.json(
                { error: "Tenant not found" },
                { status: 404 }
            )
        }

        // Get overall stats
        const { data: overallStats } = await supabase.rpc("execute_sql", {
            sql: `
                SELECT 
                    COUNT(*) as total_broadcasts,
                    COUNT(*) FILTER (WHERE status = 'completed') as completed_broadcasts,
                    COUNT(*) FILTER (WHERE status = 'sending') as active_broadcasts,
                    COALESCE(SUM(total_recipients), 0) as total_recipients,
                    COALESCE(SUM(sent_count), 0) as total_sent,
                    COALESCE(SUM(delivered_count), 0) as total_delivered,
                    COALESCE(SUM(read_count), 0) as total_read,
                    COALESCE(SUM(failed_count), 0) as total_failed
                FROM ${tenant.schema_name}.broadcasts
                WHERE created_at >= NOW() - INTERVAL '1 day' * $1
            `,
            params: [days]
        })

        // Get channel breakdown
        const { data: channelStats } = await supabase.rpc("execute_sql", {
            sql: `
                WITH channel_data AS (
                    SELECT 
                        jsonb_array_elements_text(channels) as channel,
                        sent_count,
                        delivered_count,
                        failed_count
                    FROM ${tenant.schema_name}.broadcasts
                    WHERE created_at >= NOW() - INTERVAL '1 day' * $1
                    AND status IN ('completed', 'sending')
                )
                SELECT 
                    channel,
                    COUNT(*) as broadcast_count,
                    COALESCE(SUM(sent_count), 0) as sent,
                    COALESCE(SUM(delivered_count), 0) as delivered,
                    COALESCE(SUM(failed_count), 0) as failed
                FROM channel_data
                GROUP BY channel
                ORDER BY sent DESC
            `,
            params: [days]
        })

        // Get daily send volume (last N days)
        const { data: dailyVolume } = await supabase.rpc("execute_sql", {
            sql: `
                SELECT 
                    DATE(created_at) as date,
                    COUNT(*) as broadcasts,
                    COALESCE(SUM(sent_count), 0) as messages_sent,
                    COALESCE(SUM(failed_count), 0) as messages_failed
                FROM ${tenant.schema_name}.broadcasts
                WHERE created_at >= NOW() - INTERVAL '1 day' * $1
                GROUP BY DATE(created_at)
                ORDER BY date DESC
            `,
            params: [days]
        })

        // Get top performing broadcasts
        const { data: topBroadcasts } = await supabase.rpc("execute_sql", {
            sql: `
                SELECT 
                    id,
                    name,
                    channels,
                    total_recipients,
                    sent_count,
                    delivered_count,
                    read_count,
                    failed_count,
                    CASE WHEN total_recipients > 0 
                        THEN ROUND((delivered_count::numeric / total_recipients) * 100, 1)
                        ELSE 0 
                    END as delivery_rate,
                    completed_at
                FROM ${tenant.schema_name}.broadcasts
                WHERE status = 'completed'
                AND created_at >= NOW() - INTERVAL '1 day' * $1
                ORDER BY sent_count DESC
                LIMIT 5
            `,
            params: [days]
        })

        // Calculate rates
        const stats = overallStats?.[0] || {}
        const deliveryRate = stats.total_sent > 0 
            ? Math.round((stats.total_delivered / stats.total_sent) * 100) 
            : 0
        const readRate = stats.total_delivered > 0 
            ? Math.round((stats.total_read / stats.total_delivered) * 100) 
            : 0
        const failureRate = stats.total_sent > 0 
            ? Math.round((stats.total_failed / (stats.total_sent + stats.total_failed)) * 100) 
            : 0

        return NextResponse.json({
            period_days: days,
            overview: {
                total_broadcasts: parseInt(stats.total_broadcasts) || 0,
                completed_broadcasts: parseInt(stats.completed_broadcasts) || 0,
                active_broadcasts: parseInt(stats.active_broadcasts) || 0,
                total_recipients: parseInt(stats.total_recipients) || 0,
                total_sent: parseInt(stats.total_sent) || 0,
                total_delivered: parseInt(stats.total_delivered) || 0,
                total_read: parseInt(stats.total_read) || 0,
                total_failed: parseInt(stats.total_failed) || 0,
                delivery_rate: deliveryRate,
                read_rate: readRate,
                failure_rate: failureRate,
            },
            channels: channelStats || [],
            daily_volume: dailyVolume || [],
            top_broadcasts: topBroadcasts || [],
        })
    } catch (error) {
        console.error("API error fetching broadcast analytics:", error)
        return NextResponse.json(
            { error: error instanceof Error ? error.message : "Internal server error" },
            { status: 500 }
        )
    }
})
