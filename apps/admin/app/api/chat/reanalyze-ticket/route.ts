import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseAdminClient } from '@/lib/supabase'
import { withSchemaContext } from '@/lib/api/with-schema-context'

// =====================================================
// Reanalyze Ticket API
// POST /api/chat/reanalyze-ticket - Reanalyze modified ticket subject/description
// to suggest appropriate category and priority
// =====================================================

interface ReanalyzeRequest {
  subject: string
  description: string
  session_id?: string
}

interface Category {
  id: string
  name: string
  description: string
  subcategories: Subcategory[]
}

interface Subcategory {
  id: string
  name: string
  description: string
  default_priority_id: string | null
  default_priority_name: string | null
  default_priority_level: number | null
}

interface ReanalyzedSuggestion {
  category_id: string
  category_name: string
  subcategory_id: string
  subcategory_name: string
  priority_id: string | null
  priority_name: string | null
  confidence: number
  reasoning: string
}

export const POST = withSchemaContext(async (request: NextRequest, context) => {
  const supabase = createSupabaseAdminClient()

  if (!context.tenantId) {
    return NextResponse.json(
      { error: 'Tenant context required' },
      { status: 400 }
    )
  }

  const { subject, description, session_id }: ReanalyzeRequest = await request.json()

  if (!subject?.trim() || !description?.trim()) {
    return NextResponse.json(
      { error: 'Subject and description are required' },
      { status: 400 }
    )
  }

  try {
    // 1. Get categories from database
    const { data: categories, error: catError } = await supabase.rpc('get_categories_for_ai_context', {
      p_tenant_id: context.tenantId,
    })

    if (catError) {
      console.error('Error fetching categories:', catError)
      return NextResponse.json(
        { error: 'Failed to fetch categories' },
        { status: 500 }
      )
    }

    if (!categories || categories.length === 0) {
      return NextResponse.json(
        { error: 'No categories configured for this tenant' },
        { status: 400 }
      )
    }

    // 2. Build category list for AI analysis
    const categoryList = (categories as Category[]).flatMap(cat =>
      cat.subcategories.map(sub => ({
        category_id: cat.id,
        category_name: cat.name,
        subcategory_id: sub.id,
        subcategory_name: sub.name,
        description: sub.description,
        priority_id: sub.default_priority_id,
        priority_name: sub.default_priority_name
      }))
    )

    // 3. Call Gemini API for reanalysis
    const GEMINI_API_KEY = process.env.GEMINI_API_KEY
    if (!GEMINI_API_KEY) {
      console.error('GEMINI_API_KEY not configured')
      return NextResponse.json(
        { error: 'AI service not configured' },
        { status: 500 }
      )
    }

    const analysisPrompt = `You are a support ticket categorization assistant. Analyze the following ticket subject and description and determine the most appropriate category and priority.

=== AVAILABLE CATEGORIES ===
${JSON.stringify(categoryList, null, 2)}

=== TICKET TO ANALYZE ===
Subject: ${subject}
Description: ${description}

=== INSTRUCTIONS ===
1. Choose the MOST specific and appropriate subcategory for this ticket
2. Consider the problem type, urgency indicators, and context
3. Match to a subcategory that best fits the issue described
4. Use the default priority of the subcategory unless the description indicates higher urgency

=== OUTPUT FORMAT ===
Respond with ONLY a valid JSON object (no markdown, no code blocks):
{
  "category_id": "uuid-of-parent-category",
  "category_name": "Name of parent category",
  "subcategory_id": "uuid-of-best-matching-subcategory",
  "subcategory_name": "Name of subcategory",
  "priority_id": "uuid-or-null",
  "priority_name": "priority-name-or-null",
  "confidence": 0.0-1.0,
  "reasoning": "Brief explanation of why this category was chosen"
}`

    const geminiResponse = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${GEMINI_API_KEY}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: analysisPrompt }] }],
          generationConfig: {
            temperature: 0.2, // Low temperature for consistent output
            maxOutputTokens: 500,
          },
        }),
      }
    )

    if (!geminiResponse.ok) {
      const errorText = await geminiResponse.text()
      console.error('Gemini API error:', errorText)
      return NextResponse.json(
        { error: 'AI analysis failed' },
        { status: 500 }
      )
    }

    const geminiData = await geminiResponse.json()
    const responseText = geminiData.candidates?.[0]?.content?.parts?.[0]?.text

    if (!responseText) {
      return NextResponse.json(
        { error: 'AI returned empty response' },
        { status: 500 }
      )
    }

    // 4. Parse AI response
    let suggestion: ReanalyzedSuggestion
    try {
      // Handle potential markdown code blocks
      let jsonStr = responseText.trim()
      const jsonMatch = jsonStr.match(/```(?:json)?\s*([\s\S]*?)```/)
      if (jsonMatch) {
        jsonStr = jsonMatch[1]
      }
      suggestion = JSON.parse(jsonStr.trim())
    } catch (parseError) {
      console.error('Failed to parse AI response:', responseText)
      return NextResponse.json(
        { error: 'Failed to parse AI response' },
        { status: 500 }
      )
    }

    // 5. Validate that the suggested category exists
    const validCategory = categoryList.find(
      c => c.subcategory_id === suggestion.subcategory_id
    )

    if (!validCategory) {
      // Fallback to first category if AI returned invalid ID
      console.warn('AI returned invalid category ID, using first category')
      const fallback = categoryList[0]
      suggestion = {
        category_id: fallback.category_id,
        category_name: fallback.category_name,
        subcategory_id: fallback.subcategory_id,
        subcategory_name: fallback.subcategory_name,
        priority_id: fallback.priority_id,
        priority_name: fallback.priority_name,
        confidence: 0.5,
        reasoning: 'Default category assigned (AI suggestion was invalid)'
      }
    }

    // 6. Return reanalyzed suggestion
    return NextResponse.json({
      success: true,
      suggestion: {
        ...suggestion,
        subject,
        description,
      }
    })

  } catch (error: unknown) {
    console.error('Reanalyze ticket error:', error)
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Failed to reanalyze ticket' },
      { status: 500 }
    )
  }
}, {
  requireContext: true,
  validate: false,
  allowedRoles: ['system_admin', 'support_manager', 'support_agent', 'customer'],
})
