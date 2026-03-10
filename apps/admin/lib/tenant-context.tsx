'use client'

import { createContext, useContext, ReactNode, useCallback, useMemo, useState, useEffect, useRef } from 'react'
import { createClientComponentClient } from '@supabase/auth-helpers-nextjs'

export interface TenantData {
  id: string
  name: string
  schema_name: string
  mode: 'single' | 'multi'
  subscription_tier: string
  settings: {
    branding?: {
      logo?: string
      favicon?: string
      primaryColor?: string
      secondaryColor?: string
      companyName?: string
      [key: string]: string | undefined
    }
    theme?: 'light' | 'dark' | 'system'
    language?: string
    timezone?: string
    features?: string[]
    [key: string]: string | string[] | Record<string, unknown> | undefined
  }
  features: {
    tickets?: boolean
    users?: boolean
    teams?: boolean
    file_upload?: boolean
    ai_chat?: boolean
    analytics?: 'basic' | 'advanced' | 'custom'
    api_access?: boolean
    custom_fields?: number
    integrations?: string[]
    white_label?: boolean
    custom_domain?: boolean
    sla_automation?: boolean
    [key: string]: boolean | string | string[] | number | undefined
  }
  limits: {
    max_users?: number
    max_tickets_per_month?: number
    max_storage_gb?: number
    [key: string]: number | undefined
  }
}

interface TenantContextType {
  tenant: TenantData | null
  isMultiTenant: boolean
  hasFeature: (feature: string) => boolean
  getLimit: (limitType: string) => number | undefined
  getBrandingValue: (key: string) => string | undefined
  isFeatureEnabled: (feature: string) => boolean
  canAccessFeature: (feature: string, userRole?: string) => boolean
}

const TenantContext = createContext<TenantContextType | undefined>(undefined)

export function useTenant() {
  const context = useContext(TenantContext)
  if (context === undefined) {
    throw new Error('useTenant must be used within a TenantProvider')
  }
  return context
}

interface TenantProviderProps {
  children: ReactNode
  initialTenant: TenantData | null
}

export function TenantProvider({ children, initialTenant }: TenantProviderProps) {
  const [tenant, setTenant] = useState<TenantData | null>(initialTenant)
  const fetchingRef = useRef(false)
  const supabaseRef = useRef(createClientComponentClient())

  // Track if we've already loaded tenant to prevent re-fetching
  const tenantLoadedRef = useRef(!!initialTenant)

  // Always listen for auth state changes (sign out needs to clear tenant)
  useEffect(() => {
    const supabase = supabaseRef.current
    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      async (event) => {
        if (event === 'SIGNED_OUT') {
          console.log('🏢 TenantProvider: User signed out, clearing tenant')
          setTenant(null)
          fetchingRef.current = false
          tenantLoadedRef.current = false // Reset so tenant can be fetched on re-login
        }
      }
    )

    return () => {
      subscription.unsubscribe()
    }
  }, [])

  // Fetch tenant data when user logs in but tenant is not available from headers
  useEffect(() => {
    // If we already have tenant from initial props, no need to fetch
    if (initialTenant) {
      setTenant(initialTenant)
      tenantLoadedRef.current = true
      return
    }

    // Prevent duplicate fetches
    if (fetchingRef.current || tenantLoadedRef.current) return

    const fetchTenantForUser = async () => {
      // Double-check we haven't already loaded
      if (tenantLoadedRef.current || fetchingRef.current) return
      
      try {
        const supabase = supabaseRef.current
        const { data: { session } } = await supabase.auth.getSession()
        
        if (!session?.user) return

        // Get tenant_id from JWT claims or user metadata
        const tenantId = session.user.app_metadata?.tenant_id || 
                        session.user.user_metadata?.tenant_id

        if (!tenantId) {
          console.log('🏢 TenantProvider: No tenant_id found in user session')
          return
        }

        fetchingRef.current = true
        console.log('🏢 TenantProvider: Fetching tenant data for', tenantId)

        const { data: tenantData, error } = await supabase
          .from('tenants')
          .select(`
            id,
            name,
            schema_name,
            status,
            mode,
            subscription_tier,
            settings,
            features,
            limits
          `)
          .eq('id', tenantId)
          .eq('status', 'active')
          .single()

        if (error) {
          console.error('🏢 TenantProvider: Error fetching tenant:', error)
          fetchingRef.current = false
          return
        }

        if (tenantData) {
          console.log('🏢 TenantProvider: Tenant loaded:', tenantData.name)
          tenantLoadedRef.current = true
          setTenant({
            id: tenantData.id,
            name: tenantData.name,
            schema_name: tenantData.schema_name,
            mode: tenantData.mode || 'single',
            subscription_tier: tenantData.subscription_tier || 'basic',
            settings: tenantData.settings || {},
            features: tenantData.features || {},
            limits: tenantData.limits || {}
          })
        }
        fetchingRef.current = false
      } catch (err) {
        console.error('🏢 TenantProvider: Failed to fetch tenant:', err)
        fetchingRef.current = false
      }
    }

    // Listen for SIGNED_IN to fetch tenant when user logs in
    const supabase = supabaseRef.current
    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      async (event, session) => {
        if (event === 'SIGNED_IN' && session?.user && !tenantLoadedRef.current) {
          fetchTenantForUser()
        }
      }
    )

    // Also try to fetch on mount if we have a session but no tenant
    fetchTenantForUser()

    return () => {
      subscription.unsubscribe()
    }
  }, [initialTenant])

  const isMultiTenant = tenant?.mode === 'multi'

  // PERFORMANCE: Memoize helper functions to prevent re-creation on every render
  const hasFeature = useCallback((feature: string): boolean => {
    if (!tenant) return false
    return Boolean(tenant.features[feature])
  }, [tenant])

  const getLimit = useCallback((limitType: string): number | undefined => {
    if (!tenant) return undefined
    return tenant.limits[limitType]
  }, [tenant])

  const getBrandingValue = useCallback((key: string): string | undefined => {
    if (!tenant) return undefined
    return tenant.settings.branding?.[key]
  }, [tenant])

  const isFeatureEnabled = useCallback((feature: string): boolean => {
    if (!tenant) return false
    
    // Check if feature is explicitly enabled
    if (tenant.features[feature] === true) return true
    if (tenant.features[feature] === false) return false
    
    // Check based on subscription tier
    const tierFeatures = {
      basic: [
        'tickets',
        'users',
        'teams'
      ],
      professional: [
        'tickets',
        'users', 
        'teams',
        'file_upload',
        'ai_chat',
        'api_access'
      ],
      enterprise: [
        'tickets',
        'users',
        'teams', 
        'file_upload',
        'ai_chat',
        'api_access',
        'white_label',
        'custom_domain',
        'sla_automation'
      ]
    }

    const tierLevel = tenant.subscription_tier as keyof typeof tierFeatures
    return tierFeatures[tierLevel]?.includes(feature) || false
  }, [tenant])

  const canAccessFeature = useCallback((feature: string, userRole?: string): boolean => {
    if (!tenant) return false
    
    // Check if feature is enabled first
    const featureEnabled = (() => {
      if (tenant.features[feature] === true) return true
      if (tenant.features[feature] === false) return false
      const tierFeatures = {
        basic: ['tickets', 'users', 'teams'],
        professional: ['tickets', 'users', 'teams', 'file_upload', 'ai_chat', 'api_access'],
        enterprise: ['tickets', 'users', 'teams', 'file_upload', 'ai_chat', 'api_access', 'white_label', 'custom_domain', 'sla_automation']
      }
      const tierLevel = tenant.subscription_tier as keyof typeof tierFeatures
      return tierFeatures[tierLevel]?.includes(feature) || false
    })()
    
    if (!featureEnabled) return false
    
    // Role-based feature access
    const roleFeatureAccess = {
      system_admin: ['*'], // Access to all features
      support_manager: [
        'tickets',
        'users', 
        'teams',
        'analytics',
        'file_upload',
        'api_access'
      ],
      support_agent: [
        'tickets',
        'file_upload',
        'ai_chat'
      ],
      customer: [
        'tickets',
        'file_upload'
      ]
    }

    if (!userRole) return true // If no role specified, assume access
    
    const allowedFeatures = roleFeatureAccess[userRole as keyof typeof roleFeatureAccess]
    if (!allowedFeatures) return false
    
    // System admin has access to everything
    if (allowedFeatures.includes('*')) return true
    
    return allowedFeatures.includes(feature)
  }, [tenant])

  // PERFORMANCE: Memoize context value to prevent consumer re-renders
  const contextValue = useMemo<TenantContextType>(() => ({
    tenant,
    isMultiTenant,
    hasFeature,
    getLimit,
    getBrandingValue,
    isFeatureEnabled,
    canAccessFeature
  }), [tenant, isMultiTenant, hasFeature, getLimit, getBrandingValue, isFeatureEnabled, canAccessFeature])

  return (
    <TenantContext.Provider value={contextValue}>
      {children}
    </TenantContext.Provider>
  )
}

// Helper hooks for common tenant operations
export function useTenantBranding() {
  const { tenant, getBrandingValue } = useTenant()
  
  return {
    logo: getBrandingValue('logo'),
    favicon: getBrandingValue('favicon'),
    primaryColor: getBrandingValue('primaryColor') || '#7038BE',
    secondaryColor: getBrandingValue('secondaryColor') || '#64748b',
    companyName: getBrandingValue('companyName') || tenant?.name || 'منصة اينوفا'
  }
}

export function useTenantFeatures() {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { tenant, isFeatureEnabled, canAccessFeature } = useTenant()
  
  return {
    hasTickets: isFeatureEnabled('tickets'),
    hasUsers: isFeatureEnabled('users'),
    hasTeams: isFeatureEnabled('teams'),
    hasFileUpload: isFeatureEnabled('file_upload'),
    hasAIChat: isFeatureEnabled('ai_chat'),
    hasAnalytics: isFeatureEnabled('analytics'),
    hasAPIAccess: isFeatureEnabled('api_access'),
    hasWhiteLabel: isFeatureEnabled('white_label'),
    hasCustomDomain: isFeatureEnabled('custom_domain'),
    hasSLAAutomation: isFeatureEnabled('sla_automation'),
    canAccess: canAccessFeature
  }
}

export function useTenantLimits() {
  const { getLimit } = useTenant()
  
  return {
    maxUsers: getLimit('max_users') || 10,
    maxTicketsPerMonth: getLimit('max_tickets_per_month') || 1000,
    maxStorageGB: getLimit('max_storage_gb') || 10,
    maxCustomFields: getLimit('max_custom_fields') || 0
  }
}

export function useTenantSettings() {
  const { tenant } = useTenant()
  
  return {
    theme: tenant?.settings.theme || 'system',
    language: tenant?.settings.language || 'en',
    timezone: tenant?.settings.timezone || 'UTC',
    dateFormat: tenant?.settings.dateFormat || 'MM/dd/yyyy',
    timeFormat: tenant?.settings.timeFormat || '12h',
    currency: tenant?.settings.currency || 'USD'
  }
}
