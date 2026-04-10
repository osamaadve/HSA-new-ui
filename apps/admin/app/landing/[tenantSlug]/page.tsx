'use client'

import { useEffect, useState, useCallback } from 'react'
import { useParams } from 'next/navigation'
import type { LandingPageData, LandingPageSection, BannerSettings } from '@/lib/types/landing-page'

// Import section components and utilities
import {
    landingStyles,
    authStyles,
    generateThemeStyles,
    extractTheme,
    isSystemFont,
    getGoogleFontUrl,
    LandingHeader,
    LandingFooter,
    LandingBanner,
    HeroSection,
    FeaturesSection,
    ServicesSection,
    ProductsSection,
    SectionDivider,
    AboutSection,
    StatisticsSection,
    TestimonialsSection,
    FaqSection,
    ContactSection,
    GallerySection,
    PricingSection,
    CustomSection,
    LandingChatWidget,
    type LandingTheme,
} from '@/components/landing/sections'
import { generateLandingCssVariables } from '@/components/landing/sections/landing-css-injector'
import { LanguageProvider } from '@/components/landing/sections/LanguageProvider'
import { LandingAuthModal } from '@/components/landing/sections/LandingAuthModal'
import type { Language } from '@/components/landing/sections/i18n'
import type { LandingPageConfig } from '@/lib/types/landing-page'

// ─────────────────────────────────────────────────────────────
// Dark Mode Hook
// ─────────────────────────────────────────────────────────────
function useDarkMode(config: LandingPageConfig | null | undefined, tenantSlug: string) {
    const [isDarkMode, setIsDarkMode] = useState(false)
    const [mounted, setMounted] = useState(false)

    useEffect(() => {
        setMounted(true)
        if (!config) return

        // Check localStorage first
        const storageKey = `landing_theme_${tenantSlug}`
        const stored = localStorage.getItem(storageKey)
        if (stored) {
            setIsDarkMode(stored === 'dark')
            return
        }

        // Check config setting
        const mode = config.theme_settings?.mode
        if (mode === 'dark') {
            setIsDarkMode(true)
        } else if (mode === 'auto') {
            setIsDarkMode(window.matchMedia('(prefers-color-scheme: dark)').matches)
        }
    }, [config, tenantSlug])

    const toggleDarkMode = () => {
        setIsDarkMode(prev => {
            const newValue = !prev
            localStorage.setItem(`landing_theme_${tenantSlug}`, newValue ? 'dark' : 'light')
            return newValue
        })
    }

    return { isDarkMode: mounted ? isDarkMode : false, toggleDarkMode }
}

// ─────────────────────────────────────────────────────────────
// Section Renderer Component
// ─────────────────────────────────────────────────────────────
interface SectionRendererProps {
    section: LandingPageSection
    theme: LandingTheme
    tenantSlug: string
    config: LandingPageConfig
}

function SectionRenderer({ section, theme, tenantSlug, config }: SectionRendererProps) {
    switch (section.section_type) {
        case 'hero':
            return <HeroSection section={section} theme={theme} config={config} />
        case 'features':
            return <FeaturesSection section={section} theme={theme} />
        case 'services':
            return <ServicesSection section={section} theme={theme} tenantSlug={tenantSlug} />
        case 'products':
            return <ProductsSection section={section} theme={theme} tenantSlug={tenantSlug} />
        case 'about':
            return <AboutSection section={section} theme={theme} />
        case 'statistics':
            return <StatisticsSection section={section} theme={theme} />
        case 'testimonials':
            return <TestimonialsSection section={section} theme={theme} />
        case 'faq':
            return <FaqSection section={section} theme={theme} />
        case 'contact':
            return <ContactSection section={section} theme={theme} tenantSlug={tenantSlug} />
        case 'gallery':
            return <GallerySection section={section} theme={theme} />
        case 'pricing':
            return <PricingSection section={section} theme={theme} />
        case 'custom':
        default:
            return <CustomSection section={section} theme={theme} />
    }
}

// ─────────────────────────────────────────────────────────────
// Loading State Component (Skeleton)
// ─────────────────────────────────────────────────────────────
function LoadingState() {
    return (
        <div className="min-h-screen bg-background">
            {/* Header skeleton */}
            <div className="h-16 bg-card text-card-foreground border-b border-border-subtle px-6 flex items-center justify-between">
                <div className="h-10 w-32 bg-muted/60 rounded animate-pulse" />
                <div className="flex gap-6">
                    <div className="h-4 w-16 bg-muted/60 rounded animate-pulse" />
                    <div className="h-4 w-16 bg-muted/60 rounded animate-pulse" />
                    <div className="h-4 w-16 bg-muted/60 rounded animate-pulse" />
                </div>
                <div className="h-10 w-28 bg-muted/60 rounded-full animate-pulse" />
            </div>
            
            {/* Hero skeleton */}
            <div className="min-h-[85vh] flex items-center justify-center px-6 bg-background">
                <div className="text-center max-w-4xl mx-auto">
                    <div className="h-8 w-32 mx-auto mb-6 bg-muted rounded-full animate-pulse" />
                    <div className="h-12 w-3/4 mx-auto mb-4 bg-muted rounded animate-pulse" />
                    <div className="h-12 w-1/2 mx-auto mb-6 bg-muted rounded animate-pulse" />
                    <div className="h-6 w-2/3 mx-auto mb-2 bg-muted rounded animate-pulse" />
                    <div className="h-6 w-1/2 mx-auto mb-8 bg-muted rounded animate-pulse" />
                    <div className="h-14 w-48 mx-auto bg-muted rounded-full animate-pulse" />
                </div>
            </div>
            
            {/* Sections skeleton */}
            <div className="py-24 px-6 bg-card text-card-foreground">
                <div className="max-w-6xl mx-auto">
                    <div className="text-center mb-12">
                        <div className="h-10 w-64 mx-auto mb-4 bg-muted/60 rounded animate-pulse" />
                        <div className="h-5 w-96 mx-auto bg-muted/60 rounded animate-pulse" />
                    </div>
                    <div className="grid md:grid-cols-3 gap-8">
                        {[1, 2, 3].map(i => (
                            <div key={i} className="p-8 rounded-2xl bg-background">
                                <div className="h-14 w-14 bg-muted/60 rounded-xl mb-5 animate-pulse" />
                                <div className="h-6 w-3/4 bg-muted/60 rounded mb-3 animate-pulse" />
                                <div className="h-4 w-full bg-muted/60 rounded mb-2 animate-pulse" />
                                <div className="h-4 w-5/6 bg-muted/60 rounded animate-pulse" />
                            </div>
                        ))}
                    </div>
                </div>
            </div>
        </div>
    )
}

// ─────────────────────────────────────────────────────────────
// Error State Component
// ─────────────────────────────────────────────────────────────
function ErrorState({ message }: { message: string }) {
    return (
        <div
            className="min-h-screen flex items-center justify-center"
            style={{ background: 'linear-gradient(135deg, #fef2f2 0%, #fee2e2 100%)' }}
        >
            <div className="text-center lp-animate p-8 rounded-2xl bg-card text-card-foreground shadow-elevated max-w-md">
                <div className="w-16 h-16 rounded-full bg-destructive/10 flex items-center justify-center mx-auto mb-4">
                    <span className="text-3xl">⚠️</span>
                </div>
                <h1 className="text-2xl font-bold text-foreground mb-2">الصفحة غير متوفرة</h1>
                <p className="text-muted-foreground">{message}</p>
            </div>
        </div>
    )
}

// ─────────────────────────────────────────────────────────────
// Not Published State Component
// ─────────────────────────────────────────────────────────────
function NotPublishedState() {
    return (
        <div
            className="min-h-screen flex items-center justify-center"
            style={{ background: 'linear-gradient(135deg, #f8fafc 0%, #e2e8f0 100%)' }}
        >
            <div className="text-center lp-animate p-8 rounded-2xl bg-card text-card-foreground shadow-elevated max-w-md">
                <div className="w-16 h-16 rounded-full bg-primary/10 flex items-center justify-center mx-auto mb-4">
                    <span className="text-3xl">🚧</span>
                </div>
                <h1 className="text-2xl font-bold text-foreground mb-2">لم يتم نشر الصفحة بعد</h1>
                <p className="text-muted-foreground">الموقع الإلكتروني لم يتم نشرها بعد</p>
            </div>
        </div>
    )
}

// ─────────────────────────────────────────────────────────────
// Simple Cache for Landing Page Data
// ─────────────────────────────────────────────────────────────
const landingPageCache = new Map<string, { data: LandingPageData; timestamp: number }>()
const CACHE_TTL = 60 * 1000 // 1 minute cache TTL

// ─────────────────────────────────────────────────────────────
// Custom Hook: Fetch Landing Page Data (with SWR-like caching)
// ─────────────────────────────────────────────────────────────
function useLandingPageData(tenantSlug: string) {
    const [data, setData] = useState<LandingPageData | null>(null)
    const [loading, setLoading] = useState(true)
    const [error, setError] = useState<string | null>(null)
    const [refreshKey, setRefreshKey] = useState(0)

    // Function to fetch landing page data
    const fetchLandingPage = async (skipCache = false) => {
        const cacheKey = tenantSlug

        // Check cache first (stale-while-revalidate pattern)
        const cached = landingPageCache.get(cacheKey)
        const now = Date.now()
        
        if (cached && !skipCache) {
            // Return cached data immediately
            setData(cached.data)
            setLoading(false)
            
            // If cache is still fresh, don't revalidate
            if (now - cached.timestamp < CACHE_TTL) {
                return
            }
        }

        try {
            const queryString = typeof window !== 'undefined' ? window.location.search : ''
            const apiUrl = `/api/public/landing-page/${tenantSlug}${queryString}`

            const res = await fetch(apiUrl, {
                cache: skipCache ? 'no-store' : 'default',
                headers: skipCache ? {} : {
                    'Cache-Control': 'max-age=60, stale-while-revalidate=300',
                },
            })
            
            if (!res.ok) {
                const err = await res.json()
                throw new Error(err.error || 'Failed to load')
            }
            
            const landingData = await res.json()
            
            // Update cache
            landingPageCache.set(cacheKey, { data: landingData, timestamp: Date.now() })
            setData(landingData)
        } catch (err) {
            // Only set error if we don't have cached data
            if (!cached) {
                setError(err instanceof Error ? err.message : 'An error occurred')
            }
        } finally {
            setLoading(false)
        }
    }

    // Initial fetch
    useEffect(() => {
        if (tenantSlug) {
            const cached = landingPageCache.get(tenantSlug)
            if (!cached) {
                setLoading(true)
            }
            fetchLandingPage()
        }
    }, [tenantSlug, refreshKey])

    // Listen for refresh messages from parent window (admin editor iframe)
    useEffect(() => {
        const handleMessage = (event: MessageEvent) => {
            // Validate origin if needed
            if (event.data?.type === 'LANDING_PAGE_REFRESH') {
                // Clear cache and refetch
                landingPageCache.delete(tenantSlug)
                setRefreshKey(prev => prev + 1)
            }
            
            // Handle live preview data updates
            if (event.data?.type === 'LANDING_PAGE_PREVIEW_UPDATE') {
                const previewData = event.data.payload as Partial<LandingPageData>
                if (previewData) {
                    setData(prev => {
                        if (!prev) return previewData as LandingPageData
                        return {
                            ...prev,
                            config: { ...prev.config, ...previewData.config } as LandingPageConfig,
                            sections: previewData.sections ?? prev.sections,
                        }
                    })
                }
            }

            // Handle scroll-to-section from admin panel
            if (event.data?.type === 'LANDING_PAGE_SCROLL_TO') {
                const { target, selector } = event.data.payload as { target?: string; selector?: string }
                let el: Element | null = null

                // Try by section type first (e.g. "features", "statistics")
                if (target) {
                    el = document.querySelector(`[data-section-type="${target}"]`)
                        || document.getElementById(`section-${target}`)
                }
                // Fallback to CSS selector
                if (!el && selector) {
                    el = document.querySelector(selector)
                }
                if (el) {
                    el.scrollIntoView({ behavior: 'smooth', block: 'center' })
                    // Add focus highlight
                    el.classList.remove('lp-preview-focus')
                    // Force reflow to restart animation
                    void (el as HTMLElement).offsetWidth
                    el.classList.add('lp-preview-focus')
                    setTimeout(() => el?.classList.remove('lp-preview-focus'), 1500)
                }
            }
        }

        window.addEventListener('message', handleMessage)
        return () => window.removeEventListener('message', handleMessage)
    }, [tenantSlug])

    // Manual refresh function
    const refresh = () => {
        landingPageCache.delete(tenantSlug)
        setRefreshKey(prev => prev + 1)
    }

    return { data, loading, error, refresh }
}

// ─────────────────────────────────────────────────────────────
// Custom Hook: Dynamic Google Fonts Loading (Optimized)
// Supports multiple fonts: main font + heading/body fonts from theme
// ─────────────────────────────────────────────────────────────
function useGoogleFonts(config: LandingPageConfig | null | undefined) {
    useEffect(() => {
        if (!config) return

        // Collect all unique fonts to load
        const fontsToLoad = new Set<string>()
        
        // Main font family
        if (config.font_family) {
            fontsToLoad.add(config.font_family)
        }
        
        // Theme heading font
        if (config.theme_settings?.typography?.headingFont) {
            fontsToLoad.add(config.theme_settings.typography.headingFont)
        }
        
        // Theme body font
        if (config.theme_settings?.typography?.bodyFont) {
            fontsToLoad.add(config.theme_settings.typography.bodyFont)
        }

        // Filter out system fonts
        const googleFonts = Array.from(fontsToLoad).filter(f => !isSystemFont(f))
        
        if (googleFonts.length === 0) return

        // Add preconnect to Google Fonts domains (once)
        const preconnectId = 'google-fonts-preconnect'
        if (!document.getElementById(preconnectId)) {
            const preconnect1 = document.createElement('link')
            preconnect1.id = preconnectId
            preconnect1.rel = 'preconnect'
            preconnect1.href = 'https://fonts.googleapis.com'
            document.head.appendChild(preconnect1)

            const preconnect2 = document.createElement('link')
            preconnect2.rel = 'preconnect'
            preconnect2.href = 'https://fonts.gstatic.com'
            preconnect2.crossOrigin = 'anonymous'
            document.head.appendChild(preconnect2)
        }

        // Load each font — use font name as ID to avoid index-based orphaning (§12.10)
        googleFonts.forEach((fontFamily) => {
            const fontUrl = getGoogleFontUrl(fontFamily)
            const linkId = `dynamic-google-font-${fontFamily.replace(/\s+/g, '-').toLowerCase()}`

            // Skip if already loaded
            const existingLink = document.getElementById(linkId) as HTMLLinkElement | null
            if (existingLink && existingLink.href === fontUrl) {
                return
            }

            // Remove old link if different font
            if (existingLink) {
                existingLink.remove()
            }

            const link = document.createElement('link')
            link.id = linkId
            link.rel = 'stylesheet'
            link.href = fontUrl
            link.media = 'print' // Load non-blocking
            link.onload = () => { link.media = 'all' } // Apply once loaded
            document.head.appendChild(link)
        })

        // Add font-display: swap CSS (once)
        const styleId = 'font-display-swap'
        if (!document.getElementById(styleId)) {
            const style = document.createElement('style')
            style.id = styleId
            style.textContent = `
                @font-face {
                    font-display: swap !important;
                }
            `
            document.head.appendChild(style)
        }

        // Cleanup: remove font links on unmount using font-name-based IDs
        return () => {
            googleFonts.forEach((fontFamily) => {
                const linkId = `dynamic-google-font-${fontFamily.replace(/\s+/g, '-').toLowerCase()}`
                const el = document.getElementById(linkId)
                if (el) el.remove()
            })
        }
    }, [config?.font_family, config?.theme_settings?.typography?.headingFont, config?.theme_settings?.typography?.bodyFont])
}

// ─────────────────────────────────────────────────────────────
// Spotlight Cursor Tracking for Premium Cards
// ─────────────────────────────────────────────────────────────
function useSpotlightTracking() {
    useEffect(() => {
        const handleMouseMove = (e: MouseEvent) => {
            const cards = document.querySelectorAll('.lp-card-spotlight')
            cards.forEach((card) => {
                const rect = (card as HTMLElement).getBoundingClientRect()
                const x = e.clientX - rect.left
                const y = e.clientY - rect.top
                ;(card as HTMLElement).style.setProperty('--lp-mouse-x', `${x}px`)
                ;(card as HTMLElement).style.setProperty('--lp-mouse-y', `${y}px`)
            })
        }
        document.addEventListener('mousemove', handleMouseMove)
        return () => document.removeEventListener('mousemove', handleMouseMove)
    }, [])
}

// ─────────────────────────────────────────────────────────────
// Main Landing Page Component
// ─────────────────────────────────────────────────────────────
export default function LandingPagePreview() {
    const params = useParams()
    const tenantSlug = params.tenantSlug as string

    const { data, loading, error } = useLandingPageData(tenantSlug)
    const { isDarkMode, toggleDarkMode } = useDarkMode(data?.config, tenantSlug)

    // Auth modal state
    const [authModalOpen, setAuthModalOpen] = useState(false)
    const [authModalTab, setAuthModalTab] = useState<'login' | 'signup'>('login')

    const handleAuthClick = useCallback((tab: 'login' | 'signup') => {
        setAuthModalTab(tab)
        setAuthModalOpen(true)
    }, [])

    // Listen for admin panel command to open auth modal in preview
    useEffect(() => {
        const handleAuthMsg = (event: MessageEvent) => {
            // Handle open/close auth modal from admin panel
            if (event.data?.type === 'LANDING_PAGE_OPEN_AUTH_MODAL') {
                const { tab } = event.data.payload as { tab?: 'login' | 'signup' }
                setAuthModalTab(tab || 'login')
                setAuthModalOpen(true)
                window.scrollTo({ top: 0, behavior: 'smooth' })
            }
            if (event.data?.type === 'LANDING_PAGE_CLOSE_AUTH_MODAL') {
                setAuthModalOpen(false)
            }
        }
        window.addEventListener('message', handleAuthMsg)
        return () => window.removeEventListener('message', handleAuthMsg)
    }, [])

    // Load Google Fonts dynamically (main font + theme typography fonts)
    useGoogleFonts(data?.config)

    // Enable spotlight cursor tracking for premium cards
    useSpotlightTracking()

    // Handle loading/error/not-published states
    if (loading) return <LoadingState />
    if (error) return <ErrorState message={error} />
    if (!data || !data.config) return <NotPublishedState />

    const { config, sections } = data
    const theme = extractTheme(config)

    // Generate CSS variables from theme (HSL + 10-step scales + 3-layer depth)
    const cssVars = generateLandingCssVariables({
        colors: theme,
        themeSettings: config.theme_settings,
    })
    
    // Generate theme styles from theme_settings
    const themeStyles = generateThemeStyles(config.theme_settings, config.font_family || 'Readex Pro')

    // Extract i18n settings from header config (§7.4)
    const headerSettings = config.header_settings
    const availableLanguages = (headerSettings?.availableLanguages as Language[] | undefined) || ['ar']
    const showLanguageSelector = headerSettings?.showLanguageSelector === true
    const initialLanguage: Language = availableLanguages[0] || 'ar'

    return (
        <LanguageProvider
            initialLanguage={initialLanguage}
            availableLanguages={showLanguageSelector ? availableLanguages : [initialLanguage]}
            storageKey={`lp-lang-${tenantSlug}`}
        >
            <div
                className={`lp-root min-h-screen ${isDarkMode ? 'lp-dark' : ''}`}
                dir="rtl"
                lang="ar"
                style={{
                    backgroundColor: 'var(--lp-bg)',
                    color: 'var(--lp-text)',
                }}
            >
                <style>{landingStyles}</style>
                <style>{authStyles}</style>
                <style>{cssVars}</style>
                <style>{themeStyles}</style>
                {/* Reduced-motion: disable animations for users who prefer it (§8.7) */}
                <style>{`
                    @media (prefers-reduced-motion: reduce) {
                        .lp-root *, .lp-root *::before, .lp-root *::after {
                            animation-duration: 0.01ms !important;
                            animation-iteration-count: 1 !important;
                            transition-duration: 0.01ms !important;
                            scroll-behavior: auto !important;
                        }
                    }
                `}</style>

                {/* Skip to content link for keyboard navigation (§8.7) */}
                <a
                    href="#main-content"
                    className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:end-2 focus:z-[100] focus:px-4 focus:py-2 focus:rounded-lg focus:text-primary-foreground focus:text-sm focus:font-medium"
                    style={{ backgroundColor: theme.primary }}
                >
                    تخطي إلى المحتوى الرئيسي
                </a>

                {/* ═══════════════ BANNER (Top Position) ═══════════════ */}
                {config.banner_settings?.enabled && config.banner_settings?.position === 'top' && (
                    <LandingBanner settings={config.banner_settings as BannerSettings} tenantSlug={tenantSlug} />
                )}

                {/* ═══════════════ HEADER ═══════════════ */}
                <LandingHeader config={config} theme={theme} tenantSlug={tenantSlug} sections={sections} isDarkMode={isDarkMode} onToggleDarkMode={toggleDarkMode} onAuthClick={handleAuthClick} />

                {/* ═══════════════ AUTH MODAL ═══════════════ */}
                <LandingAuthModal
                    isOpen={authModalOpen}
                    onClose={() => setAuthModalOpen(false)}
                    tenantSlug={tenantSlug}
                    config={config}
                    initialTab={authModalTab}
                />

                {/* ═══════════════ SECTIONS ═══════════════ */}
                <main id="main-content">
                    {sections.map((section, sectionIndex) => (
                        <div key={section.id} id={section.section_key || `section-${section.id}`} data-section-type={section.section_type} className={section.style_overrides?.customClass || undefined}>
                            {/* Divider between sections (skip before first) */}
                            {sectionIndex > 0 && section.section_type !== 'hero' && config.theme_settings?.style?.showDividers !== false && (
                                config.theme_settings?.style?.dividerShape && config.theme_settings.style.dividerShape !== 'none'
                                    ? <SectionDivider shape={config.theme_settings.style.dividerShape} position="top" color="var(--lp-primary-hex, hsl(var(--lp-primary)))" />
                                    : <div className={config.theme_settings?.style?.glowDividers !== false ? 'lp-divider-glow' : 'lp-section-divider'} />
                            )}

                            {/* Render section based on type */}
                            <SectionRenderer
                                section={section}
                                theme={theme}
                                tenantSlug={tenantSlug}
                                config={config}
                            />
                        </div>
                    ))}
                </main>

                {/* ═══════════════ FOOTER ═══════════════ */}
                <LandingFooter config={config} theme={theme} />

                {/* ═══════════════ WEB CHAT WIDGET ═══════════════ */}
                <LandingChatWidget config={config} theme={theme} tenantSlug={tenantSlug} />

                {/* ═══════════════ BANNER (Bottom Position) ═══════════════ */}
                {config.banner_settings?.enabled && config.banner_settings?.position === 'bottom' && (
                    <div className="fixed bottom-0 start-0 end-0 z-50">
                        <LandingBanner settings={config.banner_settings as BannerSettings} tenantSlug={tenantSlug} />
                    </div>
                )}
            </div>
        </LanguageProvider>
    )
}
