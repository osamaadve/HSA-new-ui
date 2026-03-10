'use client'

import { MotionDiv } from '@/components/lazy'
import { cn } from '@/lib/utils'

export const SectionContainer = ({
    children,
    className,
    id,
}: {
    children: React.ReactNode
    className?: string
    id?: string
}) => {
    return (
        <section
            id={id}
            className={cn(
                'relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-20 overflow-hidden',
                className
            )}
        >
            {children}
        </section>
    )
}

export const FadeIn = ({
    children,
    className,
    delay = 0,
    direction = 'up',
    duration = 0.5,
}: {
    children: React.ReactNode
    className?: string
    delay?: number
    direction?: 'up' | 'down' | 'left' | 'right'
    duration?: number
}) => {
    const variants = {
        hidden: {
            opacity: 0,
            y: direction === 'up' ? 20 : direction === 'down' ? -20 : 0,
            x: direction === 'left' ? 20 : direction === 'right' ? -20 : 0,
        },
        visible: {
            opacity: 1,
            y: 0,
            x: 0,
            transition: {
                duration,
                delay,
                ease: 'easeOut',
            },
        },
    }

    return (
        <MotionDiv
            initial="hidden"
            whileInView="visible"
            viewport={{ once: true, margin: '-50px' }}
            variants={variants}
            className={className}
        >
            {children}
        </MotionDiv>
    )
}

export const GradientText = ({
    children,
    className,
}: {
    children: React.ReactNode
    className?: string
}) => {
    return (
        <span
            className={cn(
                'bg-clip-text text-transparent animate-gradient-x',
                className
            )}
            style={{
                backgroundImage: `linear-gradient(to right, var(--brand-gradient-from, #667eea), var(--brand-gradient-to, #764ba2))`,
            }}
        >
            {children}
        </span>
    )
}
