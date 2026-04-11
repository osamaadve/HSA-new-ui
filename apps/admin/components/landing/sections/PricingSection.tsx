'use client'

import { Check } from 'lucide-react'
import type { BaseSectionProps, PricingItem } from './types'
import { getAnimationDelay, useScrollReveal } from './utils'
import { sanitizeUrl } from './security'
import { useLanguage } from './i18n'
import { getSectionStyles, getSectionContainerStyles, getSectionOverlayStyles, getSectionVisibilityClass, getSectionHeadingClass, getSectionAnimationClass, getSectionAnimationDelay } from './styles'

/**
 * Pricing Section Component
 * Glass cards with gradient headers for featured plans
 */
export function PricingSection({ section, theme }: BaseSectionProps) {
    const {} = theme
    const items = section.content?.items as PricingItem[] | undefined
    const { t } = useLanguage()

    const { ref, isRevealed } = useScrollReveal()
    const sectionStyles = getSectionStyles(section.style_overrides)
    const containerStyles = getSectionContainerStyles(section.style_overrides)
    const overlayStyles = getSectionOverlayStyles(section.style_overrides)
    const visibilityClass = getSectionVisibilityClass(section.style_overrides)

    return (
        <section
            ref={ref as React.RefObject<HTMLElement>}
            className={`lp-section lp-section-bg-light lp-mesh-bg lp-grain px-6 relative lp-reveal ${isRevealed ? 'lp-revealed' : ''} ${visibilityClass} ${getSectionAnimationClass(section.style_overrides)}`}
            style={{ ...sectionStyles, ...getSectionAnimationDelay(section.style_overrides) }}
        >
            {overlayStyles && <div style={overlayStyles as React.CSSProperties} />}

            {/* Decorative elements */}
            <div className="lp-decoration-ring lp-float-slow" style={{ width: 140, height: 140, top: '5%', right: '3%' }} />
            <div className="lp-decoration-dot lp-float-medium" style={{ bottom: '10%', left: '5%', width: 8, height: 8 }} />

            <div className="lp-container text-center relative z-10" style={containerStyles}>
                {/* Heading */}
                {section.content?.heading && (
                    <h2
                        className={`lp-section-title ${getSectionHeadingClass(section.style_overrides)} lp-title-accent lp-animate`}
                        style={{ marginBottom: '1.5rem' }}
                    >
                        {section.content.heading}
                    </h2>
                )}

                {/* Description */}
                {section.content?.description && (
                    <p className="text-muted-foreground mb-16 max-w-2xl mx-auto lp-animate lp-animate-delay-1">
                        {section.content.description}
                    </p>
                )}

                {/* Pricing Cards — Phase 2 redesign */}
                {items && (
                    <div
                        className={`grid gap-8 items-start ${
                            items.length === 1 ? 'md:grid-cols-1 max-w-md mx-auto' :
                            items.length === 2 ? 'md:grid-cols-2 max-w-3xl mx-auto' :
                            'md:grid-cols-3'
                        } lp-stagger-premium`}
                    >
                        {items.map((item, index) => (
                            <div
                                key={index}
                                className={`lp-pricing-card lp-card-spotlight lp-animate ${getAnimationDelay(index)} ${
                                    item.recommended ? 'lp-pricing-recommended' : ''
                                }`}
                            >
                                {/* Recommended ribbon */}
                                {item.recommended && (
                                    <div className="lp-pricing-ribbon">
                                        {t.mostPopular}
                                    </div>
                                )}

                                <div className="p-8">
                                    {/* Plan Name */}
                                    <h3 className="text-lg font-bold mb-4 lp-text-secondary">
                                        {item.name || item.title}
                                    </h3>

                                    {/* Price with gradient */}
                                    <div className="mb-6">
                                        <span className="lp-pricing-amount">
                                            {item.price}
                                        </span>
                                        {item.period && (
                                            <span className="lp-pricing-period me-1">
                                                {' '}/ {item.period}
                                            </span>
                                        )}
                                    </div>

                                    {/* Features with check circles */}
                                    {item.features && (
                                        <ul className="space-y-3 text-end mb-8">
                                            {item.features.map((feature, fIndex) => (
                                                <li
                                                    key={fIndex}
                                                    className="flex items-center gap-3 text-sm"
                                                    style={{ color: 'var(--lp-text-muted, #737373)' }}
                                                >
                                                    <span className="lp-pricing-feature-check"><Check size={14} strokeWidth={2.5} /></span>
                                                    {feature}
                                                </li>
                                            ))}
                                        </ul>
                                    )}

                                    {/* CTA Button */}
                                    {item.cta_text && (
                                        <a
                                            href={sanitizeUrl(item.cta_url)}
                                            className={`${item.recommended ? 'lp-btn-premium' : 'lp-btn-outline-premium'} block w-full text-center`}
                                        >
                                            {item.cta_text}
                                        </a>
                                    )}
                                </div>
                            </div>
                        ))}
                    </div>
                )}
            </div>
        </section>
    )
}
