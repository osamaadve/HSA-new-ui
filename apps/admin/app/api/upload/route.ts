import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseServerClient } from '@/lib/supabase'
import { getAuthService } from '@/lib/auth'

const MAX_FILE_SIZE = 50 * 1024 * 1024 // 50MB
const ALLOWED_FILE_TYPES = [
  // Images
  'image/jpeg', 'image/jpg', 'image/png', 'image/gif', 'image/webp', 'image/svg+xml',
  // Documents
  'application/pdf', 'text/plain', 'text/csv',
  'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-powerpoint', 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  // Archives
  'application/zip', 'application/x-rar-compressed', 'application/x-7z-compressed'
]

const VIRUS_SCAN_EXTENSIONS = ['.exe', '.bat', '.cmd', '.scr', '.pif', '.com']

// POST /api/upload - Upload file
export async function POST(request: NextRequest) {
  try {
    const supabase = createSupabaseServerClient()
    const authService = getAuthService()
    
    const { user } = await authService.getSession()
    if (!user) {
      return NextResponse.json(
        { error: 'Unauthorized' },
        { status: 401 }
      )
    }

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

    // File validation
    if (file.size > MAX_FILE_SIZE) {
      return NextResponse.json(
        { error: `File size exceeds maximum limit of ${MAX_FILE_SIZE / 1024 / 1024}MB` },
        { status: 400 }
      )
    }

    if (!ALLOWED_FILE_TYPES.includes(file.type)) {
      return NextResponse.json(
        { error: 'File type not allowed' },
        { status: 400 }
      )
    }

    // Security check - dangerous file extensions
    const fileExtension = file.name.toLowerCase().substring(file.name.lastIndexOf('.'))
    if (VIRUS_SCAN_EXTENSIONS.some(ext => fileExtension.endsWith(ext))) {
      return NextResponse.json(
        { error: 'File type not allowed for security reasons' },
        { status: 400 }
      )
    }

    // Validate ticket/message access if specified
    if (ticketId) {
      let accessQuery = supabase
        .from('tickets')
        .select('id, customer_id, assignee_id, team_id')
        .eq('id', ticketId)

      // Apply role-based access control
      if (user.role === 'customer') {
        accessQuery = accessQuery.eq('customer_id', user.id)
      } else if (user.role === 'support_agent') {
        accessQuery = accessQuery.or(`assignee_id.eq.${user.id},team_id.eq.${user.team_id}`)
      }

      const { data: ticket, error: ticketError } = await accessQuery.single()

      if (ticketError || !ticket) {
        return NextResponse.json(
          { error: 'Ticket not found or access denied' },
          { status: 403 }
        )
      }
    }

    // Generate unique file path
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-')
    const randomSuffix = Math.random().toString(36).substring(2, 8)
    const sanitizedFileName = file.name.replace(/[^a-zA-Z0-9.-]/g, '_')
    const filePath = `${user.id}/${timestamp}-${randomSuffix}-${sanitizedFileName}`

    // Upload to Supabase Storage
    const { data: uploadData, error: uploadError } = await supabase.storage
      .from(bucket)
      .upload(filePath, file, {
        cacheControl: '3600',
        upsert: false,
        metadata: {
          userId: user.id,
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

    // Create attachment record if related to ticket/message
    let attachmentRecord = null
    if (ticketId || messageId) {
      const { data: attachment, error: attachmentError } = await supabase
        .from('attachments')
        .insert({
          ticket_id: ticketId || null,
          message_id: messageId || null,
          file_name: file.name,
          file_type: file.type,
          file_size: file.size,
          storage_path: uploadData.path,
          download_url: urlData.publicUrl,
          uploaded_by: user.id,
          is_public: isPublic,
          virus_scanned: false, // Would be updated by virus scanning service
          virus_scan_result: null
        })
        .select()
        .single()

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
        uploaded_by: user.id,
        is_public: isPublic,
        created_at: new Date().toISOString()
      },
      message: 'File uploaded successfully'
    }

    return NextResponse.json(response, { status: 201 })

  } catch (error) {
    console.error('Upload API Error:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}

// GET /api/upload - List uploaded files
export async function GET(request: NextRequest) {
  try {
    const supabase = createSupabaseServerClient()
    const authService = getAuthService()
    
    const { user } = await authService.getSession()
    if (!user) {
      return NextResponse.json(
        { error: 'Unauthorized' },
        { status: 401 }
      )
    }

    const { searchParams } = new URL(request.url)
    const bucket = searchParams.get('bucket') || 'attachments'
    const ticketId = searchParams.get('ticket_id')
    const messageId = searchParams.get('message_id')
    const page = parseInt(searchParams.get('page') || '1')
    const limit = Math.min(parseInt(searchParams.get('limit') || '50'), 100)
    const offset = (page - 1) * limit

    // Build query for attachments
    let query = supabase
      .from('attachments')
      .select(`
        id, file_name, file_type, file_size, download_url, is_public,
        virus_scanned, virus_scan_result, created_at,
        uploader:users!attachments_uploaded_by_fkey(id, name, email),
        ticket:tickets(id, title, customer_id, assignee_id, team_id),
        message:ticket_messages(id, ticket_id)
      `, { count: 'exact' })

    // Apply filters
    if (ticketId) {
      query = query.eq('ticket_id', ticketId)
    }
    if (messageId) {
      query = query.eq('message_id', messageId)
    }

    // Apply role-based access control
    if (user.role === 'customer') {
      query = query.eq('ticket.customer_id', user.id)
    } else if (user.role === 'support_agent') {
      query = query.or(`ticket.assignee_id.eq.${user.id},ticket.team_id.eq.${user.team_id}`)
    }

    // Apply pagination and sorting
    query = query
      .order('created_at', { ascending: false })
      .range(offset, offset + limit - 1)

    const { data: attachments, error, count } = await query

    if (error) {
      console.error('Database error:', error)
      return NextResponse.json(
        { error: 'Failed to fetch attachments' },
        { status: 500 }
      )
    }

    const hasMore = count ? (offset + limit) < count : false

    return NextResponse.json({
      data: attachments,
      meta: {
        total: count || 0,
        page,
        limit,
        hasMore,
        totalPages: count ? Math.ceil(count / limit) : 0
      }
    })

  } catch (error) {
    console.error('API Error:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}

// DELETE /api/upload - Delete uploaded file
export async function DELETE(request: NextRequest) {
  try {
    const supabase = createSupabaseServerClient()
    const authService = getAuthService()
    
    const { user } = await authService.getSession()
    if (!user) {
      return NextResponse.json(
        { error: 'Unauthorized' },
        { status: 401 }
      )
    }

    const body = await request.json()
    const { attachment_id, storage_path, bucket = 'attachments' } = body

    if (!attachment_id && !storage_path) {
      return NextResponse.json(
        { error: 'attachment_id or storage_path is required' },
        { status: 400 }
      )
    }

    let attachmentToDelete = null

    if (attachment_id) {
      // Get attachment record and verify permissions
      let query = supabase
        .from('attachments')
        .select(`
          id, storage_path, uploaded_by,
          ticket:tickets(id, customer_id, assignee_id, team_id)
        `)
        .eq('id', attachment_id)

      // Apply role-based access control
      if (user.role === 'customer') {
        query = query.eq('ticket.customer_id', user.id)
      } else if (user.role === 'support_agent') {
        query = query.or(`uploaded_by.eq.${user.id},ticket.assignee_id.eq.${user.id},ticket.team_id.eq.${user.team_id}`)
      }

      const { data: attachment, error: attachmentError } = await query.single()

      if (attachmentError || !attachment) {
        return NextResponse.json(
          { error: 'Attachment not found or access denied' },
          { status: 404 }
        )
      }

      attachmentToDelete = attachment
    }

    const pathToDelete = attachmentToDelete?.storage_path || storage_path

    // Delete from storage
    const { error: storageError } = await supabase.storage
      .from(bucket)
      .remove([pathToDelete])

    if (storageError) {
      console.error('Storage deletion error:', storageError)
      return NextResponse.json(
        { error: 'Failed to delete file from storage' },
        { status: 500 }
      )
    }

    // Delete attachment record if exists
    if (attachment_id) {
      const { error: recordError } = await supabase
        .from('attachments')
        .delete()
        .eq('id', attachment_id)

      if (recordError) {
        console.error('Record deletion error:', recordError)
        // File is already deleted from storage, so don't fail here
      }
    }

    return NextResponse.json({
      message: 'File deleted successfully'
    })

  } catch (error) {
    console.error('Delete API Error:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}
