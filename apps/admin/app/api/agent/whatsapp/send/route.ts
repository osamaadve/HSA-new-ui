import { NextRequest, NextResponse } from "next/server"
import { createSupabaseServerClient } from "@/lib/supabase"

/**
 * Agent WhatsApp Send Route
 * 
 * Allows agents to send WhatsApp messages to contacts from the admin panel.
 * Calls the whatsapp-send edge function.
 */

export async function POST(request: NextRequest) {
    try {
        // Get authenticated user
        const supabase = await createSupabaseServerClient()
        const { data: { user }, error: authError } = await supabase.auth.getUser()

        if (authError || !user) {
            return NextResponse.json(
                { success: false, error: "غير مصرح" },
                { status: 401 }
            )
        }

        // Parse request body
        const body = await request.json()
        const {
            tenant_id,
            contact_id,
            ticket_id,
            message,
            session_id,
        } = body

        // Validate required fields
        if (!tenant_id) {
            return NextResponse.json(
                { success: false, error: "tenant_id مطلوب" },
                { status: 400 }
            )
        }

        if (!contact_id && !body.phone_number) {
            return NextResponse.json(
                { success: false, error: "contact_id أو phone_number مطلوب" },
                { status: 400 }
            )
        }

        if (!message?.trim()) {
            return NextResponse.json(
                { success: false, error: "الرسالة مطلوبة" },
                { status: 400 }
            )
        }

        // Verify agent has permission for this ticket (if ticket_id provided)
        if (ticket_id) {
            const { data: ticket, error: ticketError } = await supabase
                .from("tickets")
                .select("assigned_to, requester_id")
                .eq("id", ticket_id)
                .single()

            if (ticketError) {
                console.error("Error fetching ticket:", ticketError)
                return NextResponse.json(
                    { success: false, error: "التذكرة غير موجودة" },
                    { status: 404 }
                )
            }

            // Get user role
            const { data: userData } = await supabase
                .from("users")
                .select("role")
                .eq("id", user.id)
                .single()

            // Check permission: must be assigned agent or manager
            const isAssigned = ticket.assigned_to === user.id
            const isManager = userData?.role === "manager"
            const isAdmin = userData?.role === "admin"

            if (!isAssigned && !isManager && !isAdmin) {
                return NextResponse.json(
                    { success: false, error: "غير مصرح بالرد على هذه التذكرة" },
                    { status: 403 }
                )
            }
        }

        // Get current session ID if not provided
        let currentSessionId = session_id
        if (!currentSessionId && contact_id) {
            const { data: sessionData } = await supabase
                .rpc("get_whatsapp_conversation", {
                    p_tenant_id: tenant_id,
                    p_contact_id: contact_id,
                    p_limit: 1
                })

            if (sessionData?.[0]) {
                currentSessionId = sessionData[0].session_id
            }
        }

        // Call the whatsapp-send edge function
        const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
        const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY

        if (!supabaseUrl || !supabaseAnonKey) {
            throw new Error("Supabase configuration missing")
        }

        const sendResponse = await fetch(
            `${supabaseUrl}/functions/v1/whatsapp-send`,
            {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    "Authorization": `Bearer ${supabaseAnonKey}`,
                },
                body: JSON.stringify({
                    tenant_id,
                    contact_id,
                    phone_number: body.phone_number,
                    message: message.trim(),
                    message_type: "text",
                    ticket_id,
                    agent_id: user.id,
                    session_id: currentSessionId,
                    store_message: true,
                }),
            }
        )

        const sendResult = await sendResponse.json()

        if (!sendResult.success) {
            return NextResponse.json(
                { success: false, error: sendResult.error || "فشل في إرسال الرسالة" },
                { status: 500 }
            )
        }

        return NextResponse.json({
            success: true,
            message_id: sendResult.message_id,
            queued: sendResult.queued,
        })

    } catch (error) {
        console.error("Agent WhatsApp send error:", error)
        return NextResponse.json(
            {
                success: false,
                error: error instanceof Error ? error.message : "خطأ داخلي"
            },
            { status: 500 }
        )
    }
}
