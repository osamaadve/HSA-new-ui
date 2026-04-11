import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseAdminClient } from '@/lib/supabase'
import { withManagerContext } from '@/lib/api/with-schema-context'

// =====================================================
// Manager Knowledge Base Upload API
// POST /api/manager/knowledge/upload - Upload and ingest document
// =====================================================

export const POST = withManagerContext(async (request, context) => {
  try {
    const supabase = createSupabaseAdminClient()

    if (!context.tenantId || !context.userId) {
      return NextResponse.json(
        { error: 'Tenant and user context required' },
        { status: 400 }
      )
    }

    // Parse form data
    const formData = await request.formData()
    const file = formData.get('file') as File
    const title = formData.get('title') as string
    const category = formData.get('category') as string | null
    const tags = formData.get('tags') as string | null

    if (!file || !title) {
      return NextResponse.json(
        { error: 'File and title required' },
        { status: 400 }
      )
    }

    // Validate file type
    const allowedTypes = [
      'application/pdf',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'application/vnd.openxmlformats-officedocument.presentationml.presentation',
      'text/html',
      'text/plain',
      'text/markdown',
    ]
    
    if (!allowedTypes.includes(file.type)) {
      return NextResponse.json(
        { error: 'Invalid file type. Allowed: PDF, DOCX, PPTX, HTML, TXT, MD' },
        { status: 400 }
      )
    }

    // Upload to Storage
    const fileName = `${Date.now()}-${file.name.replace(/[^a-zA-Z0-9.-]/g, '_')}`
    const filePath = `tenant/${context.tenantId}/knowledge/${fileName}`

    const { error: uploadError } = await supabase.storage
      .from('knowledge')
      .upload(filePath, file)

    if (uploadError) {
      console.error('Storage upload error:', uploadError)
      return NextResponse.json(
        { error: `Upload failed: ${uploadError.message}` },
        { status: 500 }
      )
    }

    // Trigger ingestion via Edge Function
    const { data, error } = await supabase.functions.invoke('ingest-document', {
      body: {
        file_path: filePath,
        tenant_id: context.tenantId,
        article_title: title,
        category: category || undefined,
        tags: tags ? tags.split(',').map(t => t.trim()) : [],
        user_id: context.userId,
      },
    })

    if (error) {
      console.error('Ingestion error:', error)
      // Try to get the actual error message from the response
      let errorMessage = error.message
      try {
        if (error.context?.body) {
          const errorBody = await error.context.json()
          errorMessage = errorBody?.error || errorMessage
          console.error('Edge function error details:', errorBody)
        }
      } catch (e) {
        // Couldn't parse error body
      }
      return NextResponse.json(
        { error: `Ingestion failed: ${errorMessage}` },
        { status: 500 }
      )
    }

    return NextResponse.json({
      success: true,
      article_id: data.article_id,
      chunks_created: data.chunks_created,
      title: data.title,
    })

  } catch (error: unknown) {
    console.error('Upload API error:', error)
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Internal server error' },
      { status: 500 }
    )
  }
})
