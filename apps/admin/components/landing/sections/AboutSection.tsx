'use client'

import type { BaseSectionProps } from './types'

/**
 * About Section Component
 * Centered text with gradient accent bar
 */
export function AboutSection({ section, theme }: BaseSectionProps) {
    const { primary, secondary, accent } = theme

    return (
        <section className="lp-section py-24 px-6" style={section.style_overrides || {}}>
            <div className="max-w-4xl mx-auto text-center">
                <div className="lp-animate">
                    {/* Gradient accent bar */}
                    <div
                        className="mx-auto mb-6 w-20 h-1 rounded-full"
                        style={{ background: `linear-gradient(90deg, ${primary}, ${accent})` }}
                    />

                    {/* Heading */}
                    <h2
                        className="lp-section-title"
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
                        {section.content?.heading || 'من نحن'}
                    </h2>
                </div>

                {/* Description */}
                {section.content?.description && (
                    <p
                        className="text-gray-500 leading-loose text-lg lp-animate lp-animate-delay-1"
                        style={{ lineHeight: 2 }}
                    >
                        {section.content.description}
                    </p>
                )}
            </div>
        </section>
    )
}
