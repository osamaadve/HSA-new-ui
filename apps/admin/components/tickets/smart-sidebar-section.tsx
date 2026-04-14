'use client'

import { ReactNode, ReactElement, isValidElement, Children } from 'react'
import { CollapsibleSection } from './collapsible-section'

interface SmartSidebarSectionProps {
  title: string
  icon?: ReactNode
  defaultExpanded?: boolean
  children: ReactNode
  className?: string
}

/**
 * Smart sidebar section that automatically hides if all children are empty/null
 * Useful for conditional rendering of sections based on data availability
 */
export function SmartSidebarSection({
  title,
  icon,
  defaultExpanded = false,
  children,
  className
}: SmartSidebarSectionProps) {
  // Check if children have any content
  const hasContent = () => {
    const childArray = Children.toArray(children)
    
    // Filter out null, undefined, empty strings, and empty arrays
    const validChildren = childArray.filter(child => {
      if (child === null || child === undefined) return false
      if (typeof child === 'string' && child.trim() === '') return false
      if (Array.isArray(child) && child.length === 0) return false
      if (isValidElement(child)) {
        // Check if React element has meaningful content
        const props = child.props
        if (props && typeof props === 'object') {
          // If component has children prop, check if it's empty
          if ('children' in props) {
            const childrenProp = props.children
            if (childrenProp === null || childrenProp === undefined) return false
            if (typeof childrenProp === 'string' && childrenProp.trim() === '') return false
            if (Array.isArray(childrenProp) && childrenProp.length === 0) return false
          }
        }
      }
      return true
    })
    
    return validChildren.length > 0
  }

  // Don't render if no content
  if (!hasContent()) {
    return null
  }

  return (
    <CollapsibleSection
      title={title}
      icon={icon}
      defaultExpanded={defaultExpanded}
      className={className}
    >
      {children}
    </CollapsibleSection>
  )
}