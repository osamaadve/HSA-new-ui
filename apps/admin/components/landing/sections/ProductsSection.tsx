'use client'

import type { TenantSectionProps, ProductItem } from './types'
import type { WhatsAppForwarding } from '@/lib/types/landing-page'
import { useScrollReveal } from './utils'
import { DynamicProductsSection } from '../dynamic-products-section'
import { useLanguage } from './i18n'
import { LandingIcon } from './landing-icons'
import { getSectionStyles, getSectionContainerStyles, getSectionOverlayStyles, getSectionVisibilityClass, getSectionCardClass, getSectionHeadingClass, getSectionAnimationClass, getSectionAnimationDelay } from './styles'

/** Build a WhatsApp click-to-chat URL from forwarding settings and product data */
function buildWhatsAppUrl(
    settings: WhatsAppForwarding,
    product: { title?: string; price?: string; badge?: string; name_ar?: string }
): string {
    const phone = settings.phone_number.replace(/[^0-9+]/g, '').replace('+', '')
    const message = settings.message_template
        .replace(/{product_name}/g, product.title || product.name_ar || '')
        .replace(/{product_price}/g, product.price || '')
        .replace(/{product_badge}/g, product.badge || '')
    return `https://wa.me/${phone}?text=${encodeURIComponent(message)}`
}

/**
 * Products Section Component
 * Displays products either from static content or dynamic catalog
 */
export function ProductsSection({ section, theme, tenantSlug }: TenantSectionProps) {
    const { primary, secondary, accent } = theme
    const isDynamic = section.content?.data_source === 'catalog'
    const items = section.content?.items as ProductItem[] | undefined
    const { t } = useLanguage()
    const waSettings = section.content?.whatsapp_forwarding as WhatsAppForwarding | undefined
    const waEnabled = waSettings?.enabled && waSettings?.phone_number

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
                        whatsappForwarding={waEnabled ? waSettings : undefined}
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
                                {items.map((item, index) => {
                                    const handleCardClick = waEnabled && waSettings
                                        ? () => {
                                            const url = buildWhatsAppUrl(waSettings, item)
                                            if (waSettings.open_in_new_tab) {
                                                window.open(url, '_blank', 'noopener')
                                            } else {
                                                window.location.href = url
                                            }
                                        }
                                        : undefined

                                    return (
                                    <div
                                        key={index}
                                        className={`lp-card-premium lp-card-spotlight ${isListLayout ? 'text-start' : 'text-center'} ${cardClass} ${hoverClass} ${waEnabled ? 'cursor-pointer' : ''}`}
                                        onClick={handleCardClick}
                                        role={waEnabled ? 'button' : undefined}
                                        tabIndex={waEnabled ? 0 : undefined}
                                        onKeyDown={waEnabled ? (e) => { if (e.key === 'Enter' || e.key === ' ') handleCardClick?.() } : undefined}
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
                                        {waEnabled && (
                                            <div className="mt-3 inline-flex items-center gap-1.5 text-xs font-medium lp-text-primary opacity-70">
                                                <svg viewBox="0 0 24 24" className="h-4 w-4 fill-current" aria-hidden="true">
                                                    <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z" />
                                                </svg>
                                                استفسر عبر واتساب
                                            </div>
                                        )}
                                    </div>
                                    )
                                })}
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
