'use client'

/**
 * Lazy-loaded ReactMarkdown component
 * 
 * This wrapper reduces initial bundle size for pages that don't use markdown.
 * Markdown rendering is loaded on-demand.
 */

import dynamic from 'next/dynamic'
import { Skeleton } from '@/components/ui/skeleton'

// Markdown loading placeholder
const MarkdownSkeleton = () => (
  <div className="space-y-2">
    <Skeleton className="h-4 w-full" />
    <Skeleton className="h-4 w-3/4" />
    <Skeleton className="h-4 w-5/6" />
  </div>
)

// Lazy load ReactMarkdown
export const LazyMarkdown = dynamic(
  () => import('react-markdown'),
  { 
    ssr: false,
    loading: MarkdownSkeleton
  }
)

// Lazy load react-syntax-highlighter if used with markdown
export const LazySyntaxHighlighter = dynamic(
  () => import('react-syntax-highlighter').then((mod) => ({ default: mod.Prism })),
  { 
    ssr: false,
    loading: () => <Skeleton className="h-24 w-full rounded-lg" />
  }
)
