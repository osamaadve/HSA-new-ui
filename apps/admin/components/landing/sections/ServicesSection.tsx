'use client'

import type { TenantSectionProps, ServiceItem } from './types'
import { getAnimationDelay, useScrollReveal } from './utils'
import { DynamicServicesSection } from '../dynamic-services-section'
import { useLanguage } from './i18n'
import { getSectionStyles, getSectionContainerStyles, getSectionOverlayStyles, getSectionVisibilityClass, getSectionCardClass, getSectionHeadingClass, getSectionAnimationClass, getSectionAnimationDelay } from './styles'

/**
 * Services Section Component
 * Displays services either from static content or dynamic catalog
 */
export function ServicesSection({ section, theme, tenantSlug }: TenantSectionProps) {
    const { primary, secondary } = theme
    const isDynamic = section.content?.data_source === 'catalog'
    const items = section.content?.items as ServiceItem[] | undefined
    const { t } = useLanguage()

    const { ref, isRevealed } = useScrollReveal()
    const sectionStyles = getSectionStyles(section.style_overrides)
    const containerStyles = getSectionContainerStyles(section.style_overrides)
    const overlayStyles = getSectionOverlayStyles(section.style_overrides)
    const visibilityClass = getSectionVisibilityClass(section.style_overrides)
    const cardClass = getSectionCardClass(section.style_overrides)
    const headingClass = getSectionHeadingClass(section.style_overrides)
    const animClass = getSectionAnimationClass(section.style_overrides)
    const animDelay = getSectionAnimationDelay(section.style_overrides)

    return (
        <section
            ref={ref as React.RefObject<HTMLElement>}
            className={`lp-section lp-section-bg-light lp-mesh-bg lp-grain px-6 relative lp-reveal ${isRevealed ? 'lp-revealed' : ''} ${visibilityClass} ${animClass}`}
            style={{ ...sectionStyles, ...animDelay }}
        >
            {overlayStyles && <div style={overlayStyles as React.CSSProperties} />}

            {/* Decorative elements */}
            <div className="lp-decoration-ring lp-float-medium" style={{ width: 100, height: 100, bottom: '10%', left: '3%' }} />
            <div className="lp-decoration-dot lp-float-slow" style={{ top: '15%', right: '6%', width: 8, height: 8 }} />

            <div className="lp-container relative z-10" style={containerStyles}>
                {isDynamic ? (
                    <DynamicServicesSection
                        tenantSlug={tenantSlug}
                        heading={section.content?.heading || t.servicesTitle}
                        description={section.content?.description}
                        sectionCode={section.content?.section_code}
                        featuredOnly={section.content?.featured_only}
                        maxItems={section.content?.max_items || 6}
                        displayStyle={section.content?.display_style || 'grid'}
                        colorPrimary={primary}
                        colorSecondary={secondary}
                    />
                ) : (
                    <div className="text-center">
                        {/* Heading */}
                        <h2
                            className={`lp-section-title ${headingClass} lp-title-accent lp-animate`}
                            style={{ marginBottom: '1.5rem' }}
                        >
                            {section.content?.heading || t.servicesTitle}
                        </h2>

                        {/* Description */}
                        {section.content?.description && (
                            <p
                                className="text-muted-foreground mb-16 max-w-2xl mx-auto lp-animate lp-animate-delay-1"
                                style={{ lineHeight: 1.8 }}
                            >
                                {section.content.description}
                            </p>
                        )}

                        {/* Service Cards */}
                        {items && (
                            <div className="grid md:grid-cols-3 gap-8 lp-stagger-premium">
                                {items.map((item, index) => (
                                    <div
                                        key={index}
                                        className={`lp-card-premium lp-card-spotlight text-center lp-animate ${getAnimationDelay(index)} ${cardClass}`}
                                    >
                                        {item.icon && (
                                            <div className="lp-icon-premium mx-auto mb-5">
                                                {item.icon}
                                            </div>
                                        )}
                                        <h3
                                            className="text-lg font-bold mb-2 lp-text-secondary"
                                        >
                                            {item.title}
                                        </h3>
                                        <p className="text-muted-foreground text-sm leading-relaxed">
                                            {item.description}
                                        </p>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                )}
            </div>
        </section>
    )
}
