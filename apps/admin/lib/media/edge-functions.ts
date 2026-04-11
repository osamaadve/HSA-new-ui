/**
 * Edge Function Invocation Helpers
 *
 * Provides typed wrappers around the media-files and media-purge
 * Supabase Edge Functions so that Next.js API routes can delegate
 * two-phase (Storage + DB) operations instead of duplicating logic.
 *
 * Two auth modes are supported:
 *   1. Service-role  — admin routes pass the service role key + x-tenant-id header.
 *   2. User JWT      — manager routes forward the user's session token.
 */

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL!
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY!

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface EdgeFunctionResult<T = Record<string, unknown>> {
  ok: boolean
  status: number
  data: T
}

interface UploadOptions {
  tenantId: string
  userId?: string
  file: File
  categoryId?: string | null
  categorySlug?: string | null
  folderId?: string | null
  metadata?: Record<string, unknown>
}

interface DeleteOptions {
  tenantId: string
  mediaId: string
  hardDelete?: boolean
}

interface BulkDeleteOptions {
  tenantId: string
  mediaIds: string[]
  hardDelete?: boolean
}

interface PurgeOptions {
  tenantId: string
  retentionDays?: number
}

// ---------------------------------------------------------------------------
// Internal helpers
// ---------------------------------------------------------------------------

/** Build Authorization + tenant headers for service-role calls */
function serviceRoleHeaders(tenantId: string, userId?: string): Record<string, string> {
  const headers: Record<string, string> = {
    Authorization: `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`,
    'x-tenant-id': tenantId,
  }
  if (userId) headers['x-user-id'] = userId
  return headers
}

/** Build Authorization header for user JWT calls */
function jwtHeaders(jwt: string): Record<string, string> {
  return {
    Authorization: `Bearer ${jwt}`,
  }
}

/** Generic fetch wrapper that returns a typed EdgeFunctionResult */
async function invokeEdgeFunction<T = Record<string, unknown>>(
  functionName: string,
  action: string,
  init: RequestInit,
): Promise<EdgeFunctionResult<T>> {
  const url = `${SUPABASE_URL}/functions/v1/${functionName}/${action}`
  const res = await fetch(url, init)

  let data: T
  try {
    data = (await res.json()) as T
  } catch {
    data = { error: 'Invalid response from edge function' } as unknown as T
  }

  return { ok: res.ok, status: res.status, data }
}

// ---------------------------------------------------------------------------
// Public API — Service-role (admin routes)
// ---------------------------------------------------------------------------

/**
 * Upload a file via the media-files edge function (service-role auth).
 * Used by admin routes that operate on any tenant.
 */
export async function edgeUploadServiceRole(opts: UploadOptions): Promise<EdgeFunctionResult> {
  const form = new FormData()
  form.append('file', opts.file)
  if (opts.categoryId) form.append('category_id', opts.categoryId)
  if (opts.categorySlug) form.append('category_slug', opts.categorySlug)
  if (opts.folderId) form.append('folder_id', opts.folderId)
  if (opts.metadata) form.append('metadata', JSON.stringify(opts.metadata))

  return invokeEdgeFunction('media-files', 'upload', {
    method: 'POST',
    headers: serviceRoleHeaders(opts.tenantId, opts.userId),
    body: form,
  })
}

/**
 * Delete a single media file via the media-files edge function (service-role auth).
 */
export async function edgeDeleteServiceRole(opts: DeleteOptions): Promise<EdgeFunctionResult> {
  return invokeEdgeFunction('media-files', 'delete', {
    method: 'POST',
    headers: {
      ...serviceRoleHeaders(opts.tenantId),
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      media_id: opts.mediaId,
      hard_delete: opts.hardDelete ?? false,
    }),
  })
}

/**
 * Bulk-delete media files via the media-files edge function (service-role auth).
 */
export async function edgeBulkDeleteServiceRole(opts: BulkDeleteOptions): Promise<EdgeFunctionResult> {
  return invokeEdgeFunction('media-files', 'bulk-delete', {
    method: 'POST',
    headers: {
      ...serviceRoleHeaders(opts.tenantId),
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      media_ids: opts.mediaIds,
      hard_delete: opts.hardDelete ?? false,
    }),
  })
}

/**
 * Purge trashed media via the media-purge edge function (service-role auth).
 */
export async function edgePurgeServiceRole(opts: PurgeOptions): Promise<EdgeFunctionResult> {
  return invokeEdgeFunction('media-purge', '', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      tenant_id: opts.tenantId,
      retention_days: opts.retentionDays ?? 0,
    }),
  })
}

// ---------------------------------------------------------------------------
// Public API — User JWT (manager routes)
// ---------------------------------------------------------------------------

/**
 * Upload a file via the media-files edge function (JWT auth).
 * The edge function resolves the tenant from user_tenant_mapping.
 */
export async function edgeUploadJWT(
  jwt: string,
  file: File,
  opts?: {
    categoryId?: string | null
    categorySlug?: string | null
    folderId?: string | null
    metadata?: Record<string, unknown>
  },
): Promise<EdgeFunctionResult> {
  const form = new FormData()
  form.append('file', file)
  if (opts?.categoryId) form.append('category_id', opts.categoryId)
  if (opts?.categorySlug) form.append('category_slug', opts.categorySlug)
  if (opts?.folderId) form.append('folder_id', opts.folderId)
  if (opts?.metadata) form.append('metadata', JSON.stringify(opts.metadata))

  return invokeEdgeFunction('media-files', 'upload', {
    method: 'POST',
    headers: jwtHeaders(jwt),
    body: form,
  })
}

/**
 * Delete a single media file via the media-files edge function (JWT auth).
 */
export async function edgeDeleteJWT(
  jwt: string,
  mediaId: string,
  hardDelete = false,
): Promise<EdgeFunctionResult> {
  return invokeEdgeFunction('media-files', 'delete', {
    method: 'POST',
    headers: { ...jwtHeaders(jwt), 'Content-Type': 'application/json' },
    body: JSON.stringify({ media_id: mediaId, hard_delete: hardDelete }),
  })
}

/**
 * Bulk-delete media files via the media-files edge function (JWT auth).
 */
export async function edgeBulkDeleteJWT(
  jwt: string,
  mediaIds: string[],
  hardDelete = false,
): Promise<EdgeFunctionResult> {
  return invokeEdgeFunction('media-files', 'bulk-delete', {
    method: 'POST',
    headers: { ...jwtHeaders(jwt), 'Content-Type': 'application/json' },
    body: JSON.stringify({ media_ids: mediaIds, hard_delete: hardDelete }),
  })
}
