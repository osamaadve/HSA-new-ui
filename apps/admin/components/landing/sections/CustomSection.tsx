'use client'

import type { BaseSectionProps } from './types'
import { useScrollReveal } from './utils'
import { getSectionStyles, getSectionContainerStyles, getSectionOverlayStyles, getSectionVisibilityClass, getSectionHeadingClass, getSectionAnimationClass, getSectionAnimationDelay } from './styles'

/**
 * Custom Section Component
 * Generic section with heading and description
 */
export function CustomSection({ section }: BaseSectionProps) {
    const { ref, isRevealed } = useScrollReveal()
    const sectionStyles = getSectionStyles(section.style_overrides)
    const containerStyles = getSectionContainerStyles(section.style_overrides)
    const overlayStyles = getSectionOverlayStyles(section.style_overrides)
    const visibilityClass = getSectionVisibilityClass(section.style_overrides)

    return (
        <section ref={ref as React.RefObject<HTMLElement>} className={`lp-section lp-mesh-bg lp-grain px-6 relative lp-reveal ${isRevealed ? 'lp-revealed' : ''} ${visibilityClass} ${getSectionAnimationClass(section.style_overrides)}`} style={{ ...sectionStyles, ...getSectionAnimationDelay(section.style_overrides) }}>
            {overlayStyles && <div style={overlayStyles as React.CSSProperties} />}

            {/* Decorative elements */}
            <div className="lp-decoration-ring lp-float-slow" style={{ width: 90, height: 90, top: '10%', right: '6%' }} />
            <div className="lp-decoration-dot lp-float-medium" style={{ bottom: '15%', left: '5%', width: 8, height: 8 }} />

            <div className="lp-container text-center relative z-10" style={{ ...containerStyles, maxWidth: containerStyles.maxWidth || '56rem' }}>
                {/* Heading */}
                <h2
                    className={`lp-section-title ${getSectionHeadingClass(section.style_overrides)} lp-title-accent lp-animate`}
                    style={{ marginBottom: '1.5rem' }}
                >
                    {section.content?.heading || section.section_key}
                </h2>

                {/* Description */}
                {section.content?.description && (
                    <p className="text-muted-foreground leading-relaxed text-lg lp-animate lp-animate-delay-1">
                        {section.content.description}
                    </p>
                )}
            </div>
        </section>
    )
}
