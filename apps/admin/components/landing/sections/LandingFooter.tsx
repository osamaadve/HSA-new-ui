'use client'

import { Phone, Mail, MapPin } from 'lucide-react'
import type { LandingFooterProps } from './types'
import type { FooterSettings, FooterColumn, SocialLink } from '@/lib/types/landing-page'
import { useLanguage } from './i18n'
import { SocialBrandIcon } from './landing-icons'

/**
 * Landing Page Footer Component
 * Customizable footer with columns, social links, and copyright
 */
export function LandingFooter({ config, theme }: LandingFooterProps) {
    const { primary, secondary, accent } = theme
    const { t } = useLanguage()

    const footerSettings: FooterSettings = {
        style: 'simple',
        showLogo: true,
        showCopyright: true,
        copyrightText: null,
        columns: [],
        showSocialLinks: true,
        socialLinks: [],
        showContactInfo: true,
        backgroundColor: null,
        textColor: null,
        ...config.footer_settings,
    }

    const {
        style,
        showLogo,
        showCopyright,
        copyrightText,
        columns,
        showSocialLinks,
        socialLinks,
        showContactInfo,
        backgroundColor,
        textColor,
    } = footerSettings

    const bgColor = backgroundColor || secondary
    const txtColor = textColor || '#ffffff'

    const renderLogo = () => {
        if (!showLogo) return null
        return (
            <div className="flex items-center gap-3">
                {config.logo_url && config.logo_position === 'footer' && (
                    <img
                        src={config.logo_url}
                        alt="Logo"
                        className="h-10 object-contain"
                        style={{ filter: textColor ? 'none' : 'brightness(0) invert(1)' }}
                    />
                )}
                <span className="font-bold text-lg">
                    {config.page_title || ''}
                </span>
            </div>
        )
    }

    const renderCopyright = () => {
        if (!showCopyright) return null
        const text = copyrightText || `© ${new Date().getFullYear()} ${config.page_title || ''} ${t.allRightsReserved}`
        return (
            <p style={{ color: `${txtColor}99` }} className="text-sm">
                {text}
            </p>
        )
    }

    const renderSocialLinks = () => {
        if (!showSocialLinks || !socialLinks || socialLinks.length === 0) return null
        return (
            <div className="flex items-center gap-3">
                {socialLinks.map((link: SocialLink, index: number) => (
                    <a
                        key={index}
                        href={link.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="hover:scale-110 transition-transform lp-icon-interactive"
                        title={link.platform}
                    >
                        <SocialBrandIcon platform={link.platform} size={20} />
                    </a>
                ))}
            </div>
        )
    }

    const renderContactInfo = () => {
        if (!showContactInfo) return null
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const configAny = config as any
        const phone = configAny.contact_phone as string | undefined
        const email = configAny.contact_email as string | undefined
        const address = configAny.contact_address as string | undefined
        if (!phone && !email && !address) return null
        return (
            <div className="flex flex-wrap items-center gap-4 text-sm" style={{ color: `${txtColor}cc` }}>
                {phone && (
                    <a href={`tel:${phone}`} className="flex items-center gap-1.5 hover:opacity-70 transition-opacity" dir="ltr">
                        <Phone className="h-4 w-4 flex-shrink-0" aria-hidden="true" /> {phone}
                    </a>
                )}
                {email && (
                    <a href={`mailto:${email}`} className="flex items-center gap-1.5 hover:opacity-70 transition-opacity" dir="ltr">
                        <Mail className="h-4 w-4 flex-shrink-0" aria-hidden="true" /> {email}
                    </a>
                )}
                {address && (
                    <span className="flex items-center gap-1.5">
                        <MapPin className="h-4 w-4 flex-shrink-0" aria-hidden="true" /> {address}
                    </span>
                )}
            </div>
        )
    }

    const renderColumns = () => {
        if (!columns || columns.length === 0) return null
        return (
            <div className="grid grid-cols-2 md:grid-cols-4 gap-8 mb-8">
                {columns.map((column: FooterColumn, colIndex: number) => (
                    <div key={colIndex}>
                        <h4 className="font-bold mb-4">{column.title}</h4>
                        <ul className="space-y-2">
                            {column.links.map((link, linkIndex) => (
                                <li key={linkIndex}>
                                    <a
                                        href={link.href}
                                        className="text-sm hover:opacity-70 transition-opacity"
                                        style={{ color: `${txtColor}cc` }}
                                    >
                                        {link.label}
                                    </a>
                                </li>
                            ))}
                        </ul>
                    </div>
                ))}
            </div>
        )
    }

    const renderSimpleFooter = () => (
        <div className="flex flex-col md:flex-row items-center justify-between gap-6">
            {renderLogo()}
            {renderContactInfo()}
            {renderSocialLinks()}
            {renderCopyright()}
        </div>
    )

    const renderCenteredFooter = () => (
        <div className="flex flex-col items-center gap-6 text-center">
            {renderLogo()}
            {renderContactInfo()}
            {renderSocialLinks()}
            {renderCopyright()}
        </div>
    )

    const renderColumnsFooter = () => (
        <div>
            {renderColumns()}
            <div 
                className="border-t pt-6 flex flex-col md:flex-row items-center justify-between gap-4"
                style={{ borderColor: `${txtColor}20` }}
            >
                {renderLogo()}
                {renderSocialLinks()}
                {renderCopyright()}
            </div>
        </div>
    )

    const renderContent = () => {
        switch (style) {
            case 'centered':
                return renderCenteredFooter()
            case 'columns':
                return renderColumnsFooter()
            case 'simple':
            default:
                return renderSimpleFooter()
        }
    }

    return (
        <footer
            className="lp-grain relative"
            style={{
                background: backgroundColor 
                    ? backgroundColor 
                    : `linear-gradient(135deg, ${secondary} 0%, ${primary} 100%)`,
                color: txtColor,
            }}
        >
            {/* Gradient top border with glow */}
            <div
                style={{
                    height: 3,
                    background: `linear-gradient(90deg, ${accent}, ${primary}, ${secondary}, ${accent})`,
                    backgroundSize: '200% 100%',
                    animation: 'lp-btn-gradient-move 6s ease infinite',
                }}
            />

            <div className="max-w-6xl mx-auto px-6 py-12">
                {renderContent()}
            </div>
        </footer>
    )
}
