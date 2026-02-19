'use client'

import type { BaseSectionProps, TestimonialItem } from './types'
import { getAnimationDelay } from './utils'

/**
 * Testimonials Section Component
 * Cards with quote marks, avatars, and star ratings
 */
export function TestimonialsSection({ section, theme }: BaseSectionProps) {
    const { primary, secondary, accent } = theme
    const items = section.content?.items as TestimonialItem[] | undefined

    return (
        <section className="lp-section py-24 px-6" style={section.style_overrides || {}}>
            <div className="max-w-6xl mx-auto text-center">
                {/* Heading */}
                <h2
                    className="lp-section-title lp-animate"
                    style={{
                        fontSize: '2.25rem',
                        fontWeight: 700,
                        marginBottom: '3rem',
                        background: `linear-gradient(135deg, ${primary}, ${secondary})`,
                        backgroundClip: 'text',
                        WebkitBackgroundClip: 'text',
                        WebkitTextFillColor: 'transparent',
                    }}
                >
                    {section.content?.heading || 'آراء العملاء'}
                </h2>

                {/* Testimonial Cards */}
                {items && (
                    <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-8">
                        {items.map((item, index) => (
                            <article
                                key={index}
                                className={`lp-card p-8 text-right relative lp-animate ${getAnimationDelay(index)}`}
                                aria-label={`شهادة من ${item.name}`}
                            >
                                {/* Quote mark */}
                                <div
                                    className="absolute top-4 left-4 text-5xl font-serif leading-none lp-gradient-text"
                                    style={{
                                        backgroundImage: `linear-gradient(135deg, ${primary}40, ${secondary}40)`,
                                    }}
                                    aria-hidden="true"
                                >
                                    "
                                </div>

                                {/* Content */}
                                <p className="text-gray-600 mb-6 leading-relaxed relative z-10 pt-4">
                                    {item.content}
                                </p>

                                {/* Author */}
                                <div className="flex items-center gap-3">
                                    {item.avatar_url ? (
                                        <img
                                            src={item.avatar_url}
                                            alt={item.name}
                                            className="w-12 h-12 rounded-full object-cover"
                                            style={{
                                                border: `3px solid ${primary}`,
                                                boxShadow: `0 0 0 3px ${primary}20`,
                                            }}
                                        />
                                    ) : (
                                        <div
                                            className="w-12 h-12 rounded-full flex items-center justify-center text-white font-bold text-lg"
                                            style={{
                                                background: `linear-gradient(135deg, ${primary}, ${secondary})`,
                                                boxShadow: `0 0 0 3px ${primary}20`,
                                            }}
                                        >
                                            {item.name?.charAt(0) || '؟'}
                                        </div>
                                    )}
                                    <div>
                                        <div className="font-bold text-gray-800">{item.name}</div>
                                        {item.role && (
                                            <div className="text-sm text-gray-400">{item.role}</div>
                                        )}
                                    </div>
                                </div>

                                {/* Star Rating */}
                                {item.rating && (
                                    <div 
                                        className="mt-4 flex gap-0.5"
                                        role="img"
                                        aria-label={`التقييم: ${item.rating} من 5 نجوم`}
                                    >
                                        {Array.from({ length: 5 }).map((_, i) => (
                                            <span
                                                key={i}
                                                aria-hidden="true"
                                                style={{
                                                    color: i < item.rating! ? accent : '#e5e7eb',
                                                    fontSize: '1.1rem',
                                                }}
                                            >
                                                ★
                                            </span>
                                        ))}
                                    </div>
                                )}
                            </article>
                        ))}
                    </div>
                )}
            </div>
        </section>
    )
}
