'use client'

import React from 'react'

export type DividerShape = 'none' | 'wave' | 'curve' | 'triangle' | 'zigzag' | 'arrow' | 'tilt' | 'waves-layered'

interface SectionDividerProps {
    shape: DividerShape
    position: 'top' | 'bottom'
    color?: string
    className?: string
}

const DIVIDER_HEIGHT = 60

/**
 * SVG Section Divider — renders decorative shapes at the top/bottom of sections.
 * The SVG fills the full width and uses `preserveAspectRatio="none"` for responsive stretching.
 * `position="top"` flips the shape vertically so it connects to the section above.
 */
export function SectionDivider({ shape, position, color = 'currentColor', className = '' }: SectionDividerProps) {
    if (shape === 'none') return null

    const isTop = position === 'top'
    const flipStyle: React.CSSProperties = isTop ? { transform: 'rotateX(180deg)' } : {}

    const svgProps = {
        xmlns: 'http://www.w3.org/2000/svg',
        viewBox: `0 0 1440 ${DIVIDER_HEIGHT}`,
        preserveAspectRatio: 'none' as const,
        style: { display: 'block', width: '100%', height: 'auto', ...flipStyle },
        className,
    }

    switch (shape) {
        case 'wave':
            return (
                <svg {...svgProps}>
                    <path
                        d="M0,30 C360,60 720,0 1440,30 L1440,60 L0,60 Z"
                        fill={color}
                    />
                </svg>
            )

        case 'curve':
            return (
                <svg {...svgProps}>
                    <path
                        d="M0,60 Q720,0 1440,60 L1440,60 L0,60 Z"
                        fill={color}
                    />
                </svg>
            )

        case 'triangle':
            return (
                <svg {...svgProps}>
                    <polygon
                        points="0,60 720,0 1440,60"
                        fill={color}
                    />
                </svg>
            )

        case 'zigzag':
            return (
                <svg {...svgProps}>
                    <polygon
                        points="0,60 120,15 240,60 360,15 480,60 600,15 720,60 840,15 960,60 1080,15 1200,60 1320,15 1440,60"
                        fill={color}
                    />
                </svg>
            )

        case 'arrow':
            return (
                <svg {...svgProps}>
                    <polygon
                        points="0,60 720,0 1440,60 1440,60 0,60"
                        fill={color}
                    />
                </svg>
            )

        case 'tilt':
            return (
                <svg {...svgProps}>
                    <polygon
                        points="0,60 1440,0 1440,60"
                        fill={color}
                    />
                </svg>
            )

        case 'waves-layered':
            return (
                <svg {...svgProps} viewBox="0 0 1440 80">
                    <path
                        d="M0,50 C240,80 480,20 720,50 C960,80 1200,20 1440,50 L1440,80 L0,80 Z"
                        fill={color}
                        opacity="0.3"
                    />
                    <path
                        d="M0,55 C360,80 720,30 1080,55 C1260,67 1350,45 1440,55 L1440,80 L0,80 Z"
                        fill={color}
                        opacity="0.6"
                    />
                    <path
                        d="M0,65 C480,80 960,45 1440,65 L1440,80 L0,80 Z"
                        fill={color}
                    />
                </svg>
            )

        default:
            return null
    }
}

/** Shape options for the UI picker */
export const DIVIDER_SHAPES: { value: DividerShape; label: string; preview: string }[] = [
    { value: 'none', label: 'بدون', preview: '─' },
    { value: 'wave', label: 'موجة', preview: '∿' },
    { value: 'curve', label: 'منحنى', preview: '⌢' },
    { value: 'triangle', label: 'مثلث', preview: '△' },
    { value: 'zigzag', label: 'متعرج', preview: '⩘' },
    { value: 'arrow', label: 'سهم', preview: '⋀' },
    { value: 'tilt', label: 'مائل', preview: '╱' },
    { value: 'waves-layered', label: 'موجات', preview: '≈' },
]
