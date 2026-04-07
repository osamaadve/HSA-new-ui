'use client'

import { useState, useCallback } from 'react'
import type { BaseSectionProps, FaqItem as FaqItemType } from './types'
import { getAnimationDelay, useScrollReveal } from './utils'
import { useLanguage } from './i18n'
import { getSectionStyles, getSectionContainerStyles, getSectionOverlayStyles, getSectionVisibilityClass, getSectionHeadingClass, getSectionAnimationClass, getSectionAnimationDelay } from './styles'

/**
 * FAQ Item Component — Phase 2
 * CSS-driven smooth height accordion with rotating icon and open/close state
 */
function FaqItem({
    item,
    index,
    onNavigate,
    totalItems,
}: {
    item: FaqItemType
    index: number
    onNavigate: (index: number) => void
    totalItems: number
}) {
    const [open, setOpen] = useState(false)
    const headingId = `faq-heading-${index}`
    const panelId = `faq-panel-${index}`

    const handleKeyDown = (e: React.KeyboardEvent) => {
        switch (e.key) {
            case 'ArrowDown':
                e.preventDefault()
                onNavigate((index + 1) % totalItems)
                break
            case 'ArrowUp':
                e.preventDefault()
                onNavigate((index - 1 + totalItems) % totalItems)
                break
            case 'Home':
                e.preventDefault()
                onNavigate(0)
                break
            case 'End':
                e.preventDefault()
                onNavigate(totalItems - 1)
                break
        }
    }

    return (
        <div className={`lp-faq-item ${open ? 'lp-faq-open' : ''} lp-animate ${getAnimationDelay(index)}`}>
            <h3 id={headingId}>
                <button
                    id={`faq-button-${index}`}
                    onClick={() => setOpen(!open)}
                    onKeyDown={handleKeyDown}
                    className="lp-faq-trigger"
                    aria-expanded={open}
                    aria-controls={panelId}
                >
                    <span>{item.question}</span>
                    <span className="lp-faq-icon" aria-hidden="true">+</span>
                </button>
            </h3>
            <div
                id={panelId}
                role="region"
                aria-labelledby={headingId}
                className="lp-faq-content"
            >
                <div className="lp-faq-content-inner">
                    {item.answer}
                </div>
            </div>
        </div>
    )
}

/**
 * FAQ Section Component — Phase 2
 * Modern accordion with smooth CSS height animation and keyboard navigation
 */
export function FaqSection({ section, theme }: BaseSectionProps) {
    const {} = theme
    const items = section.content?.items as FaqItemType[] | undefined
    const { t } = useLanguage()

    const { ref, isRevealed } = useScrollReveal()
    const sectionStyles = getSectionStyles(section.style_overrides)
    const containerStyles = getSectionContainerStyles(section.style_overrides)
    const visibilityClass = getSectionVisibilityClass(section.style_overrides)
    const overlayStyles = getSectionOverlayStyles(section.style_overrides)

    const handleNavigate = useCallback((targetIndex: number) => {
        const button = document.getElementById(`faq-button-${targetIndex}`)
        button?.focus()
    }, [])

    return (
        <section
            ref={ref as React.RefObject<HTMLElement>}
            className={`lp-section lp-section-bg-light lp-mesh-bg lp-grain px-6 relative lp-reveal ${isRevealed ? 'lp-revealed' : ''} ${visibilityClass} ${getSectionAnimationClass(section.style_overrides)}`}
            style={{ ...sectionStyles, ...getSectionAnimationDelay(section.style_overrides) }}
        >
            {overlayStyles && <div style={overlayStyles as React.CSSProperties} />}

            {/* Decorative elements */}
            <div className="lp-decoration-ring lp-float-slow" style={{ width: 100, height: 100, top: '8%', left: '4%' }} />
            <div className="lp-decoration-dot lp-float-medium" style={{ bottom: '10%', right: '6%', width: 8, height: 8 }} />

            <div className="lp-container relative z-10" style={{ ...containerStyles, maxWidth: containerStyles.maxWidth || '48rem' }}>
                {/* Heading */}
                <h2
                    className={`lp-section-title ${getSectionHeadingClass(section.style_overrides)} lp-title-accent lp-animate text-center`}
                    style={{ marginBottom: '3rem' }}
                >
                    {section.content?.heading || t.faqTitle}
                </h2>

                {/* FAQ Items — Phase 2 smooth accordion */}
                {items && (
                    <div role="list">
                        {items.map((item, index) => (
                            <FaqItem
                                key={index}
                                item={item}
                                index={index}
                                onNavigate={handleNavigate}
                                totalItems={items.length}
                            />
                        ))}
                    </div>
                )}
            </div>
        </section>
    )
}
