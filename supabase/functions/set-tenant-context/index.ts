import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

serve(async (req) => {
  // Handle CORS preflight requests
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    const { subdomain } = await req.json()
    
    if (!subdomain) {
      return new Response(
        JSON.stringify({ error: 'Subdomain is required' }),
        { 
          status: 400, 
          headers: { ...corsHeaders, 'Content-Type': 'application/json' }
        }
      )
    }

    // Create Supabase admin client
    const supabaseAdmin = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
      {
        auth: {
          autoRefreshToken: false,
          persistSession: false
        }
      }
    )

    // Get tenant information by subdomain
    const { data: tenant, error: tenantError } = await supabaseAdmin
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
      .eq('subdomain', subdomain)
      .eq('status', 'active')
      .single()

    if (tenantError || !tenant) {
      console.error('Tenant lookup error:', tenantError)
      return new Response(
        JSON.stringify({ 
          error: 'Tenant not found or inactive',
          details: tenantError?.message 
        }),
        { 
          status: 404, 
          headers: { ...corsHeaders, 'Content-Type': 'application/json' }
        }
      )
    }

    // Validate tenant status
    if (tenant.status === 'suspended') {
      return new Response(
        JSON.stringify({ 
          error: 'Tenant suspended',
          message: 'This tenant account has been suspended. Please contact support.'
        }),
        { 
          status: 403, 
          headers: { ...corsHeaders, 'Content-Type': 'application/json' }
        }
      )
    }

    // Verify schema exists
    const { data: schemaExists, error: schemaError } = await supabaseAdmin.rpc(
      'check_schema_exists', 
      { schema_name: tenant.schema_name }
    )

    if (schemaError || !schemaExists) {
      console.error('Schema verification error:', schemaError)
      return new Response(
        JSON.stringify({ 
          error: 'Tenant schema not found',
          message: 'Tenant database schema is missing. Please contact support.'
        }),
        { 
          status: 500, 
          headers: { ...corsHeaders, 'Content-Type': 'application/json' }
        }
      )
    }

    // Set tenant context for the current session
    const { error: contextError } = await supabaseAdmin.rpc(
      'set_tenant_context',
      { tenant_schema_name: tenant.schema_name }
    )

    if (contextError) {
      console.error('Context setting error:', contextError)
      return new Response(
        JSON.stringify({ 
          error: 'Failed to set tenant context',
          details: contextError.message 
        }),
        { 
          status: 500, 
          headers: { ...corsHeaders, 'Content-Type': 'application/json' }
        }
      )
    }

    // Return tenant information (sanitized)
    const tenantInfo = {
      tenant_id: tenant.id,
      name: tenant.name,
      schema_name: tenant.schema_name,
      mode: tenant.mode,
      subscription_tier: tenant.subscription_tier,
      features: tenant.features,
      limits: tenant.limits,
      settings: {
        // Only return safe settings
        theme: tenant.settings?.theme || 'light',
        language: tenant.settings?.language || 'en',
        timezone: tenant.settings?.timezone || 'UTC',
        branding: tenant.settings?.branding || {}
      }
    }

    return new Response(
      JSON.stringify({
        success: true,
        tenant: tenantInfo,
        message: 'Tenant context set successfully'
      }),
      { 
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      }
    )

  } catch (error) {
    console.error('Unexpected error:', error)
    return new Response(
      JSON.stringify({ 
        error: 'Internal server error',
        message: error.message 
      }),
      { 
        status: 500, 
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      }
    )
  }
})
