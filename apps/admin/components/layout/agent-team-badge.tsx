'use client'

import { useState, useEffect } from 'react'
import { useAuth } from '@/app/providers'

/**
 * AgentTeamBadge - Displays the agent's team name in the header
 * Uses the same styling as the dashboard team badge
 * Fetches data using the dashboard API which uses the get_user_with_team RPC
 */
export function AgentTeamBadge() {
    const { user } = useAuth()
    const [teamName, setTeamName] = useState<string | null>(null)
    const [loading, setLoading] = useState(true)

    useEffect(() => {
        const fetchTeamInfo = async () => {
            // Only fetch for agent role (not manager - they have their own badge)
            if (!user || user.role !== 'support_agent') {
                setLoading(false)
                return
            }

            try {
                // Use the dashboard API which uses get_user_with_team RPC
                const response = await fetch('/api/agent/dashboard')
                const result = await response.json()

                if (result.data?.team_name) {
                    setTeamName(result.data.team_name)
                }
            } catch (error) {
                console.error('Error fetching team info:', error)
            } finally {
                setLoading(false)
            }
        }

        fetchTeamInfo()
    }, [user])

    // Don't show anything if no team or not an agent
    if (loading || !teamName) {
        return null
    }

    // Compact header styling
    return (
        <div className="flex items-center gap-1.5 rounded-md bg-primary/10 px-3 py-1.5 text-primary">
            <svg
                xmlns="http://www.w3.org/2000/svg"
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="h-3.5 w-3.5"
            >
                <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
                <circle cx="9" cy="7" r="4" />
                <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
                <path d="M16 3.13a4 4 0 0 1 0 7.75" />
            </svg>
            <span className="text-xs font-medium">{teamName}</span>
        </div>
    )
}
