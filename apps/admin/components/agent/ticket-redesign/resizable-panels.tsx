'use client'

/**
 * ResizablePanels — drag-to-resize two-column layout
 *
 * RTL-aware: In an RTL page (Arabic), the `main` panel (conversation)
 * appears on the physical RIGHT (start side) and the `secondary` panel
 * (sidebar) appears on the physical LEFT (end side) — matching the
 * original grid layout.  No direction override is applied; flex inherits
 * the page direction and positions panels naturally.
 *
 * Features:
 * • Mouse drag handle between columns
 * • Touch drag support
 * • Keyboard control (← → relative to reading direction, Shift for 5×)
 * • localStorage persistence of user preference
 * • Double-click handle to reset to default split
 * • Smooth visual feedback on hover / active / focus
 * • Min/max clamping  (MIN_SPLIT% – MAX_SPLIT% for the main panel)
 * • Hides handle on mobile (< lg); stacks via parent
 */

import { useState, useEffect, useRef, useCallback } from 'react'
import { cn } from '@/lib/utils'

// ──────────────────────────────────────────────────────────
// Constants
// ──────────────────────────────────────────────────────────

const STORAGE_KEY = 'ticket-panel-split-pct'
const DEFAULT_SPLIT = 65  // % given to the MAIN panel
const MIN_SPLIT = 30
const MAX_SPLIT = 83
const STEP_SM = 1         // keyboard arrow step
const STEP_LG = 5         // keyboard shift+arrow step

// ──────────────────────────────────────────────────────────
// Persistence helpers
// ──────────────────────────────────────────────────────────

function persist(pct: number) {
    try {
        localStorage.setItem(STORAGE_KEY, String(Math.round(pct * 100) / 100))
    } catch { /* noop */ }
}

function restore(): number {
    try {
        const raw = localStorage.getItem(STORAGE_KEY)
        if (raw !== null) {
            const n = parseFloat(raw)
            if (!isNaN(n) && n >= MIN_SPLIT && n <= MAX_SPLIT) return n
        }
    } catch { /* noop */ }
    return DEFAULT_SPLIT
}

// ──────────────────────────────────────────────────────────
// RTL detection (browser-side only)
// ──────────────────────────────────────────────────────────

function isContainerRTL(el: HTMLElement): boolean {
    return getComputedStyle(el).direction === 'rtl'
}

// ──────────────────────────────────────────────────────────
// Props
// ──────────────────────────────────────────────────────────

export interface ResizablePanelsProps {
    /**
     * Main content panel (conversation).
     * • In RTL: rendered on the physical RIGHT (start side)
     * • In LTR: rendered on the physical LEFT (start side)
     */
    left: React.ReactNode
    /**
     * Secondary content panel (sidebar).
     * • In RTL: rendered on the physical LEFT (end side)
     * • In LTR: rendered on the physical RIGHT (end side)
     */
    right: React.ReactNode
    /** Extra classes for the outer container */
    className?: string
    /** Whether to show the secondary (right) panel — controlled from outside for mobile toggle */
    rightVisible?: boolean
}

// ──────────────────────────────────────────────────────────
// Component
// ──────────────────────────────────────────────────────────

export function ResizablePanels({
    left,
    right,
    className,
    rightVisible = true,
}: ResizablePanelsProps) {
    // SSR-safe: default first, then hydrate from localStorage on mount
    const [splitPct, setSplitPct] = useState<number>(DEFAULT_SPLIT)
    useEffect(() => { setSplitPct(restore()) }, [])

    const containerRef = useRef<HTMLDivElement>(null)
    const dragging = useRef(false)
    const [isDragging, setIsDragging] = useState(false)

    // ── Core resize math (RTL-aware) ──────────────────────
    //
    // splitPct = width of the MAIN panel as % of container.
    //
    // LTR: main panel starts at rectLeft.
    //   handle position → (clientX − rectLeft) / width × 100
    //
    // RTL: main panel starts at rectRight (flex flows right-to-left).
    //   handle position → (rectRight − clientX) / width × 100
    //
    const computeFromClientX = useCallback((clientX: number) => {
        const el = containerRef.current
        if (!el) return
        const { left: rectLeft, right: rectRight, width } = el.getBoundingClientRect()
        const rtl = isContainerRTL(el)
        const raw = rtl
            ? ((rectRight - clientX) / width) * 100
            : ((clientX - rectLeft) / width) * 100
        const clamped = Math.min(MAX_SPLIT, Math.max(MIN_SPLIT, raw))
        setSplitPct(clamped)
        persist(clamped)
    }, [])

    // ── Mouse events ──────────────────────────────────────
    const handleMouseDown = useCallback((e: React.MouseEvent) => {
        e.preventDefault()
        dragging.current = true
        setIsDragging(true)
        document.body.style.cursor = 'col-resize'
        document.body.style.userSelect = 'none'
    }, [])

    useEffect(() => {
        const onMove = (e: MouseEvent) => {
            if (!dragging.current) return
            computeFromClientX(e.clientX)
        }
        const onUp = () => {
            if (!dragging.current) return
            dragging.current = false
            setIsDragging(false)
            document.body.style.cursor = ''
            document.body.style.userSelect = ''
        }
        window.addEventListener('mousemove', onMove)
        window.addEventListener('mouseup', onUp)
        return () => {
            window.removeEventListener('mousemove', onMove)
            window.removeEventListener('mouseup', onUp)
        }
    }, [computeFromClientX])

    // ── Touch events ──────────────────────────────────────
    const handleTouchStart = useCallback((_e: React.TouchEvent) => {
        dragging.current = true
        setIsDragging(true)
    }, [])

    useEffect(() => {
        const onMove = (e: TouchEvent) => {
            if (!dragging.current) return
            e.preventDefault()
            computeFromClientX(e.touches[0].clientX)
        }
        const onEnd = () => {
            dragging.current = false
            setIsDragging(false)
        }
        window.addEventListener('touchmove', onMove, { passive: false })
        window.addEventListener('touchend', onEnd)
        return () => {
            window.removeEventListener('touchmove', onMove)
            window.removeEventListener('touchend', onEnd)
        }
    }, [computeFromClientX])

    // ── Keyboard events (RTL-aware) ───────────────────────
    //
    // Intuitively: "expand main panel" arrow is the one pointing TOWARD
    // the main panel's edge.
    //   LTR — main is on the LEFT  → ArrowRight expands, ArrowLeft shrinks
    //   RTL — main is on the RIGHT → ArrowLeft  expands, ArrowRight shrinks
    //
    const handleKeyDown = useCallback((e: React.KeyboardEvent) => {
        const rtl = containerRef.current ? isContainerRTL(containerRef.current) : false
        const step = e.shiftKey ? STEP_LG : STEP_SM

        // "increase main panel size"
        const expandKey = rtl ? 'ArrowLeft' : 'ArrowRight'
        // "decrease main panel size"
        const shrinkKey = rtl ? 'ArrowRight' : 'ArrowLeft'

        if (e.key === expandKey) {
            e.preventDefault()
            setSplitPct(v => {
                const n = Math.min(MAX_SPLIT, v + step)
                persist(n)
                return n
            })
        }
        if (e.key === shrinkKey) {
            e.preventDefault()
            setSplitPct(v => {
                const n = Math.max(MIN_SPLIT, v - step)
                persist(n)
                return n
            })
        }
        if (e.key === 'Enter' || e.key === 'Home') {
            e.preventDefault()
            setSplitPct(DEFAULT_SPLIT)
            persist(DEFAULT_SPLIT)
        }
    }, [])

    // ── Double-click to reset ─────────────────────────────
    const handleDoubleClick = useCallback(() => {
        setSplitPct(DEFAULT_SPLIT)
        persist(DEFAULT_SPLIT)
    }, [])

    return (
        <div
            ref={containerRef}
            // NO direction override — we let the page direction (RTL/LTR)
            // control which physical side each panel appears on.
            className={cn(
                'flex flex-row min-h-0',
                isDragging && 'select-none',
                className
            )}
        >
            {/* ── Main panel (conversation) ─────────────────
                • RTL flex: this is the FIRST flex item → physical RIGHT ✓
                • LTR flex: this is the FIRST flex item → physical LEFT  ✓   */}
            <div
                style={{ width: `${splitPct}%`, flexShrink: 0 }}
                className="min-w-0 flex flex-col transition-none overflow-hidden"
            >
                {left}
            </div>

            {/* ── Drag Handle ───────────────────────────────
                The handle sits between the two panels in DOM order,
                so it appears between them visually in both LTR and RTL.  */}
            <div
                role="separator"
                aria-label="تغيير حجم الأعمدة — اسحب أو استخدم مفاتيح الأسهم"
                aria-orientation="vertical"
                aria-valuenow={Math.round(splitPct)}
                aria-valuemin={MIN_SPLIT}
                aria-valuemax={MAX_SPLIT}
                tabIndex={0}
                onMouseDown={handleMouseDown}
                onTouchStart={handleTouchStart}
                onKeyDown={handleKeyDown}
                onDoubleClick={handleDoubleClick}
                className={cn(
                    'relative flex-shrink-0 flex items-center justify-center',
                    'w-3 cursor-col-resize group',
                    'focus-visible:outline-none',
                    // Only visible on desktop; mobile stacks via parent
                    'hidden lg:flex'
                )}
                title="اسحب لتغيير الحجم • دوبل كليك للإعادة • مفاتيح الأسهم للتحكم بلوحة المفاتيح"
            >
                {/* Vertical track line */}
                <div
                    className={cn(
                        'absolute inset-y-0 left-1/2 -translate-x-1/2',
                        'w-px transition-all duration-150',
                        isDragging
                            ? 'bg-primary/70 w-0.5'
                            : 'bg-border/50 group-hover:bg-primary/40'
                    )}
                />

                {/* Six-dot grip badge */}
                <div
                    className={cn(
                        'relative z-10 flex flex-col items-center gap-[3px]',
                        'px-0.5 py-1.5 rounded-full',
                        'transition-all duration-200',
                        'bg-background border border-border/60 shadow-sm',
                        isDragging
                            ? 'opacity-100 scale-110 border-primary/50 bg-primary/5'
                            : 'opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100',
                    )}
                    aria-hidden
                >
                    {[0, 1, 2, 3, 4, 5].map(i => (
                        <span
                            key={i}
                            className={cn(
                                'block w-[3px] h-[3px] rounded-full transition-colors',
                                isDragging
                                    ? 'bg-primary'
                                    : 'bg-muted-foreground/50 group-hover:bg-primary/60'
                            )}
                        />
                    ))}
                </div>

                {/* Keyboard focus ring */}
                <div
                    className={cn(
                        'absolute inset-y-2 left-1/2 -translate-x-1/2 w-1 rounded-sm',
                        'opacity-0 group-focus-visible:opacity-100',
                        'ring-2 ring-primary ring-offset-1'
                    )}
                />
            </div>

            {/* ── Secondary panel (sidebar) ─────────────────
                • RTL flex: this is the SECOND flex item → physical LEFT  ✓
                • LTR flex: this is the SECOND flex item → physical RIGHT ✓
                Takes all remaining space after the main panel.            */}
            <div
                className={cn(
                    'min-w-0 flex flex-col transition-none overflow-hidden',
                    // On mobile: controlled by parent (rightVisible toggle)
                    rightVisible ? 'flex-1' : 'flex-1 hidden lg:flex'
                )}
            >
                {right}
            </div>
        </div>
    )
}
