import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

interface TenantProvisionRequest {
  name: string
  subdomain: string
  admin_email: string
  mode?: 'single' | 'multi'
  subscription_tier?: 'basic' | 'professional' | 'enterprise'
  settings?: Record<string, any>
}

serve(async (req) => {
  // Handle CORS preflight requests
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  // Only allow POST requests
  if (req.method !== 'POST') {
    return new Response(
      JSON.stringify({ error: 'Method not allowed' }),
      { 
        status: 405, 
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      }
    )
  }

  try {
    const requestData: TenantProvisionRequest = await req.json()
    
    // Validate required fields
    const { name, subdomain, admin_email } = requestData
    const mode = requestData.mode || 'single'
    const subscription_tier = requestData.subscription_tier || 'basic'
    const settings = requestData.settings || {}

    if (!name || !subdomain || !admin_email) {
      return new Response(
        JSON.stringify({ 
          error: 'Missing required fields',
          required: ['name', 'subdomain', 'admin_email']
        }),
        { 
          status: 400, 
          headers: { ...corsHeaders, 'Content-Type': 'application/json' }
        }
      )
    }

    // Validate email format
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
    if (!emailRegex.test(admin_email)) {
      return new Response(
        JSON.stringify({ error: 'Invalid email format' }),
        { 
          status: 400, 
          headers: { ...corsHeaders, 'Content-Type': 'application/json' }
        }
      )
    }

    // Validate subdomain format
    const subdomainRegex = /^[a-z0-9]+([a-z0-9\-]*[a-z0-9])?$/
    if (!subdomainRegex.test(subdomain)) {
      return new Response(
        JSON.stringify({ 
          error: 'Invalid subdomain format',
          message: 'Subdomain must contain only lowercase letters, numbers, and hyphens'
        }),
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

    console.log(`Starting tenant provisioning for: ${subdomain}`)

    // Check if subdomain already exists
    const { data: existingTenant, error: checkError } = await supabaseAdmin
      .from('tenants')
      .select('id, subdomain')
      .eq('subdomain', subdomain)
      .single()

    if (existingTenant) {
      return new Response(
        JSON.stringify({ 
          error: 'Subdomain already exists',
          message: `The subdomain '${subdomain}' is already taken`
        }),
        { 
          status: 409, 
          headers: { ...corsHeaders, 'Content-Type': 'application/json' }
        }
      )
    }

    // Create tenant using the database function
    const { data: tenantResult, error: createError } = await supabaseAdmin.rpc(
      'create_tenant',
      {
        tenant_name: name,
        subdomain_input: subdomain,
        tenant_mode: mode,
        subscription_tier_input: subscription_tier
      }
    )

    if (createError || !tenantResult || tenantResult.length === 0) {
      console.error('Tenant creation error:', createError)
      return new Response(
        JSON.stringify({ 
          error: 'Failed to create tenant',
          details: createError?.message || 'Unknown error'
        }),
        { 
          status: 500, 
          headers: { ...corsHeaders, 'Content-Type': 'application/json' }
        }
      )
    }

    const tenant = tenantResult[0]
    if (!tenant.success) {
      return new Response(
        JSON.stringify({ 
          error: 'Tenant creation failed',
          message: tenant.message
        }),
        { 
          status: 400, 
          headers: { ...corsHeaders, 'Content-Type': 'application/json' }
        }
      )
    }

    console.log(`Tenant created successfully: ${tenant.schema_name}`)

    // Set tenant context to create admin user
    const { error: contextError } = await supabaseAdmin.rpc(
      'set_tenant_context',
      { tenant_schema_name: tenant.schema_name }
    )

    if (contextError) {
      console.error('Context setting error:', contextError)
      // Continue anyway, admin user creation is not critical for initial setup
    }

    // Create admin user in the tenant schema
    try {
      // First, set the search path to the tenant schema
      await supabaseAdmin.rpc('exec_sql', {
        sql: `SET search_path TO ${tenant.schema_name}, public`
      })

      // Create the admin user
      const { data: adminUser, error: userError } = await supabaseAdmin
        .from('users')
        .insert({
          email: admin_email,
          name: 'System Administrator',
          role: 'system_admin',
          status: 'active',
          settings: {
            is_initial_admin: true,
            setup_completed: false,
            ...settings
          }
        })
        .select()
        .single()

      if (userError) {
        console.error('Admin user creation error:', userError)
        // Don't fail the entire provisioning for this
      } else {
        console.log(`Admin user created: ${adminUser.email}`)
      }

    } catch (userCreationError) {
      console.error('Error creating admin user:', userCreationError)
      // Continue with provisioning
    }

    // Update tenant with additional settings
    if (Object.keys(settings).length > 0) {
      const { error: settingsError } = await supabaseAdmin
        .from('tenants')
        .update({
          settings: {
            admin_email,
            setup_date: new Date().toISOString(),
            provisioned_by: 'api',
            ...settings
          }
        })
        .eq('id', tenant.tenant_id)

      if (settingsError) {
        console.error('Settings update error:', settingsError)
        // Don't fail for this
      }
    }

    // Log the provisioning in audit logs
    try {
      await supabaseAdmin
        .from('audit_logs')
        .insert({
          tenant_id: tenant.tenant_id,
          schema_name: tenant.schema_name,
          action: 'INSERT',
          table_name: 'tenants',
          record_id: tenant.tenant_id,
          changes: {
            action: 'tenant_provisioned',
            name,
            subdomain,
            mode,
            subscription_tier,
            admin_email
          },
          ip_address: req.headers.get('x-forwarded-for') || 'unknown'
        })
    } catch (auditError) {
      console.error('Audit log error:', auditError)
      // Don't fail for audit logging
    }

    // Prepare response
    const response = {
      success: true,
      message: 'Tenant provisioned successfully',
      tenant: {
        id: tenant.tenant_id,
        name,
        subdomain,
        schema_name: tenant.schema_name,
        mode,
        subscription_tier,
        admin_email,
        login_url: `https://${subdomain}.${Deno.env.get('DOMAIN') || 'localhost:3000'}`,
        status: 'active',
        created_at: new Date().toISOString()
      },
      next_steps: [
        'Access your tenant at the provided login URL',
        'Complete the initial setup process',
        'Configure your support teams and categories',
        'Invite additional users to your tenant'
      ]
    }

    console.log(`Tenant provisioning completed: ${subdomain}`)

    return new Response(
      JSON.stringify(response),
      { 
        status: 201,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      }
    )

  } catch (error) {
    console.error('Unexpected provisioning error:', error)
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
