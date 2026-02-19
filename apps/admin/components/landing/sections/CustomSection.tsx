'use client'

import type { BaseSectionProps } from './types'

/**
 * Custom Section Component
 * Generic section with heading and description
 */
export function CustomSection({ section, theme }: BaseSectionProps) {
    const { primary, secondary } = theme

    return (
        <section className="lp-section py-24 px-6" style={section.style_overrides || {}}>
            <div className="max-w-4xl mx-auto text-center">
                {/* Heading */}
                <h2
                    className="lp-section-title lp-animate"
                    style={{
                        fontSize: '2.25rem',
                        fontWeight: 700,
                        marginBottom: '1.5rem',
                        background: `linear-gradient(135deg, ${primary}, ${secondary})`,
                        backgroundClip: 'text',
                        WebkitBackgroundClip: 'text',
                        WebkitTextFillColor: 'transparent',
                    }}
                >
                    {section.content?.heading || section.section_key}
                </h2>

                {/* Description */}
                {section.content?.description && (
                    <p className="text-gray-500 leading-relaxed text-lg lp-animate lp-animate-delay-1">
                        {section.content.description}
                    </p>
                )}
            </div>
        </section>
    )
}
