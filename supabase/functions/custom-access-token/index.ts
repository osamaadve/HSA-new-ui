// =====================================================
// HSA CUSTOM JWT ACCESS TOKEN HOOK
// =====================================================
// This Edge Function automatically adds tenant context
// to JWT access tokens for multi-tenant authentication
// =====================================================

import { serve } from "https://deno.land/std@0.168.0/http/server.ts"
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

interface WebhookPayload {
  user: {
    id: string
    email: string
    [key: string]: any
  }
  claims: Record<string, any>
  authentication_method: string
}

interface CustomClaims {
  tenant_id?: string
  schema_name?: string
  tenant_role?: string
  tenant_name?: string
  tenant_subdomain?: string
  tenant_mode?: string
  subscription_tier?: string
  tenant_status?: string
}

serve(async (req) => {
  try {
    // Only handle POST requests
    if (req.method !== 'POST') {
      return new Response('Method not allowed', { status: 405 })
    }

    // Get the webhook payload
    const payload: WebhookPayload = await req.json()
    const { user, claims } = payload

    console.log('Processing JWT claims for user:', user.id)

    // Create Supabase client with service role
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    
    const supabase = createClient(supabaseUrl, supabaseServiceKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false
      }
    })

    // Get custom claims from our function
    const { data: customClaimsData, error: claimsError } = await supabase
      .rpc('get_custom_claims', { auth_user_id: user.id })

    if (claimsError) {
      console.error('Error getting custom claims:', claimsError)
      // Return default claims if there's an error
      return new Response(
        JSON.stringify({
          claims: {
            ...claims,
            tenant_id: null,
            schema_name: null,
            tenant_role: 'customer',
            tenant_name: null,
            subscription_tier: 'basic'
          }
        }),
        {
          status: 200,
          headers: { 'Content-Type': 'application/json' }
        }
      )
    }

    // Parse the custom claims
    const customClaims: CustomClaims = customClaimsData || {}

    // Log the access for audit purposes
    if (customClaims.tenant_id) {
      try {
        await supabase.rpc('log_jwt_claim_access', {
          auth_user_id_param: user.id,
          tenant_id_param: customClaims.tenant_id,
          action_param: 'JWT_ISSUED',
          ip_address_param: req.headers.get('x-forwarded-for')?.split(',')[0] || null
        })
      } catch (auditError) {
        console.warn('Failed to log JWT access:', auditError)
        // Don't fail the request for audit logging issues
      }
    }

    // Merge the custom claims with existing claims
    const enhancedClaims = {
      ...claims,
      ...customClaims,
      // Add some additional security claims
      issued_at: Math.floor(Date.now() / 1000),
      tenant_verified: !!customClaims.tenant_id,
      // Add role hierarchy for authorization
      role_weight: getRoleWeight(customClaims.tenant_role || 'customer')
    }

    console.log('Enhanced claims for user:', user.id, {
      tenant_id: customClaims.tenant_id,
      schema_name: customClaims.schema_name,
      tenant_role: customClaims.tenant_role
    })

    // Return the enhanced claims
    return new Response(
      JSON.stringify({ claims: enhancedClaims }),
      {
        status: 200,
        headers: { 'Content-Type': 'application/json' }
      }
    )

  } catch (error) {
    console.error('Error in custom access token hook:', error)
    
    // Return a safe fallback response
    return new Response(
      JSON.stringify({
        claims: {
          tenant_id: null,
          schema_name: null,
          tenant_role: 'customer',
          tenant_name: null,
          subscription_tier: 'basic',
          tenant_verified: false,
          role_weight: 1
        }
      }),
      {
        status: 200,
        headers: { 'Content-Type': 'application/json' }
      }
    )
  }
})

/**
 * Get numeric weight for role hierarchy
 */
function getRoleWeight(role: string): number {
  const roleHierarchy: Record<string, number> = {
    system_admin: 4,
    support_manager: 3,
    support_agent: 2,
    customer: 1
  }
  return roleHierarchy[role] || 1
}

/**
 * Validate tenant claims for security
 */
function validateTenantClaims(claims: CustomClaims): boolean {
  // Basic validation rules
  if (claims.tenant_id && !claims.schema_name) {
    return false
  }
  
  if (claims.schema_name && !claims.schema_name.startsWith('tenant_')) {
    return false
  }
  
  const validRoles = ['system_admin', 'support_manager', 'support_agent', 'customer']
  if (claims.tenant_role && !validRoles.includes(claims.tenant_role)) {
    return false
  }
  
  return true
}
