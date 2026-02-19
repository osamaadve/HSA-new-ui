'use client'

import type { BaseSectionProps, FeatureItem } from './types'
import { getAnimationDelay } from './utils'
import { 
    getSectionStyles, 
    getSectionContainerStyles, 
    getSectionAnimationClass,
    getSectionOverlayStyles,
    getSectionVisibilityClass 
} from './styles'

/**
 * Features Section Component
 * Grid of feature cards with icons and hover effects
 */
export function FeaturesSection({ section, theme }: BaseSectionProps) {
    const { primary, secondary } = theme
    const items = section.content?.items as FeatureItem[] | undefined
    const styleOverrides = section.content?.style_overrides
    
    const sectionStyles = getSectionStyles(styleOverrides)
    const containerStyles = getSectionContainerStyles(styleOverrides)
    const animClass = getSectionAnimationClass(styleOverrides) || 'lp-animate'
    const visibilityClass = getSectionVisibilityClass(styleOverrides)
    const overlayStyles = getSectionOverlayStyles(styleOverrides)

    return (
        <section 
            className={`lp-section py-24 px-6 relative ${visibilityClass}`}
            style={sectionStyles}
        >
            {overlayStyles && <div style={overlayStyles as React.CSSProperties} />}
            <div className="max-w-6xl mx-auto text-center relative z-10" style={containerStyles}>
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
                    {section.content?.heading || 'مميزاتنا'}
                </h2>

                {/* Description */}
                {section.content?.description && (
                    <p
                        className="text-gray-500 mb-16 max-w-2xl mx-auto lp-animate lp-animate-delay-1"
                        style={{ fontSize: '1.1rem', lineHeight: 1.8 }}
                    >
                        {section.content.description}
                    </p>
                )}

                {/* Feature Cards */}
                {items && (
                    <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-8">
                        {items.map((item, index) => (
                            <div
                                key={index}
                                className={`lp-card p-8 text-center lp-animate ${getAnimationDelay(index)}`}
                            >
                                {item.icon && (
                                    <div
                                        className="mx-auto mb-5 w-16 h-16 rounded-2xl flex items-center justify-center text-3xl"
                                        style={{
                                            background: `linear-gradient(135deg, ${primary}15, ${secondary}15)`,
                                            color: primary,
                                        }}
                                    >
                                        {item.icon}
                                    </div>
                                )}
                                <h3
                                    className="text-lg font-bold mb-3"
                                    style={{ color: secondary }}
                                >
                                    {item.title}
                                </h3>
                                <p className="text-gray-500 leading-relaxed text-sm">
                                    {item.description}
                                </p>
                            </div>
                        ))}
                    </div>
                )}
            </div>
        </section>
    )
}
