'use client'

import { useState, useRef, useCallback } from 'react'
import type { BaseSectionProps, FaqItem as FaqItemType } from './types'
import { getAnimationDelay } from './utils'

/**
 * FAQ Item Component
 * Accordion item with smooth expand/collapse animation and keyboard navigation
 */
function FaqItem({
    item,
    index,
    colorSecondary,
    onNavigate,
    totalItems,
}: {
    item: FaqItemType
    index: number
    colorSecondary: string
    onNavigate: (index: number) => void
    totalItems: number
}) {
    const [open, setOpen] = useState(false)
    const buttonRef = useRef<HTMLButtonElement>(null)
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

    // Expose focus method
    const focus = useCallback(() => {
        buttonRef.current?.focus()
    }, [])

    return (
        <div
            className={`lp-animate ${getAnimationDelay(index)}`}
            style={{
                borderRadius: 12,
                border: '1px solid rgba(0,0,0,0.06)',
                overflow: 'hidden',
                transition: 'all 0.3s ease',
                borderRight: `4px solid ${open ? colorSecondary : 'transparent'}`,
            }}
        >
            <h3 id={headingId}>
                <button
                    id={`faq-button-${index}`}
                    onClick={() => setOpen(!open)}
                    onKeyDown={handleKeyDown}
                    className="w-full text-right px-6 py-5 flex justify-between items-center gap-4 hover:bg-gray-50/50 transition-colors"
                    style={{ cursor: 'pointer', background: 'transparent', border: 'none' }}
                    aria-expanded={open}
                    aria-controls={panelId}
                >
                    <span className="font-semibold text-lg" style={{ color: colorSecondary }}>
                        {item.question}
                    </span>
                    <span
                        className="text-sm flex-shrink-0 transition-transform duration-300"
                        style={{
                            transform: open ? 'rotate(180deg)' : 'rotate(0)',
                            color: colorSecondary,
                        }}
                        aria-hidden="true"
                    >
                        ▼
                    </span>
                </button>
            </h3>
            <div
                id={panelId}
                role="region"
                aria-labelledby={headingId}
                className={`lp-accordion-content ${open ? 'open' : ''}`}
                hidden={!open}
            >
                <div className="lp-accordion-inner">
                    <p className="px-6 pb-5 text-gray-600 leading-relaxed">
                        {item.answer}
                    </p>
                </div>
            </div>
        </div>
    )
}

/**
 * FAQ Section Component
 * Modern accordion with smooth animations and keyboard navigation
 */
export function FaqSection({ section, theme }: BaseSectionProps) {
    const { primary, secondary, background } = theme
    const items = section.content?.items as FaqItemType[] | undefined
    const itemRefs = useRef<(HTMLButtonElement | null)[]>([])

    const handleNavigate = useCallback((targetIndex: number) => {
        const button = document.getElementById(`faq-button-${targetIndex}`)
        button?.focus()
    }, [])

    return (
        <section
            className="lp-section py-24 px-6"
            style={{
                background: `linear-gradient(180deg, ${background} 0%, ${primary}05 100%)`,
                ...section.style_overrides,
            }}
        >
            <div className="max-w-3xl mx-auto">
                {/* Heading */}
                <h2
                    className="lp-section-title lp-animate text-center"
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
                    {section.content?.heading || 'الأسئلة الشائعة'}
                </h2>

                {/* FAQ Items */}
                {items && (
                    <div className="space-y-3" role="list">
                        {items.map((item, index) => (
                            <FaqItem
                                key={index}
                                item={item}
                                index={index}
                                colorSecondary={secondary}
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
