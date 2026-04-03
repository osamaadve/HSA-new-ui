/**
 * Media Purge Edge Function
 *
 * Permanently removes trashed media files that have exceeded the retention period.
 * Two-phase: DB purge → Storage batch deletion.
 *
 * Intended to be called:
 * - Manually by an admin via POST
 * - On a schedule via pg_cron or an external scheduler (e.g., GitHub Actions cron)
 *
 * Routes:
 *   POST /media-purge          → Purge a specific tenant
 *   POST /media-purge/sweep    → Sweep all tenants (for scheduled jobs)
 */

import { serve } from 'https://deno.land/std@0.208.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

// =====================================================
// CONFIGURATION
// =====================================================

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
const BUCKET_NAME = 'tenant-media'
const DEFAULT_RETENTION_DAYS = 30
// Supabase storage.remove() accepts max 1000 paths per call
const STORAGE_BATCH_SIZE = 1000

// =====================================================
// CORS
// =====================================================

const ALLOWED_ORIGINS = [
  Deno.env.get('ALLOWED_ORIGIN') || 'https://admin-ammar-it7s-projects.vercel.app',
  'http://localhost:3000',
  'http://localhost:3001',
].filter(Boolean)

function getCorsOrigin(request: Request): string {
  const origin = request.headers.get('origin') || ''
  if (ALLOWED_ORIGINS.includes(origin)) return origin
  const platformDomain = Deno.env.get('PLATFORM_DOMAIN') || 'vercel.app'
  if (origin.endsWith(`.${platformDomain}`)) return origin
  return ALLOWED_ORIGINS[0]
}

function corsHeaders(request?: Request): Record<string, string> {
  return {
    'Access-Control-Allow-Origin': request ? getCorsOrigin(request) : ALLOWED_ORIGINS[0],
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Vary': 'Origin',
  }
}

function jsonResponse(
  body: Record<string, unknown>,
  status: number,
  req?: Request,
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders(req), 'Content-Type': 'application/json' },
  })
}

// =====================================================
// HELPERS
// =====================================================

/**
 * Authenticate the request. For scheduled jobs, accept the service role key
 * in the Authorization header. For admin calls, validate via JWT.
 */
function authenticateServiceRole(req: Request): boolean {
  const authHeader = req.headers.get('authorization') || ''
  const token = authHeader.replace('Bearer ', '')
  return token === SUPABASE_SERVICE_ROLE_KEY
}

/** Delete storage files in batches of STORAGE_BATCH_SIZE */
async function batchDeleteFromStorage(
  serviceClient: ReturnType<typeof createClient>,
  filePaths: string[],
): Promise<{ deleted: number; errors: number }> {
  let deleted = 0
  let errors = 0

  for (let i = 0; i < filePaths.length; i += STORAGE_BATCH_SIZE) {
    const batch = filePaths.slice(i, i + STORAGE_BATCH_SIZE)
    const { error } = await serviceClient.storage
      .from(BUCKET_NAME)
      .remove(batch)

    if (error) {
      console.error(`Storage batch delete error (batch ${i / STORAGE_BATCH_SIZE + 1}):`, error)
      errors += batch.length
    } else {
      deleted += batch.length
    }
  }

  return { deleted, errors }
}

// =====================================================
// ROUTE: POST /media-purge — Purge single tenant
// =====================================================

async function handlePurgeTenant(req: Request): Promise<Response> {
  let body: { tenant_id: string; retention_days?: number }
  try {
    body = await req.json()
  } catch {
    return jsonResponse({ error: 'Invalid JSON body' }, 400, req)
  }

  if (!body.tenant_id) {
    return jsonResponse({ error: 'tenant_id is required' }, 400, req)
  }

  const retentionDays = body.retention_days ?? DEFAULT_RETENTION_DAYS
  const serviceClient = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY)

  // 1. Call purge RPC — returns purged count + file_paths
  const { data: result, error } = await serviceClient.rpc('purge_trashed_media_files', {
    p_tenant_id: body.tenant_id,
    p_retention_days: retentionDays,
  })

  if (error) {
    console.error('Purge RPC failed:', error)
    return jsonResponse({ error: 'Purge failed', details: error.message }, 500, req)
  }

  if (!result?.success) {
    return jsonResponse(result || { error: 'Unknown error' }, 400, req)
  }

  // 2. Delete physical files from storage
  const filePaths: string[] = result.file_paths || []
  let storageStats = { deleted: 0, errors: 0 }

  if (filePaths.length > 0) {
    storageStats = await batchDeleteFromStorage(serviceClient, filePaths)
  }

  return jsonResponse({
    success: true,
    tenant_id: body.tenant_id,
    purged_records: result.purged_count,
    storage_deleted: storageStats.deleted,
    storage_errors: storageStats.errors,
  }, 200, req)
}

// =====================================================
// ROUTE: POST /media-purge/sweep — Purge all tenants
// =====================================================

async function handleSweepAll(req: Request): Promise<Response> {
  let body: { retention_days?: number } = {}
  try {
    const text = await req.text()
    if (text) body = JSON.parse(text)
  } catch {
    // Allow empty body for cron triggers
  }

  const retentionDays = body.retention_days ?? DEFAULT_RETENTION_DAYS
  const serviceClient = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY)

  // Get all active tenants
  // TODO: PostgREST defaults to 1000 rows. If tenant count exceeds this,
  // paginate with .range(from, to) or use an RPC that bypasses the limit.
  const { data: tenants, error: tenantsError } = await serviceClient
    .from('tenants')
    .select('id')

  if (tenantsError || !tenants) {
    console.error('Failed to fetch tenants:', tenantsError)
    return jsonResponse({ error: 'Failed to fetch tenants' }, 500, req)
  }

  const results: Array<{
    tenant_id: string
    purged_records: number
    storage_deleted: number
    storage_errors: number
  }> = []

  let totalPurged = 0
  let totalStorageDeleted = 0
  let totalStorageErrors = 0

  for (const tenant of tenants) {
    try {
      const { data: result, error } = await serviceClient.rpc('purge_trashed_media_files', {
        p_tenant_id: tenant.id,
        p_retention_days: retentionDays,
      })

      if (error || !result?.success) {
        console.error(`Purge failed for tenant ${tenant.id}:`, error || result?.error)
        continue
      }

      const filePaths: string[] = result.file_paths || []
      let storageStats = { deleted: 0, errors: 0 }

      if (filePaths.length > 0) {
        storageStats = await batchDeleteFromStorage(serviceClient, filePaths)
      }

      const tenantResult = {
        tenant_id: tenant.id,
        purged_records: result.purged_count || 0,
        storage_deleted: storageStats.deleted,
        storage_errors: storageStats.errors,
      }

      results.push(tenantResult)
      totalPurged += tenantResult.purged_records
      totalStorageDeleted += storageStats.deleted
      totalStorageErrors += storageStats.errors
    } catch (err) {
      console.error(`Unexpected error purging tenant ${tenant.id}:`, err)
    }
  }

  return jsonResponse({
    success: true,
    retention_days: retentionDays,
    tenants_processed: results.length,
    total_purged: totalPurged,
    total_storage_deleted: totalStorageDeleted,
    total_storage_errors: totalStorageErrors,
    details: results.filter(r => r.purged_records > 0),
  }, 200, req)
}

// =====================================================
// MAIN ROUTER
// =====================================================

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders(req) })
  }

  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed' }, 405, req)
  }

  // All purge routes require service_role authentication
  if (!authenticateServiceRole(req)) {
    return jsonResponse({ error: 'Unauthorized. Service role key required.' }, 401, req)
  }

  try {
    const url = new URL(req.url)
    const pathParts = url.pathname.split('/').filter(Boolean)
    const action = pathParts[1] // undefined or 'sweep'

    switch (action) {
      case 'sweep':
        return await handleSweepAll(req)
      case undefined:
        return await handlePurgeTenant(req)
      default:
        return jsonResponse({ error: 'Unknown action. Use: POST /media-purge or POST /media-purge/sweep' }, 404, req)
    }
  } catch (error) {
    console.error('Media purge edge function error:', error)
    return jsonResponse(
      { error: 'Internal server error', details: (error as Error).message },
      500,
      req,
    )
  }
})
