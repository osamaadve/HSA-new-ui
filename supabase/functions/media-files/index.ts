/**
 * Media Files Edge Function
 *
 * Handles operations that require two-phase commits (Storage + DB):
 * - POST   /media-files/upload       → Multipart upload → Storage → DB
 * - DELETE  /media-files/delete       → DB hard-delete → Storage removal
 * - POST   /media-files/bulk-delete   → DB bulk hard-delete → Storage removal
 */

import { serve } from 'https://deno.land/std@0.208.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

// =====================================================
// CONFIGURATION
// =====================================================

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
const SUPABASE_ANON_KEY = Deno.env.get('SUPABASE_ANON_KEY')!
const BUCKET_NAME = 'tenant-media'

// Per-type file size limits (aligned with apps/admin/lib/media/constants.ts)
const MEDIA_SIZE_LIMITS: Record<string, number> = {
  image: 10 * 1024 * 1024,    // 10MB
  video: 100 * 1024 * 1024,   // 100MB
  document: 25 * 1024 * 1024,  // 25MB
  audio: 50 * 1024 * 1024,    // 50MB
  other: 25 * 1024 * 1024,    // 25MB fallback
}

// Allowed MIME types (aligned with apps/admin/lib/media/constants.ts)
const ALLOWED_MIME_TYPES = new Set([
  // Images
  'image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/svg+xml',
  // Videos
  'video/mp4', 'video/webm', 'video/quicktime',
  // Documents
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'text/plain', 'text/markdown', 'text/html',
  // Audio
  'audio/mpeg', 'audio/wav', 'audio/ogg', 'audio/webm',
])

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
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-tenant-id, x-user-id',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
    'Vary': 'Origin',
  }
}

// =====================================================
// HELPERS
// =====================================================

/** Map MIME type → media_files.file_type enum */
function getFileType(mimeType: string): string {
  if (mimeType.startsWith('image/')) return 'image'
  if (mimeType.startsWith('video/')) return 'video'
  if (mimeType.startsWith('audio/')) return 'audio'
  if (
    mimeType.startsWith('application/pdf') ||
    mimeType.startsWith('application/msword') ||
    mimeType.startsWith('application/vnd.openxmlformats') ||
    mimeType.startsWith('application/vnd.ms-') ||
    mimeType.startsWith('text/')
  ) return 'document'
  return 'other'
}

/** Get max file size for a given file type */
function getMaxFileSize(fileType: string): number {
  return MEDIA_SIZE_LIMITS[fileType] ?? MEDIA_SIZE_LIMITS.other
}

/** Sanitize file name (aligned with apps/admin/lib/media/constants.ts) */
function sanitizeFileName(fileName: string): string {
  return fileName
    .replace(/[^a-zA-Z0-9._\-\u0600-\u06FF]/g, '_')
    .replace(/_+/g, '_')
    .substring(0, 200)
}

/** Build storage path aligned with Next.js buildStoragePath convention */
function buildStoragePath(
  tenantId: string,
  categorySlug: string | null,
  folderId: string | null,
  uuid: string,
  sanitizedFileName: string,
): string {
  if (folderId) {
    return `${tenantId}/folders/${folderId}/${uuid}-${sanitizedFileName}`
  }
  return `${tenantId}/${categorySlug || 'general'}/${uuid}-${sanitizedFileName}`
}

/**
 * Extract tenant_id from the request.
 *
 * Supports two auth modes:
 * 1. **Service-role**: Authorization header contains the service role key.
 *    Requires `x-tenant-id` header (and optionally `x-user-id`).
 *    Used by admin Next.js routes that act on behalf of any tenant.
 * 2. **JWT**: Authorization header contains a user JWT.
 *    Tenant is resolved via `user_tenant_mapping`.
 *    Used by manager Next.js routes and direct client calls.
 */
async function extractTenantId(
  req: Request,
): Promise<{ tenantId: string; userId: string } | null> {
  const authHeader = req.headers.get('authorization')
  if (!authHeader) return null

  const token = authHeader.replace('Bearer ', '')

  // Mode 1: Service-role key — trust x-tenant-id / x-user-id headers
  if (token === SUPABASE_SERVICE_ROLE_KEY) {
    const tenantId = req.headers.get('x-tenant-id')
    const userId = req.headers.get('x-user-id') || '00000000-0000-0000-0000-000000000000'
    if (!tenantId) return null
    return { tenantId, userId }
  }

  // Mode 2: User JWT — resolve tenant from user_tenant_mapping
  const userClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    global: { headers: { Authorization: authHeader } },
  })

  const { data: { user }, error } = await userClient.auth.getUser()
  if (error || !user) return null

  // Get the user's active tenant
  const { data: mapping } = await userClient
    .from('user_tenant_mapping')
    .select('tenant_id')
    .eq('user_id', user.id)
    .eq('is_active', true)
    .limit(1)
    .single()

  if (!mapping) return null
  return { tenantId: mapping.tenant_id, userId: user.id }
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
// ROUTE: POST /media-files/upload
// =====================================================

async function handleUpload(req: Request): Promise<Response> {
  // 1. Authenticate
  const auth = await extractTenantId(req)
  if (!auth) return jsonResponse({ error: 'Unauthorized' }, 401, req)

  const { tenantId, userId } = auth
  const serviceClient = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY)

  // 2. Parse multipart form data
  let formData: FormData
  try {
    formData = await req.formData()
  } catch {
    return jsonResponse({ error: 'Invalid multipart form data' }, 400, req)
  }

  const file = formData.get('file') as File | null
  if (!file) return jsonResponse({ error: 'No file provided' }, 400, req)

  // Validate MIME type
  const mimeType = file.type || 'application/octet-stream'
  if (!ALLOWED_MIME_TYPES.has(mimeType)) {
    return jsonResponse({ error: `File type ${mimeType} is not allowed` }, 400, req)
  }

  // Validate per-type size limit
  const fileType = getFileType(mimeType)
  const maxSize = getMaxFileSize(fileType)
  if (file.size > maxSize) {
    return jsonResponse({
      error: `File size ${(file.size / 1024 / 1024).toFixed(1)}MB exceeds limit of ${(maxSize / 1024 / 1024).toFixed(0)}MB for ${fileType} files`,
    }, 413, req)
  }

  // 3. Parse optional metadata from the form
  let metadata: Record<string, unknown> = {}
  const metadataRaw = formData.get('metadata')
  if (metadataRaw && typeof metadataRaw === 'string') {
    try {
      metadata = JSON.parse(metadataRaw)
    } catch {
      return jsonResponse({ error: 'Invalid metadata JSON' }, 400, req)
    }
  }

  const folderId = (formData.get('folder_id') as string) || metadata.folder_id || null
  const categoryId = (formData.get('category_id') as string) || metadata.category_id || null

  // 4. Check quota
  const { data: quotaResult, error: quotaError } = await serviceClient.rpc(
    'check_tenant_media_quota',
    { p_tenant_id: tenantId, p_file_size: file.size },
  )

  if (quotaError) {
    console.error('Quota check failed:', quotaError)
    return jsonResponse({ error: 'Quota check failed', details: quotaError.message }, 500, req)
  }

  // RPC returns a single row with columns matching the SQL RETURNS TABLE definition
  const quota = Array.isArray(quotaResult) ? quotaResult[0] : quotaResult
  if (quota && !quota.within_quota) {
    return jsonResponse({
      error: 'Storage quota exceeded',
      message: quota.message,
      current_usage: quota.current_usage_bytes,
      max_bytes: quota.max_storage_bytes,
      remaining_bytes: quota.remaining_bytes,
    }, 413, req)
  }

  // 5. Upload to storage
  const categorySlug = (formData.get('category_slug') as string) || (metadata.category_slug as string) || null
  const fileUuid = crypto.randomUUID()
  const safeName = sanitizeFileName(file.name)
  const storagePath = buildStoragePath(tenantId, categorySlug, folderId as string | null, fileUuid, safeName)

  const fileBuffer = await file.arrayBuffer()
  const { error: uploadError } = await serviceClient.storage
    .from(BUCKET_NAME)
    .upload(storagePath, fileBuffer, {
      contentType: mimeType,
      upsert: false,
    })

  if (uploadError) {
    console.error('Storage upload failed:', uploadError)
    return jsonResponse({ error: 'File upload failed', details: uploadError.message }, 500, req)
  }

  // 6. Create DB record via RPC
  const fileData: Record<string, unknown> = {
    folder_id: folderId,
    category_id: categoryId,
    file_name: `${fileUuid}-${safeName}`,
    original_file_name: file.name,
    file_path: storagePath,
    file_size: file.size,
    mime_type: mimeType,
    file_type: fileType,
    source_type: 'upload',
    is_public: metadata.is_public ?? false,
    tags: metadata.tags ?? [],
    metadata: metadata.extra ?? {},
    alt_text_ar: metadata.alt_text_ar ?? null,
    alt_text_en: metadata.alt_text_en ?? null,
    title_ar: metadata.title_ar ?? null,
    title_en: metadata.title_en ?? null,
  }

  // Extract image dimensions if provided by the client
  if (metadata.width) fileData.width = metadata.width
  if (metadata.height) fileData.height = metadata.height
  if (metadata.duration_seconds) fileData.duration_seconds = metadata.duration_seconds

  const { data: createResult, error: createError } = await serviceClient.rpc(
    'create_media_file',
    { p_tenant_id: tenantId, p_data: fileData, p_user_id: userId },
  )

  if (createError) {
    // Rollback: delete the uploaded file from storage
    console.error('DB insert failed, rolling back storage upload:', createError)
    await serviceClient.storage.from(BUCKET_NAME).remove([storagePath])
    return jsonResponse({ error: 'Failed to create file record', details: createError.message }, 500, req)
  }

  return jsonResponse(createResult, 201, req)
}

/** Delete storage files in batches of 1000 (Supabase API limit) */
async function batchDeleteFromStorage(
  serviceClient: ReturnType<typeof createClient>,
  filePaths: string[],
): Promise<{ deleted: number; errors: number }> {
  const BATCH_SIZE = 1000
  let deleted = 0
  let errors = 0

  for (let i = 0; i < filePaths.length; i += BATCH_SIZE) {
    const batch = filePaths.slice(i, i + BATCH_SIZE)
    const { error } = await serviceClient.storage
      .from(BUCKET_NAME)
      .remove(batch)

    if (error) {
      console.error(`Storage batch delete error (batch ${i / BATCH_SIZE + 1}):`, error)
      errors += batch.length
    } else {
      deleted += batch.length
    }
  }

  return { deleted, errors }
}

// =====================================================
// ROUTE: DELETE /media-files/delete
// =====================================================

async function handleDelete(req: Request): Promise<Response> {
  const auth = await extractTenantId(req)
  if (!auth) return jsonResponse({ error: 'Unauthorized' }, 401, req)

  const { tenantId } = auth
  const serviceClient = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY)

  let body: { media_id: string; hard_delete?: boolean }
  try {
    body = await req.json()
  } catch {
    return jsonResponse({ error: 'Invalid JSON body' }, 400, req)
  }

  if (!body.media_id) {
    return jsonResponse({ error: 'media_id is required' }, 400, req)
  }

  const hardDelete = body.hard_delete ?? false

  // Call the RPC
  const { data: result, error } = await serviceClient.rpc('delete_media_file', {
    p_tenant_id: tenantId,
    p_media_id: body.media_id,
    p_hard_delete: hardDelete,
  })

  if (error) {
    console.error('Delete RPC failed:', error)
    return jsonResponse({ error: 'Delete failed', details: error.message }, 500, req)
  }

  // If hard-deleted and a file_path was returned, remove from storage
  if (result?.hard_deleted && result?.file_path && result?.source_type === 'upload') {
    const { error: storageError } = await serviceClient.storage
      .from(BUCKET_NAME)
      .remove([result.file_path])

    if (storageError) {
      console.error('Storage deletion failed (orphaned file):', result.file_path, storageError)
      // Don't fail the response — the DB record is already gone.
      // The media-purge sweep will catch orphaned storage files.
    }
  }

  return jsonResponse(result, 200, req)
}

// =====================================================
// ROUTE: POST /media-files/bulk-delete
// =====================================================

async function handleBulkDelete(req: Request): Promise<Response> {
  const auth = await extractTenantId(req)
  if (!auth) return jsonResponse({ error: 'Unauthorized' }, 401, req)

  const { tenantId } = auth
  const serviceClient = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY)

  let body: { media_ids: string[]; hard_delete?: boolean }
  try {
    body = await req.json()
  } catch {
    return jsonResponse({ error: 'Invalid JSON body' }, 400, req)
  }

  if (!body.media_ids || !Array.isArray(body.media_ids) || body.media_ids.length === 0) {
    return jsonResponse({ error: 'media_ids array is required' }, 400, req)
  }

  const hardDelete = body.hard_delete ?? false

  const { data: result, error } = await serviceClient.rpc('bulk_delete_media_files', {
    p_tenant_id: tenantId,
    p_media_ids: body.media_ids,
    p_hard_delete: hardDelete,
  })

  if (error) {
    console.error('Bulk delete RPC failed:', error)
    return jsonResponse({ error: 'Bulk delete failed', details: error.message }, 500, req)
  }

  // If hard-deleted files returned file_paths, remove from storage in batches
  if (hardDelete && result?.file_paths && Array.isArray(result.file_paths)) {
    const pathsToRemove = result.file_paths.filter((p: string) => p)
    if (pathsToRemove.length > 0) {
      const storageStats = await batchDeleteFromStorage(serviceClient, pathsToRemove)
      if (storageStats.errors > 0) {
        console.error(`Bulk storage deletion: ${storageStats.errors} errors out of ${pathsToRemove.length} files`)
      }
    }
  }

  return jsonResponse(result, 200, req)
}

// =====================================================
// MAIN ROUTER
// =====================================================

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders(req) })
  }

  try {
    const url = new URL(req.url)
    const pathParts = url.pathname.split('/').filter(Boolean)
    // Expected: /media-files/{action}
    const action = pathParts[1]

    switch (action) {
      case 'upload':
        if (req.method !== 'POST') {
          return jsonResponse({ error: 'Method not allowed' }, 405, req)
        }
        return await handleUpload(req)

      case 'delete':
        if (req.method !== 'POST' && req.method !== 'DELETE') {
          return jsonResponse({ error: 'Method not allowed' }, 405, req)
        }
        return await handleDelete(req)

      case 'bulk-delete':
        if (req.method !== 'POST') {
          return jsonResponse({ error: 'Method not allowed' }, 405, req)
        }
        return await handleBulkDelete(req)

      default:
        return jsonResponse({ error: 'Unknown action. Use: upload, delete, bulk-delete' }, 404, req)
    }
  } catch (error) {
    console.error('Media files edge function error:', error)
    return jsonResponse(
      { error: 'Internal server error', details: (error as Error).message },
      500,
      req,
    )
  }
})
