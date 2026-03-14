'use client'

import { Badge } from '@/components/ui/badge'
import { Shield, ShieldCheck, ShieldAlert } from 'lucide-react'

export type ContactTier = 'anonymous' | 'recognized' | 'authenticated'

interface ContactTierBadgeProps {
  tier: ContactTier
  className?: string
  showLabel?: boolean
}

const TIER_CONFIG: Record<ContactTier, {
  label: string
  icon: typeof Shield
  variant: 'default' | 'secondary' | 'outline'
  className: string
}> = {
  anonymous: {
    label: 'غير موثق',
    icon: ShieldAlert,
    variant: 'secondary',
    className: '',
  },
  recognized: {
    label: 'معتمد',
    icon: Shield,
    variant: 'outline',
    className: 'text-blue-700 border-blue-300',
  },
  authenticated: {
    label: 'مستخدم',
    icon: ShieldCheck,
    variant: 'default',
    className: '',
  },
}

export function ContactTierBadge({ tier, className = '', showLabel = true }: ContactTierBadgeProps) {
  const config = TIER_CONFIG[tier]
  const Icon = config.icon

  return (
    <Badge variant={config.variant} className={`gap-1 ${config.className} ${className}`}>
      <Icon className="h-3 w-3" />
      {showLabel && config.label}
    </Badge>
  )
}

/**
 * Derive tier from contact data (helper for existing pages)
 */
export function deriveTier(contact: { user_id?: string | null; auth_status?: string }): ContactTier {
  if (contact.user_id) return 'authenticated'
  if (contact.auth_status === 'authenticated') return 'authenticated'
  // TODO: check recognized list membership via API when available
  return 'anonymous'
}
