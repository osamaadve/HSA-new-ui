'use client'

import type { TenantSectionProps, ServiceItem } from './types'
import { getAnimationDelay } from './utils'
import { DynamicServicesSection } from '../dynamic-services-section'

/**
 * Services Section Component
 * Displays services either from static content or dynamic catalog
 */
export function ServicesSection({ section, theme, tenantSlug }: TenantSectionProps) {
    const { primary, secondary, background } = theme
    const isDynamic = section.content?.data_source === 'catalog'
    const items = section.content?.items as ServiceItem[] | undefined

    return (
        <section
            className="lp-section py-24 px-6"
            style={{
                background: `linear-gradient(180deg, ${background} 0%, ${primary}08 100%)`,
                ...section.style_overrides,
            }}
        >
            <div className="max-w-6xl mx-auto">
                {isDynamic ? (
                    <DynamicServicesSection
                        tenantSlug={tenantSlug}
                        heading={section.content?.heading || 'خدماتنا'}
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
                            className="lp-section-title lp-animate"
                            style={{
                                fontSize: '2.25rem',
                                fontWeight: 700,
                                marginBottom: '1rem',
                                background: `linear-gradient(135deg, ${primary}, ${secondary})`,
                                backgroundClip: 'text',
                                WebkitBackgroundClip: 'text',
                                WebkitTextFillColor: 'transparent',
                            }}
                        >
                            {section.content?.heading || 'خدماتنا'}
                        </h2>

                        {/* Description */}
                        {section.content?.description && (
                            <p
                                className="text-gray-500 mb-16 max-w-2xl mx-auto lp-animate lp-animate-delay-1"
                                style={{ lineHeight: 1.8 }}
                            >
                                {section.content.description}
                            </p>
                        )}

                        {/* Service Cards */}
                        {items && (
                            <div className="grid md:grid-cols-3 gap-8">
                                {items.map((item, index) => (
                                    <div
                                        key={index}
                                        className={`lp-card p-8 text-center lp-animate ${getAnimationDelay(index)}`}
                                    >
                                        {item.icon && (
                                            <div
                                                className="mx-auto mb-5 w-14 h-14 rounded-xl flex items-center justify-center text-2xl"
                                                style={{
                                                    background: `linear-gradient(135deg, ${primary}15, ${secondary}15)`,
                                                    color: primary,
                                                }}
                                            >
                                                {item.icon}
                                            </div>
                                        )}
                                        <h3
                                            className="text-lg font-bold mb-2"
                                            style={{ color: secondary }}
                                        >
                                            {item.title}
                                        </h3>
                                        <p className="text-gray-500 text-sm leading-relaxed">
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
