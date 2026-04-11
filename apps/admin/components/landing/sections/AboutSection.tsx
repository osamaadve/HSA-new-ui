'use client'

import type { BaseSectionProps } from './types'
import { useScrollReveal } from './utils'
import { useLanguage } from './i18n'
import { LandingIcon } from './landing-icons'
import { getSectionStyles, getSectionContainerStyles, getSectionOverlayStyles, getSectionVisibilityClass, getSectionCardClass, getSectionHeadingClass, getSectionAnimationClass, getSectionAnimationDelay } from './styles'

/**
 * About Section Component — Phase 2
 * Centered text with mission/vision boxes and gradient accents
 */
export function AboutSection({ section, theme }: BaseSectionProps) {
    const {} = theme
    const { ref, isRevealed } = useScrollReveal()
    const { t } = useLanguage()
    const content = section.content
    const items = content?.items as Array<{ icon?: string; title?: string; description?: string }> | undefined

    const sectionStyles = getSectionStyles(section.style_overrides)
    const containerStyles = getSectionContainerStyles(section.style_overrides)
    const overlayStyles = getSectionOverlayStyles(section.style_overrides)
    const visibilityClass = getSectionVisibilityClass(section.style_overrides)
    const cardClass = getSectionCardClass(section.style_overrides)

    return (
        <section ref={ref as React.RefObject<HTMLElement>} className={`lp-section lp-mesh-bg lp-grain px-6 relative lp-reveal ${isRevealed ? 'lp-revealed' : ''} ${visibilityClass} ${getSectionAnimationClass(section.style_overrides)}`} style={{ ...sectionStyles, ...getSectionAnimationDelay(section.style_overrides) }}>
            {overlayStyles && <div style={overlayStyles as React.CSSProperties} />}

            {/* Decorative elements */}
            <div className="lp-decoration-ring lp-float-slow" style={{ width: 90, height: 90, top: '12%', right: '8%' }} />
            <div className="lp-decoration-dot lp-float-medium" style={{ bottom: '18%', left: '6%', width: 8, height: 8 }} />

            <div className="lp-container text-center relative z-10" style={{ ...containerStyles, maxWidth: containerStyles.maxWidth || '56rem' }}>
                <div className="lp-animate">
                    {/* Heading */}
                    <h2
                        className={`lp-section-title ${getSectionHeadingClass(section.style_overrides)} lp-title-accent`}
                        style={{ marginBottom: '1.5rem' }}
                    >
                        {content?.heading || t.aboutTitle}
                    </h2>
                </div>

                {/* Description */}
                {content?.description && (
                    <p
                        className="text-muted-foreground leading-loose text-lg lp-animate lp-animate-delay-1 mb-12"
                        style={{ lineHeight: 2 }}
                    >
                        {content.description}
                    </p>
                )}

                {/* Mission / Vision boxes (if items provided) */}
                {items && items.length > 0 && (
                    <div className={`grid gap-6 lp-stagger-premium ${items.length === 1 ? 'max-w-lg mx-auto' : items.length === 2 ? 'md:grid-cols-2' : 'md:grid-cols-3'}`}>
                        {items.map((item, index) => (
                            <div key={index} className={`lp-about-box lp-animate text-start ${cardClass}`}>
                                {item.icon && (
                                    <div className="lp-about-box-icon"><LandingIcon name={item.icon} size={24} /></div>
                                )}
                                {item.title && (
                                    <h3 className="text-lg font-bold mb-2 lp-text-secondary">{item.title}</h3>
                                )}
                                {item.description && (
                                    <p className="text-muted-foreground text-sm leading-relaxed">{item.description}</p>
                                )}
                            </div>
                        ))}
                    </div>
                )}
            </div>
        </section>
    )
}
