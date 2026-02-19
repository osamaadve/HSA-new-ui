'use client'

import type { BaseSectionProps, PricingItem } from './types'
import { getAnimationDelay } from './utils'
import { sanitizeUrl } from './security'

/**
 * Pricing Section Component
 * Glass cards with gradient headers for featured plans
 */
export function PricingSection({ section, theme }: BaseSectionProps) {
    const { primary, secondary, accent, background, primaryRgb } = theme
    const items = section.content?.items as PricingItem[] | undefined

    return (
        <section
            className="lp-section py-24 px-6"
            style={{
                background: `linear-gradient(180deg, ${primary}05 0%, ${background} 100%)`,
                ...section.style_overrides,
            }}
        >
            <div className="max-w-6xl mx-auto text-center">
                {/* Heading */}
                {section.content?.heading && (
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
                        {section.content.heading}
                    </h2>
                )}

                {/* Description */}
                {section.content?.description && (
                    <p className="text-gray-500 mb-16 max-w-2xl mx-auto lp-animate lp-animate-delay-1">
                        {section.content.description}
                    </p>
                )}

                {/* Pricing Cards */}
                {items && (
                    <div
                        className={`grid gap-8 ${
                            items.length === 1 ? 'md:grid-cols-1' :
                            items.length === 2 ? 'md:grid-cols-2' :
                            'md:grid-cols-3'
                        }`}
                    >
                        {items.map((item, index) => (
                            <div
                                key={index}
                                className={`lp-card overflow-hidden lp-animate ${getAnimationDelay(index)} ${
                                    item.recommended ? 'relative' : ''
                                }`}
                                style={{
                                    transform: item.recommended ? 'scale(1.05)' : 'none',
                                    border: item.recommended
                                        ? `2px solid ${primary}`
                                        : '1px solid rgba(0,0,0,0.06)',
                                    boxShadow: item.recommended
                                        ? `0 20px 60px rgba(${primaryRgb}, 0.15)`
                                        : undefined,
                                }}
                            >
                                {/* Gradient header for recommended */}
                                {item.recommended && (
                                    <div
                                        className="py-2 text-center text-white text-sm font-bold"
                                        style={{
                                            background: `linear-gradient(135deg, ${primary}, ${secondary})`,
                                        }}
                                    >
                                        الأكثر طلباً
                                    </div>
                                )}

                                <div className="p-8">
                                    {/* Plan Name */}
                                    <h3
                                        className="text-xl font-bold mb-2"
                                        style={{ color: secondary }}
                                    >
                                        {item.name || item.title}
                                    </h3>

                                    {/* Price */}
                                    <div className="mb-6">
                                        <span
                                            className="text-4xl font-extrabold lp-gradient-text"
                                            style={{
                                                backgroundImage: `linear-gradient(135deg, ${primary}, ${secondary})`,
                                            }}
                                        >
                                            {item.price}
                                        </span>
                                        {item.period && (
                                            <span className="text-gray-400 text-sm mr-1">
                                                {' '}
                                                / {item.period}
                                            </span>
                                        )}
                                    </div>

                                    {/* Features */}
                                    {item.features && (
                                        <ul className="space-y-3 text-right mb-8">
                                            {item.features.map((feature, fIndex) => (
                                                <li
                                                    key={fIndex}
                                                    className="flex items-center gap-2 text-gray-600 text-sm"
                                                >
                                                    <span
                                                        className="flex-shrink-0 w-5 h-5 rounded-full flex items-center justify-center text-xs text-white"
                                                        style={{
                                                            background: `linear-gradient(135deg, ${primary}, ${accent})`,
                                                        }}
                                                    >
                                                        ✓
                                                    </span>
                                                    {feature}
                                                </li>
                                            ))}
                                        </ul>
                                    )}

                                    {/* CTA Button */}
                                    {item.cta_text && (
                                        <a
                                            href={sanitizeUrl(item.cta_url)}
                                            className="lp-cta-btn block w-full py-3 rounded-xl font-semibold text-center transition-all"
                                            style={{
                                                background: item.recommended
                                                    ? `linear-gradient(135deg, ${primary}, ${secondary})`
                                                    : 'transparent',
                                                color: item.recommended ? '#ffffff' : primary,
                                                border: item.recommended
                                                    ? 'none'
                                                    : `2px solid ${primary}`,
                                                textDecoration: 'none',
                                            }}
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
