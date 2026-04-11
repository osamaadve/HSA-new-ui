'use client'

import { useState, useEffect, useRef } from 'react'
import type { BaseSectionProps, StatisticItem } from './types'
import { getAnimationDelay } from './utils'
import { useLanguage } from './i18n'
import { getSectionStyles, getSectionContainerStyles, getSectionOverlayStyles, getSectionVisibilityClass, getSectionHeadingClass, getSectionAnimationClass, getSectionAnimationDelay } from './styles'
import { LandingIcon } from './landing-icons'

/**
 * Parse numeric value from string (handles "1000+", "50%", "$999", etc.)
 */
function parseNumericValue(value: string): { num: number; prefix: string; suffix: string } {
    const match = value.match(/^([^\d]*)(\d+(?:[.,]\d+)?)(.*)$/)
    if (!match) return { num: 0, prefix: '', suffix: value }
    
    const prefix = match[1] || ''
    const numStr = match[2].replace(',', '')
    const suffix = match[3] || ''
    
    return { num: parseFloat(numStr), prefix, suffix }
}

/**
 * Format number with optional decimal places
 */
function formatNumber(num: number, hasDecimal: boolean, locale: string): string {
    if (hasDecimal) {
        return num.toFixed(1)
    }
    return Math.round(num).toLocaleString(locale === 'ar' ? 'ar-SA' : 'en-US')
}

/**
 * Animated Counter Component
 */
function AnimatedCounter({ 
    value, 
    isVisible, 
    duration = 2000,
    locale = 'ar',
}: { 
    value: string
    isVisible: boolean
    duration?: number
    locale?: string
}) {
    const [displayValue, setDisplayValue] = useState('0')
    const { num, prefix, suffix } = parseNumericValue(value)
    const hasDecimal = value.includes('.')
    
    useEffect(() => {
        if (!isVisible || num === 0) {
            setDisplayValue(value)
            return
        }
        
        let rafId: number
        const startTime = Date.now()
        const startValue = 0
        
        const animate = () => {
            const elapsed = Date.now() - startTime
            const progress = Math.min(elapsed / duration, 1)
            
            // Ease-out cubic for smooth deceleration
            const easeOut = 1 - Math.pow(1 - progress, 3)
            const currentValue = startValue + (num - startValue) * easeOut
            
            setDisplayValue(`${prefix}${formatNumber(currentValue, hasDecimal, locale)}${suffix}`)
            
            if (progress < 1) {
                rafId = requestAnimationFrame(animate)
            } else {
                setDisplayValue(value) // Ensure exact final value
            }
        }
        
        rafId = requestAnimationFrame(animate)

        // Cancel animation on cleanup to prevent competing frames (§12.13)
        return () => cancelAnimationFrame(rafId)
    }, [isVisible, value, num, prefix, suffix, hasDecimal, duration, locale])
    
    return <>{displayValue}</>
}

/**
 * Statistics Section Component
 * Full gradient background with glass-dark stat cards and animated counters
 */
export function StatisticsSection({ section, theme }: BaseSectionProps) {
    const {} = theme
    const { language } = useLanguage()
    const items = section.content?.items as StatisticItem[] | undefined
    const sectionRef = useRef<HTMLElement>(null)
    const [isVisible, setIsVisible] = useState(false)

    const sectionStyles = getSectionStyles(section.style_overrides)
    const containerStyles = getSectionContainerStyles(section.style_overrides)
    const visibilityClass = getSectionVisibilityClass(section.style_overrides)
    const overlayStyles = getSectionOverlayStyles(section.style_overrides)
    const headingClass = getSectionHeadingClass(section.style_overrides)

    // Intersection Observer to trigger animation when section is visible
    useEffect(() => {
        const observer = new IntersectionObserver(
            ([entry]) => {
                if (entry.isIntersecting) {
                    setIsVisible(true)
                    observer.disconnect() // Only animate once
                }
            },
            { threshold: 0.2 } // Trigger when 20% visible
        )

        if (sectionRef.current) {
            observer.observe(sectionRef.current)
        }

        return () => observer.disconnect()
    }, [])

    return (
        <section
            ref={sectionRef}
            className={`lp-section lp-grain px-6 relative lp-reveal ${isVisible ? 'lp-revealed' : ''} ${visibilityClass} ${getSectionAnimationClass(section.style_overrides)}`}
            style={{
                background: 'linear-gradient(135deg, var(--lp-primary-hex) 0%, var(--lp-secondary-hex) 100%)',
                ...sectionStyles,
                ...getSectionAnimationDelay(section.style_overrides),
            }}
        >
            {overlayStyles && <div style={overlayStyles as React.CSSProperties} />}

            {/* Decorative elements */}
            <div className="lp-decoration-ring lp-float-slow" style={{ width: 120, height: 120, top: '8%', left: '5%', borderColor: 'hsla(0,0%,100%,0.08)' }} />
            <div className="lp-decoration-dot lp-float-medium" style={{ bottom: '12%', right: '8%', width: 10, height: 10, background: 'hsla(0,0%,100%,0.1)' }} />

            <div className="lp-container text-center relative z-10" style={containerStyles}>
                {/* Heading */}
                {section.content?.heading && (
                    <h2
                        className={`lp-section-title ${headingClass} lp-title-accent lp-animate`}
                        style={{
                            marginBottom: '3rem',
                            color: 'var(--lp-primary-foreground, #ffffff)',
                        }}
                    >
                        {section.content.heading}
                    </h2>
                )}

                {/* Stat Cards — Phase 2 with progress rings */}
                {items && (
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-8 lp-stagger-premium">
                        {items.map((item, index) => {
                            const { num } = parseNumericValue(String(item.value))
                            const maxVal = num > 100 ? num : 100
                            const pct = Math.min((num / maxVal) * 100, 100)
                            const circumference = 2 * Math.PI * 42
                            const offset = circumference - (pct / 100) * circumference

                            return (
                                <div
                                    key={index}
                                    className={`lp-stat-card lp-glass-dark lp-animate ${getAnimationDelay(index)}`}
                                >
                                    {/* Circular progress ring */}
                                    <div className="lp-stat-ring">
                                        <svg viewBox="0 0 96 96">
                                            <circle className="lp-ring-bg" cx="48" cy="48" r="42" />
                                            <circle
                                                className="lp-ring-fill"
                                                cx="48" cy="48" r="42"
                                                strokeDasharray={circumference}
                                                strokeDashoffset={isVisible ? offset : circumference}
                                            />
                                        </svg>
                                        <div className="lp-stat-value">
                                            {item.icon ? (
                                                <LandingIcon name={item.icon} size={32} style={{ color: 'var(--lp-primary-foreground, #ffffff)' }} />
                                            ) : (
                                                <AnimatedCounter
                                                    value={String(item.value)}
                                                    isVisible={isVisible}
                                                    duration={2000 + index * 200}
                                                    locale={language}
                                                />
                                            )}
                                        </div>
                                    </div>

                                    {/* Counter below ring (shown when icon is inside ring) */}
                                    {item.icon && (
                                        <div className="text-3xl font-heading font-extrabold mb-1" style={{ color: 'var(--lp-primary-foreground, #ffffff)' }}>
                                            <AnimatedCounter
                                                value={String(item.value)}
                                                isVisible={isVisible}
                                                duration={2000 + index * 200}
                                                locale={language}
                                            />
                                        </div>
                                    )}

                                    <div
                                        style={{ color: 'hsla(0, 0%, 100%, 0.8)' }}
                                        className="text-sm font-medium mt-1"
                                    >
                                        {item.label}
                                    </div>
                                </div>
                            )
                        })}
                    </div>
                )}
            </div>
        </section>
    )
}
