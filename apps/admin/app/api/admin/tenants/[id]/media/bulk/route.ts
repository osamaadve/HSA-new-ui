import { NextResponse } from 'next/server'
import { withSystemAdminContext, getRouteId } from '@/lib/api/with-schema-context'
import { withPermissionCheck } from '@/lib/auth/api-permission-guard'
import { edgeUploadServiceRole, edgeBulkDeleteServiceRole } from '@/lib/media/edge-functions'

// POST /api/admin/tenants/[id]/media/bulk — Bulk upload multiple files
// Requires: tenant_settings.media permission
export const POST = withPermissionCheck(
  'tenant_settings.media',
  withSystemAdminContext(async (request, context, params) => {
  try {
    const tenantId = getRouteId(params)

    if (!tenantId) {
      return NextResponse.json({ error: 'Tenant ID is required' }, { status: 400 })
    }

    const formData = await request.formData()
    const files = formData.getAll('files') as File[]

    if (!files || files.length === 0) {
      return NextResponse.json({ error: 'No files provided' }, { status: 400 })
    }

    const categorySlug = formData.get('category_slug') as string | null
    const categoryId = formData.get('category_id') as string | null
    const folderId = formData.get('folder_id') as string | null

    const results: { success: unknown[]; failed: { file: string; error: string }[] } = {
      success: [],
      failed: [],
    }

    // Upload each file via the media-files edge function (handles quota, validation, Storage+DB atomically)
    for (const file of files) {
      const edgeResult = await edgeUploadServiceRole({
        tenantId,
        userId: context.userId,
        file,
        categoryId,
        categorySlug,
        folderId,
      })

      if (!edgeResult.ok) {
        const errData = edgeResult.data as Record<string, unknown>
        results.failed.push({ file: file.name, error: (errData.error as string) || 'Upload failed' })
        continue
      }

      const resData = edgeResult.data as { success?: boolean; data?: unknown }
      results.success.push(resData.data ?? resData)
    }

    return NextResponse.json({
      uploaded: results.success.length,
      failed: results.failed.length,
      data: results.success,
      errors: results.failed,
    }, { status: results.success.length > 0 ? 201 : 400 })
  } catch (error) {
    console.error('[Admin Media Bulk API] POST error:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}))

// DELETE /api/admin/tenants/[id]/media/bulk — Bulk delete media files
// Requires: tenant_settings.media_delete permission
export const DELETE = withPermissionCheck(
  'tenant_settings.media_delete',
  withSystemAdminContext(async (request, context, params) => {
  try {
    const tenantId = getRouteId(params)

    if (!tenantId) {
      return NextResponse.json({ error: 'Tenant ID is required' }, { status: 400 })
    }

    const body = await request.json()
    const { media_ids, hard_delete = false } = body as {
      media_ids: string[]
      hard_delete?: boolean
    }

    if (!media_ids || !Array.isArray(media_ids) || media_ids.length === 0) {
      return NextResponse.json({ error: 'media_ids array is required' }, { status: 400 })
    }

    // Delegate to media-files edge function (handles DB + Storage atomically)
    const edgeResult = await edgeBulkDeleteServiceRole({
      tenantId,
      mediaIds: media_ids,
      hardDelete: hard_delete,
    })

    if (!edgeResult.ok) {
      const errData = edgeResult.data as Record<string, unknown>
      console.error('[Admin Media Bulk API] edge bulk-delete error:', errData)
      return NextResponse.json(
        { error: errData.error || 'Failed to delete media files' },
        { status: edgeResult.status }
      )
    }

    const result = edgeResult.data as Record<string, unknown>
    return NextResponse.json({
      deleted: result.deleted,
      skipped: result.skipped,
    })
  } catch (error) {
    console.error('[Admin Media Bulk API] DELETE error:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}))
