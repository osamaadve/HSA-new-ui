import { NextResponse } from 'next/server'
import { createSupabaseServerClient } from '@/lib/supabase'
import { withManagerContext } from '@/lib/api/with-schema-context'

// GET /api/manager/media/folders — List folders (optionally by parent)
export const GET = withManagerContext(async (request, context) => {
  try {
    const supabase = await createSupabaseServerClient()
    const { searchParams } = new URL(request.url)
    const parentFolderId = searchParams.get('parent_folder_id') || null

    const { data, error } = await supabase.rpc('list_media_folders', {
      p_tenant_id: context.tenantId,
      p_parent_folder_id: parentFolderId,
    })

    if (error) {
      console.error('[Media Folders API] list error:', error)
      return NextResponse.json({ error: 'Failed to list folders' }, { status: 500 })
    }

    const result = data as { success: boolean; data?: unknown; error?: string }
    if (!result?.success) {
      return NextResponse.json({ error: result?.error || 'Failed to list folders' }, { status: 400 })
    }

    return NextResponse.json({ success: true, data: result.data })
  } catch (error) {
    console.error('[Media Folders API] GET error:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
})

// POST /api/manager/media/folders — Create folder
export const POST = withManagerContext(async (request, context) => {
  try {
    const supabase = await createSupabaseServerClient()
    const body = await request.json()

    if (!body.name) {
      return NextResponse.json({ error: 'Folder name is required' }, { status: 400 })
    }

    const { data, error } = await supabase.rpc('create_media_folder', {
      p_tenant_id: context.tenantId,
      p_data: {
        name: body.name,
        parent_folder_id: body.parent_folder_id || null,
        category_id: body.category_id || null,
        description: body.description || null,
        color: body.color || null,
      },
      p_user_id: context.userId,
    })

    if (error) {
      console.error('[Media Folders API] create error:', error)
      return NextResponse.json({ error: 'Failed to create folder' }, { status: 500 })
    }

    const result = data as { success: boolean; data?: unknown; error?: string }
    if (!result?.success) {
      return NextResponse.json({ error: result?.error || 'Failed to create folder' }, { status: 400 })
    }

    return NextResponse.json({ success: true, data: result.data }, { status: 201 })
  } catch (error) {
    console.error('[Media Folders API] POST error:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
})
