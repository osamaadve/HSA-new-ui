'use client'

import type { BaseSectionProps, FeatureItem } from './types'
import { useScrollReveal } from './utils'
import { useLanguage } from './i18n'
import { LandingIcon } from './landing-icons'
import { 
    getSectionStyles, 
    getSectionContainerStyles, 
    getSectionOverlayStyles,
    getSectionVisibilityClass,
    getSectionCardClass,
    getSectionHeadingClass,
    getSectionAnimationClass,
    getSectionAnimationDelay 
} from './styles'

/**
 * Features Section Component
 * Grid of feature cards with step numbers, icon glow, and hover effects
 */
export function FeaturesSection({ section, theme }: BaseSectionProps) {
    const {} = theme
    const items = section.content?.items as FeatureItem[] | undefined
    const styleOverrides = section.style_overrides
    const { ref, isRevealed } = useScrollReveal()
    const { t } = useLanguage()
    
    const sectionStyles = getSectionStyles(styleOverrides)
    const containerStyles = getSectionContainerStyles(styleOverrides)
    const visibilityClass = getSectionVisibilityClass(styleOverrides)
    const overlayStyles = getSectionOverlayStyles(styleOverrides)
    const cardClass = getSectionCardClass(styleOverrides)
    const headingClass = getSectionHeadingClass(styleOverrides)
    const animClass = getSectionAnimationClass(styleOverrides)
    const animDelay = getSectionAnimationDelay(styleOverrides)

    // Display settings from content
    const displayLayout = section.content?.display_layout || 'grid'
    const columns = section.content?.columns || 3
    const gap = section.content?.gap || 'normal'
    const hoverEffect = section.content?.hover_effect || 'default'
    const iconStyle = section.content?.icon_style || 'default'

    const cardAnimation = section.content?.card_animation || 'fade-up'
    const staggerSpeed = section.content?.stagger_speed || 'normal'

    const hoverClass = hoverEffect === 'default' ? '' : hoverEffect === 'none' ? '' : `lp-hover-${hoverEffect}`
    const iconExtraClass = iconStyle === 'default' ? '' : `lp-icon-${iconStyle}`
    const gapClass = `lp-gap-${gap}`
    const isListLayout = displayLayout === 'list'
    const colsClass = columns === 2 ? 'md:grid-cols-2' : columns === 4 ? 'md:grid-cols-4' : 'md:grid-cols-2 lg:grid-cols-3'
    const entranceClass = cardAnimation !== 'none' ? `lp-card-entrance-${cardAnimation}` : ''
    const staggerClass = `lp-stagger-${staggerSpeed}`

    return (
        <section 
            ref={ref as React.RefObject<HTMLElement>}
            className={`lp-section lp-mesh-bg lp-grain px-6 relative lp-reveal ${isRevealed ? 'lp-revealed' : ''} ${visibilityClass} ${animClass}`}
            style={{ ...sectionStyles, ...animDelay }}
        >
            {overlayStyles && <div style={overlayStyles as React.CSSProperties} />}

            {/* Decorative elements */}
            <div className="lp-decoration-ring lp-float-slow" style={{ width: 120, height: 120, top: '10%', right: '5%' }} />
            <div className="lp-decoration-dot lp-float-medium" style={{ top: '20%', left: '8%' }} />
            <div className="lp-decoration-dot lp-float-slow" style={{ bottom: '15%', right: '12%', width: 8, height: 8 }} />

            <div className="lp-container text-center relative z-10" style={containerStyles}>
                {/* Intro */}
                {section.content?.badge_text && (
                    <div className="lp-section-badge lp-animate">{section.content.badge_text}</div>
                )}
                {section.content?.subtitle && (
                    <div className="lp-section-subtitle lp-animate">{section.content.subtitle}</div>
                )}

                {/* Heading */}
                <h2
                    className={`lp-section-title ${headingClass} lp-title-accent lp-animate`}
                    style={{ marginBottom: '1.5rem' }}
                >
                    {section.content?.heading || t.featuresTitle}
                </h2>

                {/* Description */}
                {section.content?.description && (
                    <p
                        className="text-muted-foreground mb-16 max-w-2xl mx-auto lp-animate lp-animate-delay-1"
                        style={{ fontSize: 'var(--lp-section-desc-size)', lineHeight: 1.8 }}
                    >
                        {section.content.description}
                    </p>
                )}

                {/* Feature Cards — Phase 2 redesign with step numbers */}
                {items && (
                    <div className={`${isListLayout ? 'lp-list-layout' : `grid ${colsClass}`} ${gapClass} ${entranceClass} ${staggerClass}`} style={{ marginTop: '1.5rem' }}>
                        {items.map((item, index) => (
                            <div
                                key={index}
                                className={`lp-feature-card lp-card-spotlight ${cardClass} ${hoverClass}`}
                            >
                                {/* Step number badge */}
                                <div className="lp-feature-number">
                                    {String(index + 1).padStart(2, '0')}
                                </div>

                                {/* Icon with hover glow */}
                                {item.icon && (
                                    <div className={`lp-feature-icon ${iconExtraClass}`}>
                                        <LandingIcon name={item.icon} size={28} />
                                    </div>
                                )}

                                <h3 className="text-lg font-bold mb-3 lp-text-secondary">
                                    {item.title}
                                </h3>
                                <p className="text-muted-foreground leading-relaxed text-sm">
                                    {item.description}
                                </p>

                                {/* Connector line (hidden on last column) */}
                                {!isListLayout && index % 3 !== 2 && index < items.length - 1 && (
                                    <div className="lp-feature-connector hidden lg:block" />
                                )}
                            </div>
                        ))}
                    </div>
                )}

                {/* Outro */}
                {section.content?.cta_text && section.content?.cta_url && (
                    <a href={section.content.cta_url} className="lp-section-cta lp-animate">
                        {section.content.cta_text}
                    </a>
                )}
                {section.content?.footer_note && (
                    <p className="lp-section-footer-note lp-animate">{section.content.footer_note}</p>
                )}
            </div>
        </section>
    )
}
