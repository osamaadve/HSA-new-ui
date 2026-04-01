import { NextResponse } from 'next/server'
import { createSupabaseServerClient } from '@/lib/supabase'
import { withAuthenticatedContext } from '@/lib/api/with-schema-context'
import {
  sanitizeFileName,
  buildStoragePath,
  STORAGE_BUCKET,
  MEDIA_SIZE_LIMITS,
  MEDIA_MIME_TYPES,
} from '@/lib/media/constants'

const AVATAR_MAX_SIZE = MEDIA_SIZE_LIMITS.image
const AVATAR_ALLOWED_TYPES = MEDIA_MIME_TYPES.image

// POST /api/customer/avatar — Upload customer avatar
export const POST = withAuthenticatedContext(async (request, context) => {
  try {
    const supabase = await createSupabaseServerClient()
    const formData = await request.formData()
    const file = formData.get('file') as File | null

    if (!file) {
      return NextResponse.json({ error: 'No file provided' }, { status: 400 })
    }

    if (!AVATAR_ALLOWED_TYPES.includes(file.type as typeof AVATAR_ALLOWED_TYPES[number])) {
      return NextResponse.json(
        { error: `File type ${file.type} is not allowed for avatars` },
        { status: 400 }
      )
    }

    if (file.size > AVATAR_MAX_SIZE) {
      return NextResponse.json(
        { error: `File size exceeds ${AVATAR_MAX_SIZE / 1024 / 1024}MB limit` },
        { status: 400 }
      )
    }

    // Check quota
    const { data: quotaData, error: quotaError } = await supabase.rpc('check_tenant_media_quota', {
      p_tenant_id: context.tenantId,
      p_file_size: file.size,
    })

    if (quotaError) {
      console.error('[Avatar API] quota check error:', quotaError)
      return NextResponse.json({ error: 'Failed to check storage quota' }, { status: 500 })
    }

    const quota = Array.isArray(quotaData) ? quotaData[0] : quotaData
    if (quota && !quota.within_quota) {
      return NextResponse.json(
        { error: 'Storage quota exceeded', message: quota.message },
        { status: 429 }
      )
    }

    // Upload
    const fileUuid = crypto.randomUUID()
    const sanitized = sanitizeFileName(file.name)
    const filePath = buildStoragePath(context.tenantId, 'user_avatars', null, fileUuid, sanitized)

    const arrayBuffer = await file.arrayBuffer()
    const { error: uploadError } = await supabase.storage
      .from(STORAGE_BUCKET)
      .upload(filePath, arrayBuffer, { contentType: file.type, upsert: false })

    if (uploadError) {
      console.error('[Avatar API] upload error:', uploadError)
      return NextResponse.json({ error: 'Failed to upload avatar' }, { status: 500 })
    }

    // Register in DB
    const { data, error } = await supabase.rpc('create_media_file', {
      p_tenant_id: context.tenantId,
      p_data: {
        file_name: `${fileUuid}-${sanitized}`,
        original_file_name: file.name,
        file_path: filePath,
        file_size: file.size,
        mime_type: file.type,
        file_type: 'image',
        source_type: 'upload',
        tags: ['avatar'],
        is_public: true,
      },
      p_user_id: context.userId,
    })

    if (error) {
      console.error('[Avatar API] create_media_file error:', error)
      await supabase.storage.from(STORAGE_BUCKET).remove([filePath])
      return NextResponse.json({ error: 'Failed to register avatar' }, { status: 500 })
    }

    const result = data as { success: boolean; data?: { id: string }; error?: string }
    if (!result?.success || !result.data) {
      await supabase.storage.from(STORAGE_BUCKET).remove([filePath])
      return NextResponse.json({ error: result?.error || 'Failed to register avatar' }, { status: 400 })
    }

    // Update user's avatar_media_id
    await supabase.rpc('update_tenant_user', {
      p_tenant_id: context.tenantId,
      p_user_id: context.userId,
      p_updates: { avatar_media_id: result.data.id },
      p_updater_id: context.userId,
    })

    // Get public URL
    const { data: urlData } = supabase.storage.from(STORAGE_BUCKET).getPublicUrl(filePath)

    return NextResponse.json(
      {
        data: result.data,
        public_url: urlData.publicUrl,
      },
      { status: 201 }
    )
  } catch (error) {
    console.error('[Avatar API] POST error:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
})
