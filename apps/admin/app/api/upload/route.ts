import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseServerClient } from '@/lib/supabase'
import { withAuthenticatedContext } from '@/lib/api/with-schema-context'
import { validateUpload, getMaxFileSize, ALLOWED_FILE_TYPES } from '@/lib/security/file-upload'

// Using imported file validation from lib/security/file-upload.ts

// POST /api/upload - Upload file with security validation
export const POST = withAuthenticatedContext(async (request, context) => {
  try {
    const supabase = await createSupabaseServerClient()
    // User automatically authenticated by wrapper

    const formData = await request.formData()
    const file = formData.get('file') as File
    const bucket = formData.get('bucket') as string || 'attachments'
    const ticketId = formData.get('ticket_id') as string
    const messageId = formData.get('message_id') as string
    const isPublic = formData.get('is_public') === 'true'

    if (!file) {
      return NextResponse.json(
        { error: 'No file provided' },
        { status: 400 }
      )
    }

    // ✅ SECURITY: Comprehensive file validation
    const allowedTypes = [
      ...ALLOWED_FILE_TYPES.images,
      ...ALLOWED_FILE_TYPES.documents,
      ...ALLOWED_FILE_TYPES.archives
    ]
    
    const maxSize = getMaxFileSize(file.type)
    
    const validation = await validateUpload(file, {
      allowedTypes,
      maxSize,
      scanContent: true // Scan for malicious content
    })

    if (!validation.valid) {
      return NextResponse.json(
        { 
          error: 'File validation failed',
          details: validation.errors,
          warnings: validation.warnings
        },
        { status: 400 }
      )
    }

    // Validate ticket/message access if specified
    if (ticketId) {
      let accessQuery = supabase
        .from('tickets')
        .select('id, requester_id, assignee_id, team_id')
        .eq('id', ticketId)

      // Apply role-based access control
      if (context.userRole === 'customer') {
        accessQuery = accessQuery.eq('requester_id', context.userId)
      } else if (context.userRole === 'support_agent') {
        accessQuery = accessQuery.or(`assignee_id.eq.${context.userId},team_id.in.(SELECT id FROM teams WHERE tenant_id='${context.tenantId})')`)
      }

      const { data: ticket, error: ticketError } = await accessQuery.single()

      if (ticketError || !ticket) {
        return NextResponse.json(
          { error: 'Ticket not found or access denied' },
          { status: 403 }
        )
      }
    }

    // ✅ SECURITY: Use secure filename
    const filePath = `${context.userId}/${validation.secureFilename}`

    // Upload to Supabase Storage
    const { data: uploadData, error: uploadError } = await supabase.storage
      .from(bucket)
      .upload(filePath, file, {
        cacheControl: '3600',
        upsert: false,
        metadata: {
          userId: context.userId,
          originalName: file.name,
          mimeType: file.type,
          ticketId: ticketId || '',
          messageId: messageId || ''
        }
      })

    if (uploadError) {
      console.error('Storage upload error:', uploadError)
      return NextResponse.json(
        { error: 'Failed to upload file' },
        { status: 500 }
      )
    }

    // Get public URL
    const { data: urlData } = supabase.storage
      .from(bucket)
      .getPublicUrl(uploadData.path)

    // Create attachment record using RPC
    let attachmentRecord = null
    if (ticketId || messageId) {
      const { data: attachment, error: attachmentError } = await supabase.rpc('create_attachment', {
        p_tenant_id: context.tenantId,
        p_attachment_data: {
          filename: validation.secureFilename,
          original_filename: file.name,
          file_size: file.size,
          mime_type: file.type,
          storage_path: uploadData.path,
          ticket_id: ticketId || null,
          message_id: messageId || null,
          is_public: isPublic
        },
        p_user_id: context.userId
      })

      if (attachmentError) {
        // Clean up uploaded file if database insert fails
        await supabase.storage.from(bucket).remove([uploadData.path])
        console.error('Attachment record error:', attachmentError)
        return NextResponse.json(
          { error: 'Failed to create attachment record' },
          { status: 500 }
        )
      }

      attachmentRecord = attachment
    }

    // Trigger virus scan in background (if available)
    try {
      // This would integrate with your virus scanning service
      // For example: ClamAV, VirusTotal API, etc.
      // await triggerVirusScan(uploadData.path, attachmentRecord?.id)
    } catch (scanError) {
      console.warn('Virus scan trigger failed:', scanError)
    }

    const response = {
      data: {
        id: attachmentRecord?.id,
        file_name: file.name,
        file_type: file.type,
        file_size: file.size,
        storage_path: uploadData.path,
        download_url: urlData.publicUrl,
        uploaded_by: context.userId,
        is_public: isPublic,
        created_at: new Date().toISOString()
      },
      message: 'File uploaded successfully'
    }

    return NextResponse.json(response, { status: 201 })

  } catch (error) {
    console.error('Upload error:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
})

// GET /api/upload - List uploaded files
export const GET = withAuthenticatedContext(async (request, context) => {
  try {
    const supabase = await createSupabaseServerClient()

    const { searchParams } = new URL(request.url)
    const ticketId = searchParams.get('ticket_id')
    const messageId = searchParams.get('message_id')
    const page = parseInt(searchParams.get('page') || '1')
    const limit = Math.min(parseInt(searchParams.get('limit') || '50'), 100)
    const sortBy = searchParams.get('sortBy') || 'created_at'
    const sortOrder = searchParams.get('sortOrder') || 'desc'

    // Call RPC function with role-based filtering
    const { data, error } = await supabase.rpc('list_attachments', {
      p_tenant_id: context.tenantId,
      p_user_id: context.userId,
      p_user_role: context.userRole,
      p_filters: {
        ticket_id: ticketId || null,
        message_id: messageId || null,
        sortBy,
        sortOrder
      },
      p_pagination: {
        page,
        limit
      }
    })

    if (error) {
      console.error('Database error:', error)
      return NextResponse.json(
        { error: 'Failed to fetch attachments' },
        { status: 500 }
      )
    }

    const attachments = data || []
    const total = attachments.length > 0 ? attachments[0].total_count : 0
    const hasMore = (page * limit) < total

    return NextResponse.json({
      data: attachments.map(({ total_count, ...attachment }: { total_count: number; [key: string]: unknown }) => attachment),
      meta: {
        total,
        page,
        limit,
        hasMore,
        totalPages: Math.ceil(total / limit)
      }
    })

  } catch (error) {
    console.error('API Error:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
})

// DELETE /api/upload - Delete uploaded file
export const DELETE = withAuthenticatedContext(async (request, context) => {
  try {
    const supabase = await createSupabaseServerClient()

    const body = await request.json()
    const { attachment_id, bucket = 'attachments' } = body

    if (!attachment_id) {
      return NextResponse.json(
        { error: 'attachment_id is required' },
        { status: 400 }
      )
    }

    // Call RPC function to delete (includes permission check)
    const { data, error } = await supabase.rpc('delete_attachment', {
      p_tenant_id: context.tenantId,
      p_attachment_id: attachment_id,
      p_user_id: context.userId,
      p_user_role: context.userRole
    })

    if (error) {
      console.error('Database error:', error)
      if (error.message?.includes('not found')) {
        return NextResponse.json(
          { error: 'Attachment not found' },
          { status: 404 }
        )
      }
      if (error.message?.includes('Access denied')) {
        return NextResponse.json(
          { error: 'Access denied' },
          { status: 403 }
        )
      }
      return NextResponse.json(
        { error: 'Failed to delete attachment' },
        { status: 500 }
      )
    }

    // Delete from storage using path returned from RPC
    const storage_path = data.storage_path
    if (storage_path) {
      const { error: storageError } = await supabase.storage
        .from(bucket)
        .remove([storage_path])

      if (storageError) {
        console.warn('Storage deletion error (metadata already removed):', storageError)
      }
    }

    return NextResponse.json({ data })

  } catch (error) {
    console.error('Delete API Error:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
})
