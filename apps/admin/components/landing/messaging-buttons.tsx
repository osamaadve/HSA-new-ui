"use client"

import { useEffect, useState } from "react"
import { Loader2 } from "lucide-react"
import { ChannelBrandIcon } from './sections/landing-icons'
import { cn } from "@/lib/utils"
import type { LandingTranslations } from './sections/i18n'
import { arTranslations } from './sections/i18n'

interface MessagingConfig {
    whatsapp?: { phone: string; enabled: boolean }
    messenger?: { page_id: string; enabled: boolean }
    instagram?: { username: string; enabled: boolean }
    telegram?: { bot_username: string; enabled: boolean }
}

interface MessagingButtonsProps {
    tenantSlug: string
    channels?: ("whatsapp" | "messenger" | "telegram" | "instagram")[]
    layout?: "horizontal" | "vertical"
    size?: "sm" | "md" | "lg"
    showLabels?: boolean
    colorPrimary?: string
    translations?: LandingTranslations
    className?: string
}

function getChannelLabels(t: LandingTranslations): Record<string, string> {
    return {
        whatsapp: t.whatsapp,
        messenger: t.messenger,
        instagram: t.instagram,
        telegram: t.telegram,
    }
}

const CHANNEL_COLORS: Record<string, string> = {
    whatsapp: "#25D366",
    messenger: "#0084FF",
    instagram: "#E4405F",
    telegram: "#0088CC",
}

function getChannelUrl(channel: string, config: MessagingConfig): string | null {
    switch (channel) {
        case "whatsapp":
            if (config.whatsapp?.phone) {
                return `https://wa.me/${config.whatsapp.phone.replace(/\D/g, "")}`
            }
            break
        case "messenger":
            if (config.messenger?.page_id) {
                return `https://m.me/${config.messenger.page_id}`
            }
            break
        case "instagram":
            if (config.instagram?.username) {
                return `https://ig.me/m/${config.instagram.username}`
            }
            break
        case "telegram":
            if (config.telegram?.bot_username) {
                return `https://t.me/${config.telegram.bot_username}`
            }
            break
    }
    return null
}

export function MessagingButtons({
    tenantSlug,
    channels = ["whatsapp", "messenger", "telegram", "instagram"],
    layout = "horizontal",
    size = "md",
    showLabels = true,
    colorPrimary,
    translations: t = arTranslations,
    className,
}: MessagingButtonsProps) {
    const channelLabels = getChannelLabels(t)
    const [config, setConfig] = useState<MessagingConfig | null>(null)
    const [loading, setLoading] = useState(true)

    useEffect(() => {
        const fetchMessagingConfigs = async () => {
            try {
                const res = await fetch(`/api/public/messaging-configs/${tenantSlug}`)
                if (res.ok) {
                    const data = await res.json()
                    setConfig(data)
                }
            } catch (err) {
                console.error("Failed to fetch messaging configs:", err)
            } finally {
                setLoading(false)
            }
        }

        if (tenantSlug) {
            fetchMessagingConfigs()
        }
    }, [tenantSlug])

    if (loading) {
        return (
            <div className="flex justify-center py-4">
                <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
            </div>
        )
    }

    if (!config) return null

    const activeChannels = channels.filter((channel) => {
        const url = getChannelUrl(channel, config)
        return url !== null
    })

    if (activeChannels.length === 0) return null

    const sizeClasses = {
        sm: showLabels ? "px-3 py-1.5 text-sm" : "w-8 h-8",
        md: showLabels ? "px-4 py-2" : "w-10 h-10",
        lg: showLabels ? "px-5 py-2.5 text-lg" : "w-12 h-12",
    }

    return (
        <div
            className={cn(
                "flex gap-3",
                layout === "vertical" && "flex-col",
                layout === "horizontal" && "flex-row flex-wrap justify-center",
                className
            )}
        >
            {activeChannels.map((channel) => {
                const url = getChannelUrl(channel, config)
                const bgColor = colorPrimary || CHANNEL_COLORS[channel]

                return (
                    <a
                        key={channel}
                        href={url!}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={cn(
                            "flex items-center justify-center gap-2 rounded-lg text-primary-foreground font-medium transition-transform hover:scale-105",
                            sizeClasses[size]
                        )}
                        style={{ backgroundColor: bgColor }}
                    >
                        <ChannelBrandIcon platform={channel} size={20} />
                        {showLabels && <span>{channelLabels[channel]}</span>}
                    </a>
                )
            })}
        </div>
    )
}
