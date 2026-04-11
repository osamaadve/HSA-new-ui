import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseAdminClient } from '@/lib/supabase'
import { withSystemAdminContext, getRouteId } from '@/lib/api/with-schema-context'
import { withPermissionCheck } from '@/lib/auth/api-permission-guard'
import { assetUploadSchema } from '@/lib/validations/landing-page'
import { z } from 'zod'

const ALLOWED_MIME_TYPES = [
    'image/jpeg',
    'image/png',
    'image/webp',
    'image/svg+xml'
]

const MAX_FILE_SIZE = 5 * 1024 * 1024 // 5MB
const MAX_ASSETS_PER_TENANT = 50

/**
 * POST /api/admin/tenants/[id]/landing-page/assets/upload
 * Upload asset to Supabase Storage
 * Requires: tenant_settings.landing_pages permission
 */
export const POST = withPermissionCheck(
  'tenant_settings.landing_pages',
  withSystemAdminContext(
    async (request: NextRequest, context, routeParams) => {
        const tenantId = getRouteId(routeParams)
        const supabase = createSupabaseAdminClient()

        try {
            const formData = await request.formData()
            const file = formData.get('file') as File
            const assetType = formData.get('asset_type') as string
            const usageContext = formData.get('usage_context') as string | null

            if (!file) {
                return NextResponse.json(
                    { error: 'No file provided' },
                    { status: 400 }
                )
            }

            // Validate file type
            if (!ALLOWED_MIME_TYPES.includes(file.type)) {
                return NextResponse.json(
                    { error: 'Invalid file type. Allowed: JPEG, PNG, WebP, SVG' },
                    { status: 400 }
                )
            }

            // Validate file size
            if (file.size > MAX_FILE_SIZE) {
                return NextResponse.json(
                    { error: 'File too large. Maximum size: 5MB' },
                    { status: 400 }
                )
            }

            // Validate asset type
            try {
                assetUploadSchema.parse({ asset_type: assetType, usage_context: usageContext })
            } catch (validationError) {
                if (validationError instanceof z.ZodError) {
                    return NextResponse.json(
                        { error: 'Invalid asset type or usage context', details: validationError.errors },
                        { status: 400 }
                    )
                }
            }

            // Check storage quota
            const { count } = await supabase
                .from('landing_page_assets')
                .select('*', { count: 'exact', head: true })
                .eq('tenant_id', tenantId)

            if (count && count >= MAX_ASSETS_PER_TENANT) {
                return NextResponse.json(
                    { error: `Storage quota exceeded. Maximum ${MAX_ASSETS_PER_TENANT} assets allowed.` },
                    { status: 429 }
                )
            }

            // Upload to Supabase Storage
            const fileName = `${Date.now()}-${file.name.replace(/[^a-zA-Z0-9.-]/g, '_')}`
            const storagePath = `${tenantId}/${assetType}/${fileName}`

            const { error: uploadError } = await supabase.storage
                .from('landing-page-assets')
                .upload(storagePath, file, {
                    contentType: file.type,
                    upsert: false
                })

            if (uploadError) {
                console.error('Storage upload error:', uploadError)
                return NextResponse.json(
                    { error: 'Failed to upload file to storage' },
                    { status: 500 }
                )
            }

            // Get public URL
            const { data: { publicUrl } } = supabase.storage
                .from('landing-page-assets')
                .getPublicUrl(storagePath)

            // Track in database
            const { data: asset, error: dbError } = await supabase
                .from('landing_page_assets')
                .insert({
                    tenant_id: tenantId,
                    asset_type: assetType,
                    file_name: file.name,
                    file_path: storagePath,
                    file_size: file.size,
                    mime_type: file.type,
                    usage_context: usageContext,
                    uploaded_by: context.userId
                })
                .select()
                .single()

            if (dbError) {
                // Rollback storage upload
                await supabase.storage
                    .from('landing-page-assets')
                    .remove([storagePath])

                console.error('Database insert error:', dbError)
                return NextResponse.json(
                    { error: 'Failed to save asset metadata' },
                    { status: 500 }
                )
            }

            return NextResponse.json({
                asset,
                publicUrl
            })
        } catch (error) {
            console.error('Upload error:', error)
            return NextResponse.json(
                { error: 'Internal server error' },
                { status: 500 }
            )
        }
    }
  ),
  { logAccess: true }
)
