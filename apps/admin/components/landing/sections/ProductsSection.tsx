'use client'

import type { TenantSectionProps, ProductItem } from './types'
import { useScrollReveal } from './utils'
import { DynamicProductsSection } from '../dynamic-products-section'
import { useLanguage } from './i18n'
import { LandingIcon } from './landing-icons'
import { getSectionStyles, getSectionContainerStyles, getSectionOverlayStyles, getSectionVisibilityClass, getSectionCardClass, getSectionHeadingClass, getSectionAnimationClass, getSectionAnimationDelay } from './styles'

/**
 * Products Section Component
 * Displays products either from static content or dynamic catalog
 */
export function ProductsSection({ section, theme, tenantSlug }: TenantSectionProps) {
    const { primary, secondary, accent } = theme
    const isDynamic = section.content?.data_source === 'catalog'
    const items = section.content?.items as ProductItem[] | undefined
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
    const colsClass = columns === 2 ? 'md:grid-cols-2' : columns === 4 ? 'md:grid-cols-4' : 'md:grid-cols-3'
    const entranceClass = cardAnimation !== 'none' ? `lp-card-entrance-${cardAnimation}` : ''
    const staggerClass = `lp-stagger-${staggerSpeed}`

    return (
        <section
            ref={ref as React.RefObject<HTMLElement>}
            className={`lp-section lp-section-bg-light lp-mesh-bg lp-grain px-6 relative lp-reveal ${isRevealed ? 'lp-revealed' : ''} ${visibilityClass} ${animClass}`}
            style={{ ...sectionStyles, ...animDelay }}
        >
            {overlayStyles && <div style={overlayStyles as React.CSSProperties} />}

            {/* Decorative elements */}
            <div className="lp-decoration-ring lp-float-medium" style={{ width: 110, height: 110, top: '8%', left: '4%' }} />
            <div className="lp-decoration-dot lp-float-slow" style={{ bottom: '10%', right: '5%', width: 8, height: 8 }} />

            <div className="lp-container relative z-10" style={containerStyles}>
                {isDynamic ? (
                    <DynamicProductsSection
                        tenantSlug={tenantSlug}
                        heading={section.content?.heading || t.productsTitle}
                        description={section.content?.description}
                        categoryId={section.content?.category_id}
                        featuredOnly={section.content?.featured_only}
                        maxItems={section.content?.max_items || 6}
                        displayStyle={section.content?.display_style || 'grid'}
                        colorPrimary={primary}
                        colorSecondary={secondary}
                        colorAccent={accent}
                    />
                ) : (
                    <div className="text-center">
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
                            {section.content?.heading || t.productsTitle}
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

                        {/* Product Cards */}
                        {items && items.length > 0 && (
                            <div className={`${isListLayout ? 'lp-list-layout' : `grid ${colsClass}`} ${gapClass} ${entranceClass} ${staggerClass}`}>
                                {items.map((item, index) => (
                                    <div
                                        key={index}
                                        className={`lp-card-premium lp-card-spotlight ${isListLayout ? 'text-start' : 'text-center'} ${cardClass} ${hoverClass}`}
                                    >
                                        {item.icon && (
                                            <div className={`lp-icon-premium ${isListLayout ? '' : 'mx-auto'} mb-5 ${iconExtraClass}`}>
                                                <LandingIcon name={item.icon} size={28} />
                                            </div>
                                        )}
                                        <div>
                                            <h3 className="text-lg font-bold mb-2 lp-text-secondary">
                                                {item.title}
                                            </h3>
                                            {item.price && (
                                                <p className="text-sm font-semibold mb-2 lp-text-primary">
                                                    {item.price}
                                                </p>
                                            )}
                                            {item.badge && (
                                                <span className="lp-badge-premium text-xs mb-2 inline-block">
                                                    {item.badge}
                                                </span>
                                            )}
                                            <p className="text-muted-foreground text-sm leading-relaxed">
                                                {item.description}
                                            </p>
                                        </div>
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
                )}
            </div>
        </section>
    )
}
