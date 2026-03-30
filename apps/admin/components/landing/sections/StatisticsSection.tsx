'use client'

import { useState, useEffect, useRef } from 'react'
import type { BaseSectionProps, StatisticItem } from './types'
import { getAnimationDelay } from './utils'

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
function formatNumber(num: number, hasDecimal: boolean): string {
    if (hasDecimal) {
        return num.toFixed(1)
    }
    return Math.round(num).toLocaleString('ar-SA')
}

/**
 * Animated Counter Component
 */
function AnimatedCounter({ 
    value, 
    isVisible, 
    duration = 2000 
}: { 
    value: string
    isVisible: boolean
    duration?: number 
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
            
            setDisplayValue(`${prefix}${formatNumber(currentValue, hasDecimal)}${suffix}`)
            
            if (progress < 1) {
                rafId = requestAnimationFrame(animate)
            } else {
                setDisplayValue(value) // Ensure exact final value
            }
        }
        
        rafId = requestAnimationFrame(animate)

        // Cancel animation on cleanup to prevent competing frames (§12.13)
        return () => cancelAnimationFrame(rafId)
    }, [isVisible, value, num, prefix, suffix, hasDecimal, duration])
    
    return <>{displayValue}</>
}

/**
 * Statistics Section Component
 * Full gradient background with glass-dark stat cards and animated counters
 */
export function StatisticsSection({ section, theme }: BaseSectionProps) {
    const { primary, secondary, accent } = theme
    const items = section.content?.items as StatisticItem[] | undefined
    const sectionRef = useRef<HTMLElement>(null)
    const [isVisible, setIsVisible] = useState(false)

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
            className="lp-section py-24 px-6"
            style={{
                background: `linear-gradient(135deg, ${primary} 0%, ${secondary} 100%)`,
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
                            marginBottom: '3rem',
                            color: '#ffffff',
                        }}
                    >
                        {section.content.heading}
                    </h2>
                )}

                {/* Stat Cards */}
                {items && (
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-6">
                        {items.map((item, index) => (
                            <div
                                key={index}
                                className={`lp-glass-dark rounded-2xl p-8 text-center lp-animate ${getAnimationDelay(index)}`}
                            >
                                {item.icon && (
                                    <div
                                        className="text-3xl mb-3"
                                        style={{ color: accent }}
                                    >
                                        {item.icon}
                                    </div>
                                )}
                                <div className="text-4xl font-heading font-extrabold mb-2 text-primary-foreground">
                                    <AnimatedCounter 
                                        value={String(item.value)} 
                                        isVisible={isVisible}
                                        duration={2000 + index * 200} // Stagger animation
                                    />
                                </div>
                                <div
                                    style={{ color: 'rgba(255,255,255,0.75)' }}
                                    className="text-sm font-medium"
                                >
                                    {item.label}
                                </div>
                            </div>
                        ))}
                    </div>
                )}
            </div>
        </section>
    )
}
