'use client'

import type { BaseSectionProps } from './types'
import type { LandingPageConfig, HeroEnhancedContent, HeroCta } from '@/lib/types/landing-page'
import { OptimizedImage } from './OptimizedImage'
import { sanitizeUrl } from './security'

interface HeroSectionProps extends BaseSectionProps {
    config: LandingPageConfig
}

const HEIGHT_MAP = {
    auto: 'auto',
    medium: '60vh',
    large: '85vh',
    screen: '100vh',
}

const HEADING_SIZE_MAP = {
    default: '2.5rem',
    large: '3.5rem',
    xl: '4.5rem',
}

const CONTENT_WIDTH_MAP = {
    narrow: 'max-w-2xl',
    default: 'max-w-4xl',
    wide: 'max-w-6xl',
}

const CTA_SIZE_MAP = {
    sm: 'px-5 py-2 text-sm',
    md: 'px-8 py-3 text-base',
    lg: 'px-10 py-4 text-lg',
}

/**
 * Hero Section Component (Enhanced - Phase 4)
 * Supports multiple layouts, backgrounds, CTAs, and decorations
 */
export function HeroSection({ section, theme, config }: HeroSectionProps) {
    const { primary, secondary, accent, background, primaryRgb } = theme
    const content = section.content as HeroEnhancedContent | undefined

    const layout = content?.layout || { variant: 'centered', height: 'large', contentWidth: 'default', verticalAlign: 'center' }
    const bgSettings = content?.background || { type: 'gradient' }
    const decoration = content?.decoration || { showPattern: true, showBlobs: true }
    const ctas = content?.ctas || []
    const textColor = content?.textColor || '#ffffff'
    const headingSize = HEADING_SIZE_MAP[content?.headingSize || 'default']

    const getBackgroundStyles = (): React.CSSProperties => {
        switch (bgSettings.type) {
            case 'color':
                return { backgroundColor: bgSettings.color || primary }
            case 'image':
                return {
                    backgroundImage: `url(${bgSettings.image?.url})`,
                    backgroundSize: bgSettings.image?.position === 'contain' ? 'contain' : 'cover',
                    backgroundPosition: 'center',
                    backgroundAttachment: bgSettings.image?.parallax ? 'fixed' : 'scroll',
                }
            case 'video':
                return { backgroundColor: '#000' }
            case 'gradient':
            default:
                const from = bgSettings.gradient?.from || primary
                const to = bgSettings.gradient?.to || secondary
                return {
                    background: `linear-gradient(135deg, ${from} 0%, ${to} 50%, ${from} 100%)`,
                    backgroundSize: '200% 200%',
                    animation: 'gradient-shift 8s ease infinite',
                }
        }
    }

    const getOverlayStyles = (): React.CSSProperties | null => {
        if (bgSettings.type === 'image' && bgSettings.image?.overlay) {
            return {
                position: 'absolute',
                inset: 0,
                backgroundColor: bgSettings.image.overlay,
                opacity: (bgSettings.image.overlayOpacity ?? 50) / 100,
            }
        }
        if (bgSettings.type === 'video' && bgSettings.video?.overlay) {
            return {
                position: 'absolute',
                inset: 0,
                backgroundColor: bgSettings.video.overlay,
                opacity: (bgSettings.video.overlayOpacity ?? 50) / 100,
            }
        }
        return null
    }

    const getContentAlignment = () => {
        switch (layout.variant) {
            case 'left-aligned':
                return 'text-end items-end'
            case 'right-aligned':
                return 'text-start items-start'
            case 'split-image-right':
            case 'split-image-left':
                return 'text-end'
            default:
                return 'text-center items-center'
        }
    }

    const isSplitLayout = layout.variant === 'split-image-right' || layout.variant === 'split-image-left'
    const overlayStyles = getOverlayStyles()

    const renderCta = (cta: HeroCta, index: number) => {
        const sizeClass = CTA_SIZE_MAP[cta.size || 'md']
        const isSecondary = cta.style === 'secondary' || cta.style === 'outline' || cta.style === 'ghost'

        const baseStyles: React.CSSProperties = {
            backgroundColor: cta.style === 'primary' ? '#ffffff' : 'transparent',
            color: cta.style === 'primary' ? primary : '#ffffff',
            border: cta.style === 'outline' ? '2px solid #ffffff' : 'none',
            boxShadow: cta.style === 'primary' ? '0 8px 30px rgba(0,0,0,0.2)' : 'none',
        }

        return (
            <a
                key={index}
                href={sanitizeUrl(cta.url)}
                className={`lp-cta-btn inline-block rounded-full font-bold transition-all ${sizeClass}`}
                style={baseStyles}
            >
                {cta.icon && <span className="ms-2">{cta.icon}</span>}
                {cta.text}
            </a>
        )
    }

    const renderContent = () => (
        <div className={`relative z-10 px-6 flex flex-col ${getContentAlignment()} ${CONTENT_WIDTH_MAP[layout.contentWidth || 'default']} mx-auto`}>
            {/* Badge */}
            {content?.badge && (
                <div 
                    className="inline-block px-4 py-1 rounded-full text-sm font-medium mb-6 lp-animate"
                    style={{ 
                        backgroundColor: content.badgeColor || accent,
                        color: '#ffffff',
                    }}
                >
                    {content.badge}
                </div>
            )}

            {/* Logo in Hero */}
            {config.logo_url && config.logo_position === 'hero' && (
                <OptimizedImage
                    src={config.logo_url}
                    alt="Logo"
                    className="h-24 mb-8 lp-animate"
                    height={96}
                    objectFit="contain"
                    priority={true}
                    style={{ 
                        filter: 'drop-shadow(0 4px 20px rgba(0,0,0,0.2))',
                        alignSelf: layout.variant === 'centered' ? 'center' : 'flex-start',
                    }}
                />
            )}

            {/* Heading */}
            <h1
                className="lp-hero-title lp-animate"
                style={{
                    fontSize: headingSize,
                    fontWeight: 800,
                    color: textColor,
                    lineHeight: 1.2,
                    marginBottom: '1.5rem',
                    textShadow: '0 2px 30px rgba(0,0,0,0.15)',
                }}
            >
                {content?.heading || section.content?.heading || 'مرحباً بك'}
            </h1>

            {/* Subheading */}
            {(content?.subheading || section.content?.subheading) && (
                <p
                    className="lp-animate lp-animate-delay-1"
                    style={{
                        fontSize: '1.25rem',
                        color: `${textColor}dd`,
                        marginBottom: '2.5rem',
                        maxWidth: '600px',
                        lineHeight: 1.7,
                    }}
                >
                    {content?.subheading || section.content?.subheading}
                </p>
            )}

            {/* CTAs */}
            {ctas.length > 0 ? (
                <div className="flex flex-wrap gap-4 lp-animate lp-animate-delay-2 justify-center">
                    {ctas.map((cta, index) => renderCta(cta, index))}
                </div>
            ) : config.cta_enabled && config.cta_text ? (
                <div className="lp-animate lp-animate-delay-2">
                    <a
                        href={sanitizeUrl(config.cta_url)}
                        className="lp-cta-btn inline-block px-10 py-4 rounded-full font-bold text-lg transition-all"
                        style={{
                            backgroundColor: '#ffffff',
                            color: primary,
                            boxShadow: `0 8px 30px rgba(${primaryRgb}, 0.3)`,
                        }}
                    >
                        {config.cta_text}
                    </a>
                </div>
            ) : null}
        </div>
    )

    return (
        <section
            className="lp-section relative overflow-hidden"
            style={{
                minHeight: HEIGHT_MAP[layout.height || 'large'],
                display: 'flex',
                alignItems: layout.verticalAlign === 'top' ? 'flex-start' : layout.verticalAlign === 'bottom' ? 'flex-end' : 'center',
                justifyContent: 'center',
                paddingTop: layout.verticalAlign === 'top' ? '6rem' : undefined,
                paddingBottom: layout.verticalAlign === 'bottom' ? '6rem' : undefined,
                ...getBackgroundStyles(),
            }}
        >
            {/* Video Background */}
            {bgSettings.type === 'video' && bgSettings.video?.url && (
                <video
                    autoPlay
                    muted
                    loop
                    playsInline
                    poster={bgSettings.video.poster}
                    className="absolute inset-0 w-full h-full object-cover"
                >
                    <source src={bgSettings.video.url} type="video/mp4" />
                </video>
            )}

            {/* Overlay */}
            {overlayStyles && <div style={overlayStyles as React.CSSProperties} />}

            {/* Decorative blobs */}
            {decoration.showBlobs && (
                <>
                    <div
                        className="lp-blob"
                        style={{
                            width: 500,
                            height: 500,
                            top: -100,
                            right: -100,
                            background: accent,
                            animationDelay: '0s',
                        }}
                    />
                    <div
                        className="lp-blob"
                        style={{
                            width: 400,
                            height: 400,
                            bottom: -80,
                            left: -80,
                            background: '#ffffff',
                            animationDelay: '4s',
                        }}
                    />
                </>
            )}

            {/* Dot pattern */}
            {decoration.showPattern && (
                <div className="lp-hero-bg-pattern" style={{ color: decoration.patternColor || '#ffffff' }} />
            )}

            {/* Split Layout */}
            {isSplitLayout ? (
                <div className="relative z-10 w-full max-w-7xl mx-auto px-6 grid md:grid-cols-2 gap-12 items-center">
                    {layout.variant === 'split-image-left' && content?.media?.url && (
                        <div className="order-1 md:order-1">
                            <OptimizedImage
                                src={content.media.url}
                                alt={content.media.alt || ''}
                                className="w-full rounded-2xl shadow-elevated lp-animate"
                                fill
                                objectFit="cover"
                                style={{ aspectRatio: '4/3' }}
                            />
                        </div>
                    )}
                    <div className={layout.variant === 'split-image-left' ? 'order-2 md:order-2' : 'order-2 md:order-1'}>
                        {renderContent()}
                    </div>
                    {layout.variant === 'split-image-right' && content?.media?.url && (
                        <div className="order-1 md:order-2">
                            <OptimizedImage
                                src={content.media.url}
                                alt={content.media.alt || ''}
                                className="w-full rounded-2xl shadow-elevated lp-animate"
                                fill
                                objectFit="cover"
                                style={{ aspectRatio: '4/3' }}
                            />
                        </div>
                    )}
                </div>
            ) : (
                renderContent()
            )}

            {/* Bottom wave */}
            <div style={{ position: 'absolute', bottom: -1, left: 0, right: 0 }}>
                <svg
                    viewBox="0 0 1440 100"
                    fill="none"
                    xmlns="http://www.w3.org/2000/svg"
                    style={{ display: 'block', width: '100%' }}
                >
                    <path
                        d="M0 40C360 80 720 0 1080 40C1260 60 1380 80 1440 40V100H0V40Z"
                        fill={background}
                    />
                </svg>
            </div>
        </section>
    )
}
