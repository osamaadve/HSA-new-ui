import { NextResponse } from 'next/server'
import { createSupabaseAdminClient } from '@/lib/supabase'
import { withSystemAdminContext, getRouteId } from '@/lib/api/with-schema-context'
import {
  getFileType,
  getMaxFileSize,
  sanitizeFileName,
  buildStoragePath,
  STORAGE_BUCKET,
  ALL_ALLOWED_MIME_TYPES,
} from '@/lib/media/constants'
import { removeStorageFiles } from '@/lib/media/storage'

// POST /api/admin/tenants/[id]/media/bulk — Bulk upload multiple files
export const POST = withSystemAdminContext(async (request, context, params) => {
  try {
    const supabase = createSupabaseAdminClient()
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

    // Check total size quota
    const totalSize = files.reduce((sum, f) => sum + f.size, 0)
    const { data: quotaData, error: quotaError } = await supabase.rpc('check_tenant_media_quota', {
      p_tenant_id: tenantId,
      p_file_size: totalSize,
    })

    if (quotaError) {
      console.error('[Admin Media Bulk API] quota check error:', quotaError)
      return NextResponse.json({ error: 'Failed to check storage quota' }, { status: 500 })
    }

    const quota = Array.isArray(quotaData) ? quotaData[0] : quotaData
    if (quota && !quota.within_quota) {
      return NextResponse.json(
        {
          error: 'Storage quota exceeded',
          message: quota.message,
          remaining_bytes: quota.remaining_bytes,
        },
        { status: 429 }
      )
    }

    const results: { success: unknown[]; failed: { file: string; error: string }[] } = {
      success: [],
      failed: [],
    }

    for (const file of files) {
      // Validate MIME type
      if (!ALL_ALLOWED_MIME_TYPES.includes(file.type as typeof ALL_ALLOWED_MIME_TYPES[number])) {
        results.failed.push({ file: file.name, error: `File type ${file.type} not allowed` })
        continue
      }

      // Validate per-type size limit
      const maxSize = getMaxFileSize(file.type)
      if (file.size > maxSize) {
        results.failed.push({
          file: file.name,
          error: `Size ${(file.size / 1024 / 1024).toFixed(1)}MB exceeds ${(maxSize / 1024 / 1024).toFixed(0)}MB limit`,
        })
        continue
      }

      const fileUuid = crypto.randomUUID()
      const sanitized = sanitizeFileName(file.name)
      const filePath = buildStoragePath(tenantId, categorySlug, folderId, fileUuid, sanitized)

      // Upload to storage
      const arrayBuffer = await file.arrayBuffer()
      const { error: uploadError } = await supabase.storage
        .from(STORAGE_BUCKET)
        .upload(filePath, arrayBuffer, { contentType: file.type, upsert: false })

      if (uploadError) {
        console.error('[Admin Media Bulk API] upload error for', file.name, uploadError)
        results.failed.push({ file: file.name, error: 'Storage upload failed' })
        continue
      }

      // Register in DB
      const fileType = getFileType(file.type)
      const { data, error } = await supabase.rpc('create_media_file', {
        p_tenant_id: tenantId,
        p_data: {
          file_name: `${fileUuid}-${sanitized}`,
          original_file_name: file.name,
          file_path: filePath,
          file_size: file.size,
          mime_type: file.type,
          file_type: fileType,
          source_type: 'upload',
          category_id: categoryId || null,
          folder_id: folderId || null,
          tags: [],
          is_public: false,
        },
        p_user_id: context.userId,
      })

      if (error) {
        console.error('[Admin Media Bulk API] create_media_file error for', file.name, error)
        await supabase.storage.from(STORAGE_BUCKET).remove([filePath])
        results.failed.push({ file: file.name, error: 'DB registration failed' })
        continue
      }

      const result = data as { success: boolean; data?: unknown; error?: string }
      if (!result?.success) {
        await supabase.storage.from(STORAGE_BUCKET).remove([filePath])
        results.failed.push({ file: file.name, error: result?.error || 'DB registration failed' })
        continue
      }

      results.success.push(result.data)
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
})

// DELETE /api/admin/tenants/[id]/media/bulk — Bulk delete media files
export const DELETE = withSystemAdminContext(async (request, context, params) => {
  try {
    const supabase = createSupabaseAdminClient()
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

    const { data, error } = await supabase.rpc('bulk_delete_media_files', {
      p_tenant_id: tenantId,
      p_media_ids: media_ids,
      p_hard_delete: hard_delete,
    })

    if (error) {
      console.error('[Admin Media Bulk API] bulk_delete error:', error)
      return NextResponse.json({ error: 'Failed to delete media files' }, { status: 500 })
    }

    const result = data as {
      success: boolean
      deleted?: number
      skipped?: number
      file_paths?: string[]
    }

    // Remove physical files for hard deletes
    if (hard_delete && result.file_paths && result.file_paths.length > 0) {
      const { removed, failed } = await removeStorageFiles(supabase, result.file_paths)
      if (failed.length > 0) {
        console.error('[Admin Media Bulk API] Failed to remove some physical files:', failed.length)
      }
      return NextResponse.json({
        deleted: result.deleted,
        skipped: result.skipped,
        storage_removed: removed,
        storage_failed: failed.length,
      })
    }

    return NextResponse.json({
      deleted: result.deleted,
      skipped: result.skipped,
    })
  } catch (error) {
    console.error('[Admin Media Bulk API] DELETE error:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
})
