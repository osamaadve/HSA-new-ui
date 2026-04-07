'use client'

import { useState, useEffect } from 'react'
import { X } from 'lucide-react'
import type { BannerSettings } from '@/lib/types/landing-page'
import { useLanguage } from './i18n'
import { LandingIcon } from './landing-icons'

interface LandingBannerProps {
    settings: BannerSettings
    tenantSlug?: string
}

const DISMISS_DURATION_MS = 24 * 60 * 60 * 1000 // 24 hours

export function LandingBanner({ settings, tenantSlug = 'default' }: LandingBannerProps) {
    const { t } = useLanguage()
    const [dismissed, setDismissed] = useState(false)
    const [mounted, setMounted] = useState(false)

    // Check localStorage on mount (client-side only)
    useEffect(() => {
        setMounted(true)
        const dismissKey = `banner_dismissed_${tenantSlug}`
        const storedTimestamp = localStorage.getItem(dismissKey)
        if (storedTimestamp) {
            const timestamp = parseInt(storedTimestamp, 10)
            if (Date.now() - timestamp < DISMISS_DURATION_MS) {
                setDismissed(true)
            } else {
                localStorage.removeItem(dismissKey) // Expired, clean up
            }
        }
    }, [tenantSlug])

    const handleDismiss = () => {
        setDismissed(true)
        const dismissKey = `banner_dismissed_${tenantSlug}`
        localStorage.setItem(dismissKey, Date.now().toString())
    }

    // Don't render until mounted to avoid hydration mismatch
    if (!mounted) return null
    if (!settings?.enabled || !settings.text || dismissed) {
        return null
    }

    const {
        text,
        linkText,
        linkUrl,
        backgroundColor = '#3B82F6',
        textColor = '#FFFFFF',
        dismissible = true,
        icon,
    } = settings

    return (
        <div
            className="relative py-2 px-4 text-center text-sm font-medium"
            style={{
                backgroundColor,
                color: textColor,
            }}
        >
            <div className="flex items-center justify-center gap-2 max-w-7xl mx-auto">
                {icon && <span className="text-base inline-flex"><LandingIcon name={icon} size={18} /></span>}
                <span>{text}</span>
                {linkText && linkUrl && (
                    <a
                        href={linkUrl}
                        className="underline hover:no-underline font-semibold"
                        style={{ color: textColor }}
                    >
                        {linkText}
                    </a>
                )}
            </div>
            
            {dismissible && (
                <button
                    onClick={handleDismiss}
                    className="absolute start-4 top-1/2 -translate-y-1/2 p-1 rounded-full hover:bg-card text-card-foreground/20 transition-colors"
                    aria-label={t.close}
                >
                    <X className="h-4 w-4" />
                </button>
            )}
        </div>
    )
}
