import { NextResponse } from "next/server"
import { createClient } from "@supabase/supabase-js"
import { withManagerContext } from "@/lib/api/with-schema-context"

/**
 * API Route: POST /api/contact-lists/import
 * 
 * Import contacts from CSV data into a contact list.
 * Expects JSON body with parsed CSV data (not raw file).
 */

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL!
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY!

interface ImportMember {
    phone_number?: string
    email?: string
    display_name?: string
    tags?: string[]
    custom_fields?: Record<string, unknown>
}

interface ImportRequest {
    tenant_id: string
    list_id: string
    members: ImportMember[]
    skip_duplicates?: boolean
}

export const POST = withManagerContext(async (request, context) => {
    try {
        const body: ImportRequest = await request.json()
        const { list_id, members } = body
        const tenant_id = context.tenantId

        if (!tenant_id) {
            return NextResponse.json(
                { error: "Missing tenant_id" },
                { status: 400 }
            )
        }

        if (!list_id) {
            return NextResponse.json(
                { error: "Missing list_id" },
                { status: 400 }
            )
        }

        if (!Array.isArray(members) || members.length === 0) {
            return NextResponse.json(
                { error: "members array is required and must not be empty" },
                { status: 400 }
            )
        }

        // Validate and normalize members
        const validMembers: ImportMember[] = []
        const invalidRows: { index: number; reason: string }[] = []

        members.forEach((member, index) => {
            // Normalize phone number
            let phoneNumber = member.phone_number?.toString().trim()
            if (phoneNumber) {
                // Remove common formatting
                phoneNumber = phoneNumber.replace(/[\s\-\(\)\.]/g, "")
                // Ensure starts with + or country code
                if (!phoneNumber.startsWith("+") && !phoneNumber.startsWith("00")) {
                    // Assume Saudi Arabia if no country code
                    if (phoneNumber.startsWith("0")) {
                        phoneNumber = "+966" + phoneNumber.substring(1)
                    } else if (phoneNumber.startsWith("5")) {
                        phoneNumber = "+966" + phoneNumber
                    }
                }
            }

            // Normalize email
            const email = member.email?.toString().trim().toLowerCase()

            // Validate at least one contact method
            if (!phoneNumber && !email) {
                invalidRows.push({ index, reason: "No phone number or email" })
                return
            }

            // Validate email format if provided
            if (email && !isValidEmail(email)) {
                invalidRows.push({ index, reason: "Invalid email format" })
                return
            }

            // Validate phone format if provided
            if (phoneNumber && !isValidPhone(phoneNumber)) {
                invalidRows.push({ index, reason: "Invalid phone format" })
                return
            }

            validMembers.push({
                phone_number: phoneNumber || undefined,
                email: email || undefined,
                display_name: member.display_name?.toString().trim() || undefined,
                tags: Array.isArray(member.tags) ? member.tags : [],
                custom_fields: member.custom_fields || {}
            })
        })

        if (validMembers.length === 0) {
            return NextResponse.json(
                { 
                    error: "No valid members to import",
                    invalid_rows: invalidRows
                },
                { status: 400 }
            )
        }

        const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY)

        // Add members using RPC
        const { data, error } = await supabase.rpc("add_list_members", {
            p_tenant_id: tenant_id,
            p_list_id: list_id,
            p_members: validMembers
        })

        if (error) {
            console.error("Error importing members:", error)
            return NextResponse.json(
                { error: error.message },
                { status: 500 }
            )
        }

        const result = data?.[0] || { added_count: 0, skipped_count: 0 }

        return NextResponse.json({
            success: true,
            total_rows: members.length,
            valid_rows: validMembers.length,
            added_count: result.added_count,
            skipped_count: result.skipped_count,
            invalid_rows: invalidRows,
            message: `Imported ${result.added_count} contacts, skipped ${result.skipped_count} duplicates, ${invalidRows.length} invalid rows`
        })
    } catch (error) {
        console.error("API error importing contacts:", error)
        return NextResponse.json(
            { error: error instanceof Error ? error.message : "Internal server error" },
            { status: 500 }
        )
    }
})

function isValidEmail(email: string): boolean {
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
    return emailRegex.test(email)
}

function isValidPhone(phone: string): boolean {
    // Allow + followed by 7-15 digits, or 00 followed by digits
    const phoneRegex = /^(\+|00)[1-9]\d{6,14}$/
    return phoneRegex.test(phone)
}
