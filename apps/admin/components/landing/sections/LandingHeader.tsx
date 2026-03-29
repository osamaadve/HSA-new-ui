'use client'

import { useState, useEffect, useRef } from 'react'
import { Menu, X } from 'lucide-react'
import type { LandingHeaderProps } from './types'
import type { HeaderSettings, NavItem, SocialLink, LandingPageSection } from '@/lib/types/landing-page'
import { useFocusTrap } from './useFocusTrap'
import { useLanguage, type Language } from './i18n'

const SOCIAL_ICONS: Record<string, string> = {
    whatsapp: '📱',
    instagram: '📸',
    twitter: '🐦',
    facebook: '👤',
    linkedin: '💼',
    tiktok: '🎵',
    youtube: '🎬',
    snapchat: '👻',
}

const HEIGHT_MAP = {
    compact: 'py-2',
    normal: 'py-3',
    tall: 'py-5',
}

const SECTION_TYPE_LABELS: Record<string, string> = {
    hero: 'الرئيسية',
    features: 'المميزات',
    services: 'الخدمات',
    products: 'المنتجات',
    about: 'من نحن',
    statistics: 'الإحصائيات',
    testimonials: 'آراء العملاء',
    faq: 'الأسئلة الشائعة',
    contact: 'تواصل معنا',
    gallery: 'معرض الصور',
    pricing: 'الأسعار',
}

interface LandingHeaderExtendedProps extends LandingHeaderProps {
    sections?: LandingPageSection[]
}

/**
 * Landing Page Header Component
 * Customizable navbar with logo, navigation, social links, and CTA
 */
export function LandingHeader({ config, theme, tenantSlug, sections = [], isDarkMode: propIsDarkMode, onToggleDarkMode }: LandingHeaderExtendedProps & { isDarkMode?: boolean; onToggleDarkMode?: () => void }) {
    const { primary, secondary, primaryRgb, background } = theme
    const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false)
    
    // Use language context
    const { language, setLanguage, t } = useLanguage()

    // Focus trap for mobile menu
    const { containerRef: mobileMenuRef } = useFocusTrap<HTMLElement>({
        isActive: isMobileMenuOpen,
        onEscape: () => setIsMobileMenuOpen(false),
        restoreFocus: true,
    })

    // Prevent scroll when menu open
    useEffect(() => {
        if (isMobileMenuOpen) {
            document.body.style.overflow = 'hidden'
        }
        return () => {
            document.body.style.overflow = ''
        }
    }, [isMobileMenuOpen])
    
    const headerSettings: HeaderSettings = {
        style: 'solid',
        sticky: true,
        showLogo: true,
        showTenantName: true,
        showCta: true,
        navItems: [],
        autoGenerateSectionLinks: true,
        showPhone: false,
        showEmail: false,
        socialLinks: [],
        layout: 'logo-right',
        height: 'normal',
        showThemeToggle: false,
        showLanguageSelector: false,
        availableLanguages: ['ar'],
        ...config.header_settings,
    }

    const {
        style,
        sticky,
        showLogo,
        showTenantName,
        showCta,
        navItems,
        autoGenerateSectionLinks,
        showPhone,
        showEmail,
        socialLinks,
        layout,
        height,
        showThemeToggle,
        showLanguageSelector,
        availableLanguages,
    } = headerSettings

    // Auto-generate section links from visible sections
    const generatedNavItems: NavItem[] = autoGenerateSectionLinks && sections.length > 0
        ? sections
            .filter(s => s.is_visible && s.section_type !== 'hero')
            .map(s => ({
                label: s.content?.heading || SECTION_TYPE_LABELS[s.section_type] || s.section_type,
                href: `#${s.section_key}`,
                type: 'section' as const,
            }))
        : []

    const effectiveNavItems = navItems.length > 0 ? navItems : generatedNavItems

    const getHeaderStyle = () => {
        switch (style) {
            case 'transparent':
                return { background: 'transparent' }
            case 'gradient':
                return { background: `linear-gradient(135deg, ${primary}15, ${secondary}15)` }
            case 'solid':
            default:
                return { background: 'rgba(255, 255, 255, 0.95)' }
        }
    }

    const renderLogo = () => {
        if (showLogo && config.logo_url && config.logo_position === 'header') {
            return (
                <img
                    src={config.logo_url}
                    alt="Logo"
                    className="h-10 object-contain"
                />
            )
        }
        if (showTenantName) {
            return (
                <span
                    className="text-xl font-bold lp-gradient-text"
                    style={{ backgroundImage: `linear-gradient(135deg, ${primary}, ${secondary})` }}
                >
                    {config.page_title || tenantSlug}
                </span>
            )
        }
        return null
    }

    const renderNavItems = () => {
        if (!effectiveNavItems || effectiveNavItems.length === 0) return null
        return (
            <nav className="hidden md:flex items-center gap-6" aria-label="التنقل الرئيسي">
                {effectiveNavItems.map((item: NavItem, index: number) => (
                    <a
                        key={index}
                        href={item.href}
                        target={item.type === 'external' ? '_blank' : undefined}
                        rel={item.type === 'external' ? 'noopener noreferrer' : undefined}
                        className="text-sm font-medium hover:opacity-70 transition-opacity"
                        style={{ color: secondary }}
                        aria-label={item.type === 'external' ? `${item.label} (يفتح في نافذة جديدة)` : undefined}
                    >
                        {item.label}
                    </a>
                ))}
            </nav>
        )
    }

    const renderThemeToggle = () => {
        if (!showThemeToggle) return null
        return (
            <button
                onClick={onToggleDarkMode}
                className="p-2 rounded-full hover:bg-muted transition-colors"
                title={propIsDarkMode ? t.switchToLight : t.switchToDark}
                aria-label={propIsDarkMode ? t.switchToLight : t.switchToDark}
            >
                {propIsDarkMode ? '☀️' : '🌙'}
            </button>
        )
    }

    const renderLanguageSelector = () => {
        if (!showLanguageSelector || !availableLanguages || availableLanguages.length < 2) return null
        return (
            <div className="relative">
                <label htmlFor="language-selector" className="sr-only">{t.selectLanguage}</label>
                <select
                    id="language-selector"
                    value={language}
                    onChange={(e) => setLanguage(e.target.value as Language)}
                    className="appearance-none bg-transparent border border-border rounded-md px-3 py-1 text-sm cursor-pointer hover:border-border transition-colors"
                    style={{ color: secondary }}
                    aria-label={t.selectLanguage}
                >
                    {availableLanguages.includes('ar') && <option value="ar">العربية</option>}
                    {availableLanguages.includes('en') && <option value="en">English</option>}
                </select>
            </div>
        )
    }

    const renderContactInfo = () => {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const configAny = config as any
        const phone = configAny.contact_phone as string | undefined
        const email = configAny.contact_email as string | undefined
        const hasInfo = (showPhone && phone) || (showEmail && email)
        if (!hasInfo) return null
        return (
            <div className="hidden md:flex items-center gap-3 text-sm" style={{ color: secondary }}>
                {showPhone && phone && (
                    <a href={`tel:${phone}`} className="flex items-center gap-1 hover:opacity-70 transition-opacity" dir="ltr">
                        <span aria-hidden="true">📞</span> {phone}
                    </a>
                )}
                {showEmail && email && (
                    <a href={`mailto:${email}`} className="flex items-center gap-1 hover:opacity-70 transition-opacity" dir="ltr">
                        <span aria-hidden="true">✉️</span> {email}
                    </a>
                )}
            </div>
        )
    }

    const renderSocialLinks = () => {
        if (!socialLinks || socialLinks.length === 0) return null
        return (
            <div className="hidden md:flex items-center gap-2" role="list" aria-label="روابط التواصل الاجتماعي">
                {socialLinks.map((link: SocialLink, index: number) => (
                    <a
                        key={index}
                        href={link.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-lg hover:scale-110 transition-transform"
                        title={link.platform}
                        aria-label={`تابعنا على ${link.platform} (يفتح في نافذة جديدة)`}
                        role="listitem"
                    >
                        <span aria-hidden="true">{SOCIAL_ICONS[link.platform] || '🔗'}</span>
                    </a>
                ))}
            </div>
        )
    }

    const renderCta = () => {
        if (!showCta || !config.cta_enabled || !config.cta_text) return null
        return (
            <a
                href={config.cta_url || '#'}
                className="lp-cta-btn px-5 py-2 rounded-full text-sm font-semibold text-primary-foreground"
                style={{
                    background: `linear-gradient(135deg, ${primary}, ${secondary})`,
                    boxShadow: `0 4px 15px rgba(${primaryRgb}, 0.3)`,
                }}
            >
                {config.cta_text}
            </a>
        )
    }

    const renderMobileMenuButton = () => {
        if (!effectiveNavItems || effectiveNavItems.length === 0) return null
        return (
            <button
                onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
                className="md:hidden p-2 rounded-lg hover:bg-muted transition-colors"
                aria-label={isMobileMenuOpen ? t.closeMenu : t.menu}
                aria-expanded={isMobileMenuOpen}
                aria-controls="mobile-menu"
            >
                {isMobileMenuOpen ? (
                    <X className="h-6 w-6" style={{ color: secondary }} />
                ) : (
                    <Menu className="h-6 w-6" style={{ color: secondary }} />
                )}
            </button>
        )
    }

    const renderMobileMenu = () => {
        if (!isMobileMenuOpen || !effectiveNavItems || effectiveNavItems.length === 0) return null
        return (
            <div
                id="mobile-menu"
                className="fixed inset-0 z-50 md:hidden"
                role="dialog"
                aria-modal="true"
                aria-label="قائمة التنقل"
            >
                {/* Backdrop */}
                <div
                    className="absolute inset-0 bg-black/50 backdrop-blur-sm"
                    onClick={() => setIsMobileMenuOpen(false)}
                    aria-hidden="true"
                />
                
                {/* Menu Panel */}
                <nav
                    ref={mobileMenuRef}
                    className="absolute top-0 end-0 h-full w-72 max-w-[85vw] bg-card text-card-foreground shadow-elevated"
                    style={{ animation: 'slideInRight 0.3s ease-out' }}
                >
                    {/* Header */}
                    <div className="flex items-center justify-between p-4 border-b border-border-subtle">
                        {renderLogo()}
                        <button
                            onClick={() => setIsMobileMenuOpen(false)}
                            className="p-2 rounded-lg hover:bg-muted transition-colors"
                            aria-label="إغلاق القائمة"
                        >
                            <X className="h-5 w-5" style={{ color: secondary }} />
                        </button>
                    </div>
                    
                    {/* Nav Items */}
                    <div className="p-4 space-y-1">
                        {effectiveNavItems.map((item: NavItem, index: number) => (
                            <a
                                key={index}
                                href={item.href}
                                target={item.type === 'external' ? '_blank' : undefined}
                                rel={item.type === 'external' ? 'noopener noreferrer' : undefined}
                                onClick={() => setIsMobileMenuOpen(false)}
                                className="block px-4 py-3 rounded-lg text-base font-medium hover:bg-background transition-colors"
                                style={{ color: secondary }}
                            >
                                {item.label}
                            </a>
                        ))}
                    </div>
                    
                    {/* Social Links */}
                    {socialLinks && socialLinks.length > 0 && (
                        <div className="px-4 py-3 border-t border-border-subtle">
                            <div className="flex items-center gap-4 justify-center">
                                {socialLinks.map((link: SocialLink, index: number) => (
                                    <a
                                        key={index}
                                        href={link.url}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="text-2xl hover:scale-110 transition-transform"
                                        title={link.platform}
                                        aria-label={link.platform}
                                    >
                                        {SOCIAL_ICONS[link.platform] || '🔗'}
                                    </a>
                                ))}
                            </div>
                        </div>
                    )}
                    
                    {/* CTA Button */}
                    {showCta && config.cta_enabled && config.cta_text && (
                        <div className="p-4 border-t border-border-subtle">
                            <a
                                href={config.cta_url || '#'}
                                onClick={() => setIsMobileMenuOpen(false)}
                                className="block w-full px-5 py-3 rounded-xl text-center font-semibold text-primary-foreground"
                                style={{
                                    background: `linear-gradient(135deg, ${primary}, ${secondary})`,
                                    boxShadow: `0 4px 15px rgba(${primaryRgb}, 0.3)`,
                                }}
                            >
                                {config.cta_text}
                            </a>
                        </div>
                    )}
                </nav>
                
                {/* Animation styles */}
                <style>{`
                    @keyframes slideInRight {
                        from { transform: translateX(100%); opacity: 0; }
                        to { transform: translateX(0); opacity: 1; }
                    }
                `}</style>
            </div>
        )
    }

    const renderContent = () => {
        switch (layout) {
            case 'logo-center':
                return (
                    <>
                        <div className="flex-1 flex items-center justify-start gap-4">
                            {renderContactInfo()}
                            {renderNavItems()}
                            {renderSocialLinks()}
                        </div>
                        <div className="flex items-center">
                            {renderLogo()}
                        </div>
                        <div className="flex-1 flex items-center justify-end gap-4">
                            {renderThemeToggle()}
                            {renderLanguageSelector()}
                            {renderCta()}
                            {renderMobileMenuButton()}
                        </div>
                    </>
                )
            case 'logo-left':
                return (
                    <>
                        <div className="flex items-center gap-4">
                            {renderContactInfo()}
                            {renderNavItems()}
                            {renderSocialLinks()}
                        </div>
                        <div className="flex items-center gap-4">
                            {renderThemeToggle()}
                            {renderLanguageSelector()}
                            {renderCta()}
                            {renderLogo()}
                            {renderMobileMenuButton()}
                        </div>
                    </>
                )
            case 'logo-right':
            default:
                return (
                    <>
                        <div className="flex items-center gap-4">
                            {renderLogo()}
                        </div>
                        <div className="flex items-center gap-6">
                            {renderContactInfo()}
                            {renderNavItems()}
                            {renderSocialLinks()}
                            {renderThemeToggle()}
                            {renderLanguageSelector()}
                            {renderCta()}
                            {renderMobileMenuButton()}
                        </div>
                    </>
                )
        }
    }

    return (
        <>
            <header
                className={`lp-glass z-50 ${sticky ? 'sticky top-0' : 'relative'}`}
                style={{
                    ...getHeaderStyle(),
                    borderBottom: '1px solid rgba(0,0,0,0.06)',
                    backdropFilter: style === 'transparent' ? 'none' : 'blur(12px)',
                }}
            >
                <div className={`max-w-7xl mx-auto px-6 ${HEIGHT_MAP[height]} flex items-center justify-between`}>
                    {renderContent()}
                </div>
            </header>
            {renderMobileMenu()}
        </>
    )
}
