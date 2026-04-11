/**
 * Navigation Link Component
 * 
 * A wrapper around Next.js Link that integrates with navigation state tracking.
 * Automatically triggers loading indicators and prevents duplicate navigations.
 */

'use client'

import React from 'react'
import Link, { LinkProps } from 'next/link'
import { useNavigationState } from '@/lib/hooks/use-navigation-state'

interface NavigationLinkProps extends Omit<React.AnchorHTMLAttributes<HTMLAnchorElement>, keyof LinkProps>, LinkProps {
  children: React.ReactNode
}

export function NavigationLink({ href, children, onClick, ...props }: NavigationLinkProps) {
  const { startNavigation } = useNavigationState()

  const handleClick = (e: React.MouseEvent<HTMLAnchorElement>) => {
    // Get the target URL
    const targetUrl = typeof href === 'string' ? href : href.pathname || ''

    // Start navigation tracking (with deduplication)
    const shouldNavigate = startNavigation(targetUrl)

    // If navigation was prevented (duplicate), stop the event
    if (!shouldNavigate) {
      e.preventDefault()
      return
    }

    // Call original onClick if provided
    if (onClick) {
      onClick(e)
    }
  }

  return (
    <Link href={href} onClick={handleClick} {...props}>
      {children}
    </Link>
  )
}
