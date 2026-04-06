'use client'

import type { BaseSectionProps, FeatureItem } from './types'
import { getAnimationDelay, useScrollReveal } from './utils'
import { useLanguage } from './i18n'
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
                    <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-10 lp-stagger-premium" style={{ marginTop: '1.5rem' }}>
                        {items.map((item, index) => (
                            <div
                                key={index}
                                className={`lp-feature-card lp-card-spotlight lp-animate ${getAnimationDelay(index)} ${cardClass}`}
                            >
                                {/* Step number badge */}
                                <div className="lp-feature-number">
                                    {String(index + 1).padStart(2, '0')}
                                </div>

                                {/* Icon with hover glow */}
                                {item.icon && (
                                    <div className="lp-feature-icon">
                                        {item.icon}
                                    </div>
                                )}

                                <h3 className="text-lg font-bold mb-3 lp-text-secondary">
                                    {item.title}
                                </h3>
                                <p className="text-muted-foreground leading-relaxed text-sm">
                                    {item.description}
                                </p>

                                {/* Connector line (hidden on last column) */}
                                {index % 3 !== 2 && index < items.length - 1 && (
                                    <div className="lp-feature-connector hidden lg:block" />
                                )}
                            </div>
                        ))}
                    </div>
                )}
            </div>
        </section>
    )
}
