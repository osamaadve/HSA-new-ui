'use client'

/**
 * Lazy-loaded framer-motion components
 * 
 * This wrapper reduces initial bundle size by ~30-40KB gzipped.
 * Components are loaded on-demand when first rendered.
 */

import dynamic from 'next/dynamic'
import { ComponentProps, ReactNode } from 'react'

// Re-export types for convenience
export type { Variants, TargetAndTransition, Transition } from 'framer-motion'

// Lazy load the motion components
const LazyMotionDiv = dynamic(
  () => import('framer-motion').then((mod) => ({ default: mod.motion.div })),
  { ssr: false }
)

const LazyMotionSpan = dynamic(
  () => import('framer-motion').then((mod) => ({ default: mod.motion.span })),
  { ssr: false }
)

const LazyMotionButton = dynamic(
  () => import('framer-motion').then((mod) => ({ default: mod.motion.button })),
  { ssr: false }
)

const LazyMotionUl = dynamic(
  () => import('framer-motion').then((mod) => ({ default: mod.motion.ul })),
  { ssr: false }
)

const LazyMotionLi = dynamic(
  () => import('framer-motion').then((mod) => ({ default: mod.motion.li })),
  { ssr: false }
)

const LazyMotionNav = dynamic(
  () => import('framer-motion').then((mod) => ({ default: mod.motion.nav })),
  { ssr: false }
)

const LazyMotionSection = dynamic(
  () => import('framer-motion').then((mod) => ({ default: mod.motion.section })),
  { ssr: false }
)

const LazyMotionHeader = dynamic(
  () => import('framer-motion').then((mod) => ({ default: mod.motion.header })),
  { ssr: false }
)

const LazyAnimatePresence = dynamic(
  () => import('framer-motion').then((mod) => ({ default: mod.AnimatePresence })),
  { ssr: false }
)

// Export wrapped components with fallback
export const MotionDiv = LazyMotionDiv
export const MotionSpan = LazyMotionSpan
export const MotionButton = LazyMotionButton
export const MotionUl = LazyMotionUl
export const MotionLi = LazyMotionLi
export const MotionNav = LazyMotionNav
export const MotionSection = LazyMotionSection
export const MotionHeader = LazyMotionHeader
export const AnimatePresence = LazyAnimatePresence

// Common animation variants for reuse
export const fadeInVariants = {
  hidden: { opacity: 0 },
  visible: { opacity: 1 }
}

export const slideUpVariants = {
  hidden: { opacity: 0, y: 20 },
  visible: { opacity: 1, y: 0 }
}

export const staggerContainerVariants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: {
      staggerChildren: 0.1
    }
  }
}

export const scaleVariants = {
  hidden: { opacity: 0, scale: 0.95 },
  visible: { opacity: 1, scale: 1 }
}
