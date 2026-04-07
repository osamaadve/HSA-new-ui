'use client'

import { useState, useEffect, useRef, useCallback } from 'react'
import type { BaseSectionProps } from './types'
import type { LandingPageConfig, HeroEnhancedContent, HeroCta, HeroBgShape, HeroTransitionStyle, HeroCustomMask } from '@/lib/types/landing-page'
import { OptimizedImage } from './OptimizedImage'
import { sanitizeUrl } from './security'
import { useLanguage } from './i18n'
import { LandingIcon } from './landing-icons'

interface HeroSectionProps extends BaseSectionProps {
    config: LandingPageConfig
}

const HEIGHT_MAP = {
    auto: 'auto',
    medium: '60vh',
    large: '85vh',
    screen: '100vh',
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

const TRANSITION_CLASS_MAP: Record<HeroTransitionStyle, string> = {
    fade: 'lp-slideshow-fade',
    slide: 'lp-slideshow-slide-tr',
    zoom: 'lp-slideshow-zoom',
    blur: 'lp-slideshow-blur',
    flip: 'lp-slideshow-flip',
    kenburns: 'lp-slideshow-kenburns',
}

/* ── Custom Mask SVG Generator ── */
function buildCustomMaskSvg(m: HeroCustomMask): string {
    const nt = m.noiseType || 'turbulence'
    const fx = m.frequencyX ?? 0.02
    const fy = m.frequencyY ?? 0.04
    const oct = m.octaves ?? 4
    const sc = m.scale ?? 35
    const sd = m.seed ?? 2
    const bl = m.blur ?? 0
    const ins = m.inset ?? 30
    const br = m.borderRadius ?? 8

    const blurFilter = bl > 0 ? `<feGaussianBlur stdDeviation='${bl}'/>` : ''
    const svg = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 1440 900'><defs><filter id='cm'><feTurbulence type='${nt}' baseFrequency='${fx} ${fy}' numOctaves='${oct}' seed='${sd}'/><feDisplacementMap in='SourceGraphic' scale='${sc}'/>${blurFilter}</filter></defs><rect x='${ins}' y='${ins}' width='${1440 - ins * 2}' height='${900 - ins * 2}' rx='${br}' fill='white' filter='url(%23cm)'/></svg>`
    return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`
}

/* ── Background Shape SVG Renderer ── */
function HeroBgShapeRenderer({ shape, color, opacity }: { shape: HeroBgShape; color: string; opacity: number }) {
    if (shape === 'none') return null
    const style: React.CSSProperties = { opacity: opacity / 100 }

    switch (shape) {
        case 'shatter':
            return (
                <div className="lp-hero-bg-shape" style={style}>
                    <svg viewBox="0 0 1440 900" preserveAspectRatio="none">
                        <polygon points="0,0 400,100 200,400" fill={color} opacity="0.3" className="lp-shape-animate-1" />
                        <polygon points="400,100 800,0 600,350" fill={color} opacity="0.2" className="lp-shape-animate-2" />
                        <polygon points="800,0 1440,150 1100,500" fill={color} opacity="0.25" className="lp-shape-animate-1" />
                        <polygon points="200,400 600,350 400,700" fill={color} opacity="0.15" className="lp-shape-animate-2" />
                        <polygon points="600,350 1100,500 900,900" fill={color} opacity="0.2" className="lp-shape-animate-1" />
                        <polygon points="1100,500 1440,150 1440,900 900,900" fill={color} opacity="0.15" />
                        <polygon points="0,0 200,400 0,900" fill={color} opacity="0.1" />
                    </svg>
                </div>
            )
        case 'paint-splash':
            return (
                <div className="lp-hero-bg-shape" style={style}>
                    <svg viewBox="0 0 1440 900" preserveAspectRatio="none">
                        <ellipse cx="300" cy="200" rx="250" ry="180" fill={color} opacity="0.2" className="lp-shape-animate-1" />
                        <ellipse cx="1100" cy="350" rx="300" ry="200" fill={color} opacity="0.15" className="lp-shape-animate-2" />
                        <ellipse cx="700" cy="700" rx="350" ry="150" fill={color} opacity="0.1" className="lp-shape-animate-1" />
                        <path d="M200,100 Q350,50 400,200 T300,350 Q150,300 200,100Z" fill={color} opacity="0.25" className="lp-shape-animate-2" />
                        <path d="M1000,200 Q1200,100 1300,300 T1100,500 Q900,400 1000,200Z" fill={color} opacity="0.2" className="lp-shape-animate-1" />
                        <circle cx="500" cy="450" r="30" fill={color} opacity="0.35" />
                        <circle cx="900" cy="150" r="20" fill={color} opacity="0.3" />
                        <circle cx="1200" cy="700" r="40" fill={color} opacity="0.2" />
                    </svg>
                </div>
            )
        case 'geometric':
            return (
                <div className="lp-hero-bg-shape" style={style}>
                    <svg viewBox="0 0 1440 900" preserveAspectRatio="none">
                        <rect x="100" y="100" width="200" height="200" rx="20" fill={color} opacity="0.12" transform="rotate(15,200,200)" className="lp-shape-animate-1" />
                        <rect x="800" y="50" width="150" height="150" fill={color} opacity="0.1" transform="rotate(-10,875,125)" className="lp-shape-animate-2" />
                        <polygon points="600,300 700,500 500,500" fill={color} opacity="0.15" className="lp-shape-animate-1" />
                        <circle cx="1200" cy="400" r="100" fill="none" stroke={color} strokeWidth="2" opacity="0.2" className="lp-shape-animate-2" />
                        <circle cx="300" cy="600" r="80" fill="none" stroke={color} strokeWidth="2" opacity="0.15" className="lp-shape-animate-1" />
                        <line x1="0" y1="450" x2="1440" y2="450" stroke={color} strokeWidth="1" opacity="0.06" />
                        <line x1="720" y1="0" x2="720" y2="900" stroke={color} strokeWidth="1" opacity="0.06" />
                        <polygon points="1100,600 1200,800 1000,800" fill={color} opacity="0.1" className="lp-shape-animate-2" />
                    </svg>
                </div>
            )
        case 'liquid':
            return (
                <div className="lp-hero-bg-shape" style={style}>
                    <svg viewBox="0 0 1440 900" preserveAspectRatio="none">
                        <path d="M0,300 C200,100 400,400 600,250 S1000,350 1200,200 S1440,300 1440,300 V900 H0Z" fill={color} opacity="0.1" className="lp-shape-animate-1" />
                        <path d="M0,500 C300,350 500,600 800,450 S1200,550 1440,400 V900 H0Z" fill={color} opacity="0.08" className="lp-shape-animate-2" />
                        <ellipse cx="400" cy="400" rx="300" ry="200" fill={color} opacity="0.06" className="lp-shape-animate-1" />
                        <ellipse cx="1000" cy="300" rx="250" ry="180" fill={color} opacity="0.06" className="lp-shape-animate-2" />
                    </svg>
                </div>
            )
        case 'waves-abstract':
            return (
                <div className="lp-hero-bg-shape" style={style}>
                    <svg viewBox="0 0 1440 900" preserveAspectRatio="none">
                        <path d="M0,200 Q360,100 720,200 T1440,200" fill="none" stroke={color} strokeWidth="2" opacity="0.2" className="lp-shape-animate-1" />
                        <path d="M0,400 Q360,300 720,400 T1440,400" fill="none" stroke={color} strokeWidth="1.5" opacity="0.15" className="lp-shape-animate-2" />
                        <path d="M0,600 Q360,500 720,600 T1440,600" fill="none" stroke={color} strokeWidth="1" opacity="0.1" className="lp-shape-animate-1" />
                        <path d="M0,150 C240,50 480,250 720,150 S1200,250 1440,150 V250 C1200,350 960,150 720,250 S240,150 0,250Z" fill={color} opacity="0.06" />
                    </svg>
                </div>
            )
        case 'dots-grid':
            return (
                <div className="lp-hero-bg-shape" style={style}>
                    <svg viewBox="0 0 1440 900" preserveAspectRatio="none">
                        {Array.from({ length: 12 }, (_, row) =>
                            Array.from({ length: 18 }, (_, col) => (
                                <circle
                                    key={`${row}-${col}`}
                                    cx={col * 85 + 30}
                                    cy={row * 80 + 30}
                                    r={(row + col) % 3 === 0 ? 4 : 2}
                                    fill={color}
                                    opacity={(row + col) % 2 === 0 ? 0.2 : 0.08}
                                />
                            ))
                        )}
                    </svg>
                </div>
            )
        case 'circles':
            return (
                <div className="lp-hero-bg-shape" style={style}>
                    <svg viewBox="0 0 1440 900" preserveAspectRatio="none">
                        <circle cx="200" cy="200" r="180" fill="none" stroke={color} strokeWidth="1.5" opacity="0.15" className="lp-shape-animate-1" />
                        <circle cx="200" cy="200" r="120" fill="none" stroke={color} strokeWidth="1" opacity="0.1" className="lp-shape-animate-2" />
                        <circle cx="1100" cy="400" r="250" fill="none" stroke={color} strokeWidth="2" opacity="0.12" className="lp-shape-animate-2" />
                        <circle cx="1100" cy="400" r="160" fill={color} opacity="0.04" className="lp-shape-animate-1" />
                        <circle cx="600" cy="700" r="150" fill="none" stroke={color} strokeWidth="1.5" opacity="0.1" className="lp-shape-animate-1" />
                        <circle cx="1300" cy="100" r="80" fill={color} opacity="0.06" className="lp-shape-animate-2" />
                        <circle cx="400" cy="500" r="60" fill={color} opacity="0.05" />
                    </svg>
                </div>
            )
        default:
            return null
    }
}

/**
 * Hero Section Component (Enhanced - Phase 5)
 * Supports slideshow, content animations, bg shapes, multiple layouts, and CTAs
 */
export function HeroSection({ section, theme, config }: HeroSectionProps) {
    const { primary, secondary, accent, background } = theme
    const content = section.content as HeroEnhancedContent | undefined
    const { t } = useLanguage()

    const layout = content?.layout || { variant: 'centered', height: 'large', contentWidth: 'default', verticalAlign: 'center' }
    const bgSettings = content?.background || { type: 'gradient' as const }
    const decoration = content?.decoration || { showPattern: true, showBlobs: true }
    const ctas = content?.ctas || []
    const textColor = content?.textColor || '#ffffff'
    const headingSize = content?.headingSize || 'default'
    const badgeColor = content?.badgeColor
    const contentAnim = content?.contentAnimation

    // ── Slideshow state ──
    const slideshow = bgSettings.slideshow
    const slideshowImages = slideshow?.images || []
    const isSlideshow = bgSettings.type === 'slideshow' && slideshowImages.length > 0
    const [currentSlide, setCurrentSlide] = useState(0)
    const [prevSlide, setPrevSlide] = useState(-1)
    const [isPaused, setIsPaused] = useState(false)
    const timerRef = useRef<ReturnType<typeof setInterval> | null>(null)

    const goToSlide = useCallback((index: number) => {
        setPrevSlide(currentSlide)
        setCurrentSlide(index)
    }, [currentSlide])

    const nextSlide = useCallback(() => {
        if (slideshowImages.length <= 1) return
        goToSlide((currentSlide + 1) % slideshowImages.length)
    }, [currentSlide, slideshowImages.length, goToSlide])

    const prevSlideNav = useCallback(() => {
        if (slideshowImages.length <= 1) return
        goToSlide((currentSlide - 1 + slideshowImages.length) % slideshowImages.length)
    }, [currentSlide, slideshowImages.length, goToSlide])

    // Auto-play timer
    useEffect(() => {
        if (!isSlideshow || slideshow?.autoPlay === false || isPaused || slideshowImages.length <= 1) {
            if (timerRef.current) clearInterval(timerRef.current)
            return
        }
        const interval = (slideshow?.interval || 5) * 1000
        timerRef.current = setInterval(nextSlide, interval)
        return () => { if (timerRef.current) clearInterval(timerRef.current) }
    }, [isSlideshow, slideshow?.autoPlay, slideshow?.interval, isPaused, slideshowImages.length, nextSlide])

    // ── Helpers ──
    const transitionClass = TRANSITION_CLASS_MAP[slideshow?.transition || 'fade'] || 'lp-slideshow-fade'
    const transitionDuration = slideshow?.transitionDuration || 800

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
            case 'slideshow':
                return { backgroundColor: '#0A0A0A' }
            case 'gradient':
            default: {
                const from = bgSettings.gradient?.from || primary
                const to = bgSettings.gradient?.to || secondary
                return {
                    background: `linear-gradient(135deg, ${from} 0%, ${to} 50%, ${from} 100%)`,
                    backgroundSize: '200% 200%',
                    animation: 'gradient-shift 8s ease infinite',
                }
            }
        }
    }

    const getOverlayStyles = (): React.CSSProperties | null => {
        if (bgSettings.type === 'image' && bgSettings.image?.overlay) {
            return {
                position: 'absolute', inset: 0,
                backgroundColor: bgSettings.image.overlay,
                opacity: (bgSettings.image.overlayOpacity ?? 50) / 100,
            }
        }
        if (bgSettings.type === 'video' && bgSettings.video?.overlay) {
            return {
                position: 'absolute', inset: 0,
                backgroundColor: bgSettings.video.overlay,
                opacity: (bgSettings.video.overlayOpacity ?? 50) / 100,
            }
        }
        return null
    }

    const getContentAlignment = () => {
        switch (layout.variant) {
            case 'left-aligned': return 'text-end items-end'
            case 'right-aligned': return 'text-start items-start'
            case 'split-image-right':
            case 'split-image-left': return 'text-end'
            default: return 'text-center items-center'
        }
    }

    const isSplitLayout = layout.variant === 'split-image-right' || layout.variant === 'split-image-left'
    const overlayStyles = getOverlayStyles()
    const maskStyle = decoration.maskStyle || 'none'
    const isCustomMask = maskStyle === 'custom'
    const maskClass = maskStyle !== 'none' && !isCustomMask ? `lp-hero-mask lp-hero-mask-${maskStyle}` : ''
    const maskSizeStyle: React.CSSProperties = maskStyle !== 'none' ? (() => {
        const base: Record<string, string> = {
            WebkitMaskSize: `${decoration.maskWidth ?? 100}% ${decoration.maskHeight ?? 100}%`,
            maskSize: `${decoration.maskWidth ?? 100}% ${decoration.maskHeight ?? 100}%`,
            WebkitMaskPosition: 'center',
            maskPosition: 'center',
            WebkitMaskRepeat: 'no-repeat',
            maskRepeat: 'no-repeat',
        }
        if (isCustomMask) {
            const customUrl = buildCustomMaskSvg(decoration.customMask || {})
            base.WebkitMaskImage = customUrl
            base.maskImage = customUrl
        }
        return base as unknown as React.CSSProperties
    })() : {}

    // ── Intro animation class ──
    const introType = contentAnim?.intro || 'none'
    const introClass = introType !== 'none' ? `lp-hero-intro lp-hero-intro-${introType}` : ''
    const stagger = contentAnim?.stagger !== false
    const staggerDelay = contentAnim?.staggerDelay || 120

    const renderCta = (cta: HeroCta, index: number) => {
        const sizeClass = CTA_SIZE_MAP[cta.size || 'md']
        const isPrimary = cta.style === 'primary'
        return (
            <a
                key={index}
                href={sanitizeUrl(cta.url)}
                className={`${isPrimary ? 'lp-btn-premium' : 'lp-btn-outline-premium'} ${sizeClass} font-bold`}
                style={{
                    ...(!isPrimary && { borderColor: `${textColor}88`, color: textColor }),
                }}
            >
                {cta.icon && <span className="ms-2 inline-flex"><LandingIcon name={cta.icon} size={18} /></span>}
                {cta.text}
            </a>
        )
    }

    const renderContent = () => {
        let childIndex = 0
        const delay = (i: number) => stagger && introClass ? { animationDelay: `${i * staggerDelay}ms` } : undefined

        return (
            <div className={`relative z-10 px-6 flex flex-col ${getContentAlignment()} ${CONTENT_WIDTH_MAP[layout.contentWidth || 'default']} mx-auto ${introClass}`}>
                {/* Badge */}
                {content?.badge && (
                    <div className="lp-badge-premium mb-6 lp-animate" style={{ ...(badgeColor ? { backgroundColor: `${badgeColor}22`, color: badgeColor, borderColor: `${badgeColor}44` } : undefined), ...delay(childIndex++) }}>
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
                            ...delay(childIndex++),
                        }}
                    />
                )}

                {/* Heading */}
                <h1
                    className="lp-hero-title lp-animate"
                    style={{
                        color: textColor,
                        lineHeight: 1.2,
                        marginBottom: '1.5rem',
                        textShadow: '0 2px 30px rgba(0,0,0,0.15)',
                        fontSize: headingSize === 'xl' ? '4.5rem' : headingSize === 'large' ? '3.5rem' : undefined,
                        ...delay(childIndex++),
                    }}
                >
                    {content?.heading || section.content?.heading || t.heroTitle}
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
                            ...delay(childIndex++),
                        }}
                    >
                        {content?.subheading || section.content?.subheading}
                    </p>
                )}

                {/* CTAs */}
                {ctas.length > 0 ? (
                    <div className="flex flex-wrap gap-4 lp-animate lp-animate-delay-2 justify-center" style={delay(childIndex++)}>
                        {ctas.map((cta, index) => renderCta(cta, index))}
                    </div>
                ) : config.cta_enabled && config.cta_text ? (
                    <div className="lp-animate lp-animate-delay-2" style={delay(childIndex++)}>
                        <a href={sanitizeUrl(config.cta_url)} className="lp-btn-premium px-10 py-4 font-bold text-lg">
                            {config.cta_text}
                        </a>
                    </div>
                ) : null}
            </div>
        )
    }

    return (
        <section
            className={`lp-section lp-grain relative overflow-hidden ${maskClass}`}
            style={{
                minHeight: HEIGHT_MAP[layout.height || 'large'],
                display: 'flex',
                alignItems: layout.verticalAlign === 'top' ? 'flex-start' : layout.verticalAlign === 'bottom' ? 'flex-end' : 'center',
                justifyContent: 'center',
                paddingTop: layout.verticalAlign === 'top' ? '6rem' : undefined,
                paddingBottom: layout.verticalAlign === 'bottom' ? '6rem' : undefined,
                ...getBackgroundStyles(),
                ...maskSizeStyle,
            }}
            onMouseEnter={isSlideshow && slideshow?.pauseOnHover ? () => setIsPaused(true) : undefined}
            onMouseLeave={isSlideshow && slideshow?.pauseOnHover ? () => setIsPaused(false) : undefined}
        >
            {/* Slideshow Background */}
            {isSlideshow && (
                <div className={`lp-slideshow ${transitionClass}`}>
                    {slideshowImages.map((img, idx) => (
                        <div
                            key={idx}
                            className={`lp-slideshow-slide ${idx === currentSlide ? 'lp-slide-active' : ''} ${idx === prevSlide ? 'lp-slide-prev' : ''}`}
                            style={{
                                backgroundImage: `url(${img.url})`,
                                transitionDuration: `${transitionDuration}ms`,
                            }}
                            role="img"
                            aria-label={img.alt || `Slide ${idx + 1}`}
                        />
                    ))}
                    {slideshow?.overlay && (
                        <div
                            className="lp-slideshow-overlay"
                            style={{
                                backgroundColor: slideshow.overlay,
                                opacity: (slideshow.overlayOpacity ?? 40) / 100,
                            }}
                        />
                    )}
                </div>
            )}

            {/* Video Background */}
            {bgSettings.type === 'video' && bgSettings.video?.url && (
                <video autoPlay muted loop playsInline poster={bgSettings.video.poster} className="absolute inset-0 w-full h-full object-cover">
                    <source src={bgSettings.video.url} type="video/mp4" />
                </video>
            )}

            {/* Overlay */}
            {overlayStyles && <div style={overlayStyles as React.CSSProperties} />}

            {/* Background Shape */}
            {decoration.bgShape && decoration.bgShape !== 'none' && (
                <HeroBgShapeRenderer
                    shape={decoration.bgShape}
                    color={decoration.bgShapeColor || textColor}
                    opacity={decoration.bgShapeOpacity ?? 30}
                />
            )}

            {/* Decorative blobs */}
            {decoration.showBlobs && (
                <>
                    <div className="lp-blob" style={{ width: 500, height: 500, top: -100, right: -100, background: accent, animationDelay: '0s' }} />
                    <div className="lp-blob" style={{ width: 400, height: 400, bottom: -80, left: -80, background: 'var(--lp-card-bg, #ffffff)', animationDelay: '4s' }} />
                </>
            )}

            {/* Dot pattern */}
            {decoration.showPattern && (
                <div className="lp-hero-bg-pattern" style={{ color: decoration.patternColor || 'var(--lp-card-bg, #ffffff)' }} />
            )}

            {/* Premium floating decorations */}
            <div className="lp-decoration-ring lp-float-slow" style={{ width: 160, height: 160, top: '15%', right: '8%', borderColor: `${textColor}10` }} />
            <div className="lp-decoration-ring lp-float-medium" style={{ width: 80, height: 80, bottom: '20%', left: '10%', borderColor: `${textColor}10` }} />

            {/* Split Layout */}
            {isSplitLayout ? (
                <div className="relative z-10 w-full max-w-7xl mx-auto px-6 grid md:grid-cols-2 gap-12 items-center">
                    {layout.variant === 'split-image-left' && content?.media?.url && (
                        <div className="order-1 md:order-1">
                            <OptimizedImage src={content.media.url} alt={content.media.alt || ''} className="w-full lp-rounded-lg shadow-elevated lp-animate" fill objectFit="cover" style={{ aspectRatio: '4/3' }} />
                        </div>
                    )}
                    <div className={layout.variant === 'split-image-left' ? 'order-2 md:order-2' : 'order-2 md:order-1'}>
                        {renderContent()}
                    </div>
                    {layout.variant === 'split-image-right' && content?.media?.url && (
                        <div className="order-1 md:order-2">
                            <OptimizedImage src={content.media.url} alt={content.media.alt || ''} className="w-full lp-rounded-lg shadow-elevated lp-animate" fill objectFit="cover" style={{ aspectRatio: '4/3' }} />
                        </div>
                    )}
                </div>
            ) : (
                renderContent()
            )}

            {/* Slideshow indicators */}
            {isSlideshow && slideshow?.showIndicators !== false && slideshowImages.length > 1 && (
                <div className="lp-slideshow-indicators">
                    {slideshowImages.map((_, idx) => (
                        <button key={idx} className={`lp-slideshow-dot ${idx === currentSlide ? 'active' : ''}`} onClick={() => goToSlide(idx)} aria-label={`Slide ${idx + 1}`} />
                    ))}
                </div>
            )}

            {/* Slideshow arrows */}
            {isSlideshow && slideshow?.showArrows !== false && slideshowImages.length > 1 && (
                <>
                    <button className="lp-slideshow-arrow lp-arrow-prev" onClick={prevSlideNav} aria-label="Previous slide">‹</button>
                    <button className="lp-slideshow-arrow lp-arrow-next" onClick={nextSlide} aria-label="Next slide">›</button>
                </>
            )}

            {/* Bottom wave — hidden when SVG divider shapes are active to avoid doubling */}
            {(!config.theme_settings?.style?.dividerShape || config.theme_settings.style.dividerShape === 'none') && (
                <div style={{ position: 'absolute', bottom: -1, left: 0, right: 0 }}>
                    <svg viewBox="0 0 1440 100" fill="none" xmlns="http://www.w3.org/2000/svg" style={{ display: 'block', width: '100%' }}>
                        <path d="M0 40C360 80 720 0 1080 40C1260 60 1380 80 1440 40V100H0V40Z" fill={background} />
                    </svg>
                </div>
            )}
        </section>
    )
}
