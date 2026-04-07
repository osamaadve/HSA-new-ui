'use client'

import { Star, Quote } from 'lucide-react'
import type { BaseSectionProps, TestimonialItem } from './types'
import { getAnimationDelay, useScrollReveal } from './utils'
import { sanitizeImageUrl } from './security'
import { useLanguage, interpolate } from './i18n'
import { getSectionStyles, getSectionContainerStyles, getSectionOverlayStyles, getSectionVisibilityClass, getSectionHeadingClass, getSectionAnimationClass, getSectionAnimationDelay } from './styles'

/**
 * Testimonials Section Component
 * Cards with quote marks, avatars, and star ratings
 */
export function TestimonialsSection({ section, theme }: BaseSectionProps) {
    const {} = theme
    const items = section.content?.items as TestimonialItem[] | undefined
    const { ref, isRevealed } = useScrollReveal()
    const { t } = useLanguage()

    const sectionStyles = getSectionStyles(section.style_overrides)
    const containerStyles = getSectionContainerStyles(section.style_overrides)
    const overlayStyles = getSectionOverlayStyles(section.style_overrides)
    const visibilityClass = getSectionVisibilityClass(section.style_overrides)

    return (
        <section ref={ref as React.RefObject<HTMLElement>} className={`lp-section lp-mesh-bg lp-grain px-6 relative lp-reveal ${isRevealed ? 'lp-revealed' : ''} ${visibilityClass} ${getSectionAnimationClass(section.style_overrides)}`} style={{ ...sectionStyles, ...getSectionAnimationDelay(section.style_overrides) }}>
            {overlayStyles && <div style={overlayStyles as React.CSSProperties} />}

            {/* Decorative elements */}
            <div className="lp-decoration-ring lp-float-slow" style={{ width: 80, height: 80, top: '8%', left: '4%' }} />
            <div className="lp-decoration-dot lp-float-medium" style={{ bottom: '12%', right: '7%', width: 10, height: 10 }} />

            <div className="lp-container text-center relative z-10" style={containerStyles}>
                {/* Heading */}
                <h2
                    className={`lp-section-title ${getSectionHeadingClass(section.style_overrides)} lp-title-accent lp-animate`}
                    style={{ marginBottom: '3rem' }}
                >
                    {section.content?.heading || t.testimonialsTitle}
                </h2>

                {/* Testimonial Cards — Phase 2 redesign */}
                {items && (
                    <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-10 lp-stagger-premium" style={{ marginTop: '0.5rem' }}>
                        {items.map((item, index) => (
                            <article
                                key={index}
                                className={`lp-testimonial-card lp-card-spotlight lp-animate ${getAnimationDelay(index)}`}
                                aria-label={interpolate(t.testimonialFrom, { name: item.name || '' })}
                            >
                                {/* Floating quote badge */}
                                <div className="lp-testimonial-quote" aria-hidden="true">
                                    <Quote size={24} />
                                </div>

                                {/* Star Rating — top */}
                                {item.rating && (
                                    <div 
                                        className="flex gap-0.5 mb-4"
                                        role="img"
                                        aria-label={interpolate(t.ratingLabel, { rating: item.rating || 0 })}
                                    >
                                        {Array.from({ length: 5 }).map((_, i) => (
                                            <Star
                                                key={i}
                                                size={16}
                                                className={i < item.rating! ? 'lp-star-filled' : 'lp-star-empty'}
                                                aria-hidden="true"
                                            />
                                        ))}
                                    </div>
                                )}

                                {/* Quote content */}
                                <p className="text-muted-foreground mb-6 leading-relaxed" style={{ fontSize: '0.95rem' }}>
                                    {item.content}
                                </p>

                                {/* Author with gradient ring avatar */}
                                <div className="flex items-center gap-3 pt-4" style={{ borderTop: '1px solid var(--lp-border-hex, #E5E5E5)' }}>
                                    <div className="lp-avatar-ring">
                                        {item.avatar_url ? (
                                            <img
                                                src={sanitizeImageUrl(item.avatar_url)}
                                                alt={item.name}
                                            />
                                        ) : (
                                            <div
                                                className="flex items-center justify-center font-bold text-lg"
                                                style={{ color: 'var(--lp-primary-foreground, #ffffff)', background: 'linear-gradient(135deg, var(--lp-primary-hex), var(--lp-secondary-hex))' }}
                                            >
                                                {item.name?.charAt(0) || t.avatarFallback}
                                            </div>
                                        )}
                                    </div>
                                    <div>
                                        <div className="font-bold text-foreground text-sm">{item.name}</div>
                                        {item.role && (
                                            <div className="text-xs text-muted-foreground">{item.role}</div>
                                        )}
                                    </div>
                                </div>
                            </article>
                        ))}
                    </div>
                )}
            </div>
        </section>
    )
}
