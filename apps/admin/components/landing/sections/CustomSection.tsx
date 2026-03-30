'use client'

import type { BaseSectionProps } from './types'

/**
 * Custom Section Component
 * Generic section with heading and description
 */
export function CustomSection({ section }: BaseSectionProps) {
    return (
        <section className="lp-section py-24 px-6" style={section.style_overrides || {}}>
            <div className="max-w-4xl mx-auto text-center">
                {/* Heading */}
                <h2
                    className="lp-section-title lp-heading-gradient lp-animate"
                    style={{
                        fontSize: '2.25rem',
                        fontWeight: 700,
                        marginBottom: '1.5rem',
                    }}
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
