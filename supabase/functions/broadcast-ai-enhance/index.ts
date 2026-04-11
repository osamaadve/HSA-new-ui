/**
 * Broadcast AI Enhance Edge Function
 * 
 * AI-powered marketing enhancements for broadcast campaigns.
 * Uses the same Gemini/Groq provider rotation as ai-chat-rag.
 * 
 * Supported actions:
 *   - enhance_message: Improve broadcast message copy (tone, CTA, platform-specific)
 *   - generate_product_message: Generate marketing message from product catalog data
 *   - generate_service_message: Generate marketing message from service catalog data
 *   - suggest_subject: Generate email subject line variations
 *   - suggest_name: Generate campaign name suggestions
 *   - analyze_audience: Analyze contact list and suggest send time/channel
 */

import { serve } from 'https://deno.land/std@0.208.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

// =====================================================
// CONFIGURATION
// =====================================================

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!

// Gemini API keys (same rotation as ai-chat-rag)
const GEMINI_API_KEYS = [
    Deno.env.get('GEMINI_API_KEY'),
    Deno.env.get('GEMINI_API_KEY_2'),
    Deno.env.get('GEMINI_API_KEY_3'),
    Deno.env.get('GEMINI_API_KEY_4'),
    Deno.env.get('GEMINI_API_KEY_5'),
].filter(Boolean) as string[]

// Groq API keys (free fallback)
const GROQ_API_KEYS = [
    Deno.env.get('GROQ_API_KEY'),
    Deno.env.get('GROQ_API_KEY_2'),
    Deno.env.get('GROQ_API_KEY_3'),
].filter(Boolean) as string[]

const PRIMARY_AI_PROVIDER = (Deno.env.get('PRIMARY_AI_PROVIDER') || 'gemini').toLowerCase()

// Key rotation state
const FAILED_KEYS = new Map<string, number>()
const KEY_COOLDOWN_MS = 5 * 60 * 1000
let currentGeminiIdx = 0
let currentGroqIdx = 0

function getNextGeminiKey(): string {
    const now = Date.now()
    for (let i = 0; i < GEMINI_API_KEYS.length; i++) {
        const idx = (currentGeminiIdx + i) % GEMINI_API_KEYS.length
        const key = GEMINI_API_KEYS[idx]
        const failed = FAILED_KEYS.get(key)
        if (failed && (now - failed) < KEY_COOLDOWN_MS) continue
        if (failed) FAILED_KEYS.delete(key)
        currentGeminiIdx = (idx + 1) % GEMINI_API_KEYS.length
        return key
    }
    return GEMINI_API_KEYS[0]
}

function getNextGroqKey(): string {
    const now = Date.now()
    for (let i = 0; i < GROQ_API_KEYS.length; i++) {
        const idx = (currentGroqIdx + i) % GROQ_API_KEYS.length
        const key = GROQ_API_KEYS[idx]
        const failed = FAILED_KEYS.get(key)
        if (failed && (now - failed) < KEY_COOLDOWN_MS) continue
        if (failed) FAILED_KEYS.delete(key)
        currentGroqIdx = (idx + 1) % GROQ_API_KEYS.length
        return key
    }
    return GROQ_API_KEYS[0]
}

// =====================================================
// CORS
// =====================================================

const corsHeaders = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

// =====================================================
// TYPES
// =====================================================

type EnhanceAction =
    | 'enhance_message'
    | 'generate_product_message'
    | 'generate_service_message'
    | 'suggest_subject'
    | 'suggest_name'
    | 'analyze_audience'

interface EnhanceRequest {
    tenant_id: string
    action: EnhanceAction

    // For enhance_message
    message_text?: string
    channels?: string[]
    tone?: 'professional' | 'friendly' | 'urgent' | 'promotional'
    language?: 'ar' | 'en' | 'bilingual'

    // For generate_product_message / generate_service_message
    products?: Array<{
        name_ar: string
        name_en?: string | null
        price?: number | null
        sale_price?: number | null
        currency?: string
        short_description_ar?: string | null
    }>
    services?: Array<{
        service_name_ar: string
        section_name_ar?: string
        fees_text?: string | null
        fees_amount?: number | null
        duration_text?: string | null
    }>
    promo_text?: string

    // For suggest_subject
    subject_context?: string

    // For suggest_name
    campaign_context?: string

    // For analyze_audience
    list_id?: string
    audience_stats?: {
        total: number
        by_platform: Record<string, number>
        window_open: number
        window_closed: number
    }
}

interface EnhanceResponse {
    success: boolean
    action: string
    result: {
        enhanced_text?: string
        variations?: string[]
        suggestions?: string[]
        insights?: string[]
        recommended_tone?: string
        estimated_engagement?: string
    }
    error?: string
}

// =====================================================
// AI CALL HELPERS
// =====================================================

async function callGemini(systemPrompt: string, userPrompt: string): Promise<string | null> {
    const apiKey = getNextGeminiKey()
    try {
        const response = await fetch(
            `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${apiKey}`,
            {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    contents: [{ role: 'user', parts: [{ text: `${systemPrompt}\n\n${userPrompt}` }] }],
                    generationConfig: {
                        temperature: 0.8,
                        maxOutputTokens: 2000,
                        topP: 0.9,
                    },
                }),
            }
        )

        if (!response.ok) {
            if (response.status === 429 || response.status === 401 || response.status === 403) {
                FAILED_KEYS.set(apiKey, Date.now())
            }
            console.error(`[BroadcastAI] Gemini error: ${response.status}`)
            return null
        }

        const data = await response.json()
        return data.candidates?.[0]?.content?.parts?.[0]?.text || null
    } catch (err) {
        console.error('[BroadcastAI] Gemini exception:', err)
        return null
    }
}

async function callGroq(systemPrompt: string, userPrompt: string): Promise<string | null> {
    if (GROQ_API_KEYS.length === 0) {
        console.warn('[BroadcastAI] No Groq API keys configured, skipping Groq')
        return null
    }
    const apiKey = getNextGroqKey()
    try {
        const response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${apiKey}`,
            },
            body: JSON.stringify({
                model: 'llama-3.3-70b-versatile',
                messages: [
                    { role: 'system', content: systemPrompt },
                    { role: 'user', content: userPrompt },
                ],
                temperature: 0.8,
                max_tokens: 2000,
            }),
        })

        if (!response.ok) {
            if (response.status === 429 || response.status === 401) {
                FAILED_KEYS.set(apiKey, Date.now())
            }
            console.error(`[BroadcastAI] Groq error: ${response.status}`)
            return null
        }

        const data = await response.json()
        return data.choices?.[0]?.message?.content || null
    } catch (err) {
        console.error('[BroadcastAI] Groq exception:', err)
        return null
    }
}

async function callAI(systemPrompt: string, userPrompt: string): Promise<string> {
    // Try primary provider first, then fallback
    const providers = PRIMARY_AI_PROVIDER === 'gemini'
        ? [callGemini, callGroq]
        : [callGroq, callGemini]

    for (const provider of providers) {
        const result = await provider(systemPrompt, userPrompt)
        if (result) return result
    }

    throw new Error('All AI providers failed')
}

// =====================================================
// MARKETING SYSTEM PROMPT
// =====================================================

const MARKETING_SYSTEM_PROMPT = `أنت خبير تسويق رقمي ومؤلف إعلانات محترف متخصص في التسويق عبر وسائل التواصل الاجتماعي والرسائل الجماعية.

قواعد عامة:
- اكتب باللغة العربية بشكل افتراضي ما لم يُطلب خلاف ذلك
- استخدم أسلوب تسويقي جذاب ومقنع
- أضف رموز تعبيرية مناسبة بشكل معتدل
- اجعل الرسائل قصيرة ومؤثرة للمنصات المحدودة (واتساب 1024 حرف، انستغرام 1000 حرف)
- أضف دعوة لاتخاذ إجراء (CTA) واضحة
- لا تضف علامات اقتباس حول النصوص المُنشأة
- أعد النتائج بتنسيق JSON فقط عند الطلب

إرشادات حسب المنصة:
- واتساب: رسائل قصيرة، رموز معتدلة، نص عادي فقط، *عريض* للعناوين
- ماسنجر: رسائل ودية، رموز متعددة، أسلوب محادثة
- انستغرام: رسائل قصيرة جداً، رموز كثيرة، أسلوب عصري
- تليجرام: يمكن استخدام Markdown، رسائل أطول مسموحة
- بريد إلكتروني: رسائل مفصلة، هيكلة واضحة، عنوان جذاب`

// =====================================================
// ACTION HANDLERS
// =====================================================

async function handleEnhanceMessage(req: EnhanceRequest): Promise<EnhanceResponse> {
    if (!req.message_text?.trim()) {
        return { success: false, action: 'enhance_message', result: {}, error: 'message_text is required' }
    }

    const channelList = (req.channels || ['whatsapp']).join(', ')
    const tone = req.tone || 'professional'
    const lang = req.language || 'ar'

    const userPrompt = `حسّن رسالة الرسائل الجماعية التالية لتكون أكثر جاذبية وفعالية تسويقياً.

المنصات المستهدفة: ${channelList}
النبرة المطلوبة: ${tone}
اللغة: ${lang === 'ar' ? 'العربية' : lang === 'en' ? 'الإنجليزية' : 'ثنائي اللغة'}

الرسالة الأصلية:
${req.message_text}

أعد الناتج بتنسيق JSON التالي فقط (بدون أي نص إضافي):
{
  "enhanced_text": "النص المحسّن",
  "variations": ["نسخة بديلة 1", "نسخة بديلة 2"],
  "suggestions": ["اقتراح تحسين 1", "اقتراح تحسين 2"],
  "recommended_tone": "النبرة المقترحة",
  "estimated_engagement": "تقدير التفاعل: مرتفع/متوسط/منخفض مع السبب"
}`

    const aiResult = await callAI(MARKETING_SYSTEM_PROMPT, userPrompt)
    const parsed = parseJsonResponse(aiResult)

    return {
        success: true,
        action: 'enhance_message',
        result: {
            enhanced_text: parsed.enhanced_text || aiResult,
            variations: parsed.variations || [],
            suggestions: parsed.suggestions || [],
            recommended_tone: parsed.recommended_tone,
            estimated_engagement: parsed.estimated_engagement,
        },
    }
}

async function handleGenerateProductMessage(req: EnhanceRequest): Promise<EnhanceResponse> {
    if (!req.products?.length) {
        return { success: false, action: 'generate_product_message', result: {}, error: 'products array is required' }
    }

    const productList = req.products.map((p, i) => {
        let desc = `${i + 1}. ${p.name_ar}`
        if (p.short_description_ar) desc += ` - ${p.short_description_ar}`
        if (p.price) {
            if (p.sale_price && p.sale_price < p.price) {
                desc += ` | السعر: ~${p.price}~ ${p.sale_price} ${p.currency || 'SAR'}`
            } else {
                desc += ` | السعر: ${p.price} ${p.currency || 'SAR'}`
            }
        }
        return desc
    }).join('\n')

    const channels = (req.channels || ['whatsapp']).join(', ')

    const userPrompt = `أنشئ رسالة تسويقية جذابة للمنتجات التالية لإرسالها كحملة جماعية.

المنتجات:
${productList}

${req.promo_text ? `نص ترويجي إضافي: ${req.promo_text}` : ''}
المنصات: ${channels}

أعد الناتج بتنسيق JSON:
{
  "enhanced_text": "الرسالة التسويقية الكاملة",
  "variations": ["نسخة بديلة أقصر", "نسخة بديلة أطول"],
  "suggestions": ["اقتراحات لتحسين الحملة"]
}`

    const aiResult = await callAI(MARKETING_SYSTEM_PROMPT, userPrompt)
    const parsed = parseJsonResponse(aiResult)

    return {
        success: true,
        action: 'generate_product_message',
        result: {
            enhanced_text: parsed.enhanced_text || aiResult,
            variations: parsed.variations || [],
            suggestions: parsed.suggestions || [],
        },
    }
}

async function handleGenerateServiceMessage(req: EnhanceRequest): Promise<EnhanceResponse> {
    if (!req.services?.length) {
        return { success: false, action: 'generate_service_message', result: {}, error: 'services array is required' }
    }

    const serviceList = req.services.map((s, i) => {
        let desc = `${i + 1}. ${s.service_name_ar}`
        if (s.section_name_ar) desc += ` (${s.section_name_ar})`
        if (s.fees_text) desc += ` | الرسوم: ${s.fees_text}`
        else if (s.fees_amount) desc += ` | الرسوم: ${s.fees_amount} SAR`
        if (s.duration_text) desc += ` | المدة: ${s.duration_text}`
        return desc
    }).join('\n')

    const channels = (req.channels || ['whatsapp']).join(', ')

    const userPrompt = `أنشئ رسالة إعلانية جذابة للخدمات التالية لإرسالها كحملة جماعية.

الخدمات:
${serviceList}

${req.promo_text ? `نص إعلاني إضافي: ${req.promo_text}` : ''}
المنصات: ${channels}

أعد الناتج بتنسيق JSON:
{
  "enhanced_text": "الرسالة الإعلانية الكاملة",
  "variations": ["نسخة بديلة أقصر", "نسخة بديلة أطول"],
  "suggestions": ["اقتراحات لتحسين الحملة"]
}`

    const aiResult = await callAI(MARKETING_SYSTEM_PROMPT, userPrompt)
    const parsed = parseJsonResponse(aiResult)

    return {
        success: true,
        action: 'generate_service_message',
        result: {
            enhanced_text: parsed.enhanced_text || aiResult,
            variations: parsed.variations || [],
            suggestions: parsed.suggestions || [],
        },
    }
}

async function handleSuggestSubject(req: EnhanceRequest): Promise<EnhanceResponse> {
    const context = req.subject_context || req.message_text || ''
    if (!context.trim()) {
        return { success: false, action: 'suggest_subject', result: {}, error: 'subject_context or message_text required' }
    }

    const userPrompt = `اقترح 5 عناوين بريد إلكتروني جذابة لهذه الحملة التسويقية.

محتوى الحملة:
${context.substring(0, 500)}

أعد الناتج كـ JSON:
{
  "suggestions": ["عنوان 1", "عنوان 2", "عنوان 3", "عنوان 4", "عنوان 5"],
  "insights": ["نصيحة عن عناوين البريد الإلكتروني الفعالة"]
}`

    const aiResult = await callAI(MARKETING_SYSTEM_PROMPT, userPrompt)
    const parsed = parseJsonResponse(aiResult)

    return {
        success: true,
        action: 'suggest_subject',
        result: {
            suggestions: parsed.suggestions || [],
            insights: parsed.insights || [],
        },
    }
}

async function handleSuggestName(req: EnhanceRequest): Promise<EnhanceResponse> {
    const context = req.campaign_context || req.message_text || ''
    if (!context.trim()) {
        return { success: false, action: 'suggest_name', result: {}, error: 'campaign_context or message_text required' }
    }

    const userPrompt = `اقترح 5 أسماء مبتكرة وجذابة لحملة تسويقية بناءً على المحتوى التالي.

محتوى الحملة:
${context.substring(0, 300)}

أعد الناتج كـ JSON:
{
  "suggestions": ["اسم 1", "اسم 2", "اسم 3", "اسم 4", "اسم 5"]
}`

    const aiResult = await callAI(MARKETING_SYSTEM_PROMPT, userPrompt)
    const parsed = parseJsonResponse(aiResult)

    return {
        success: true,
        action: 'suggest_name',
        result: {
            suggestions: parsed.suggestions || [],
        },
    }
}

async function handleAnalyzeAudience(req: EnhanceRequest): Promise<EnhanceResponse> {
    const stats = req.audience_stats
    if (!stats) {
        return { success: false, action: 'analyze_audience', result: {}, error: 'audience_stats required' }
    }

    const platformBreakdown = Object.entries(stats.by_platform)
        .map(([p, count]) => `${p}: ${count}`)
        .join(', ')

    const userPrompt = `حلل جمهور هذه الحملة التسويقية وقدم توصيات.

إحصائيات الجمهور:
- إجمالي المستلمين: ${stats.total}
- التوزيع حسب المنصة: ${platformBreakdown}
- نافذة مفتوحة (رسائل مجانية): ${stats.window_open}
- نافذة مغلقة (يحتاج قالب/تخطي): ${stats.window_closed}

أعد الناتج كـ JSON:
{
  "insights": [
    "رؤية 1 عن الجمهور",
    "رؤية 2 عن أفضل وقت للإرسال",
    "رؤية 3 عن تحسين الوصول"
  ],
  "suggestions": [
    "اقتراح 1 لتحسين الحملة",
    "اقتراح 2"
  ],
  "estimated_engagement": "تقدير مستوى التفاعل مع التبرير"
}`

    const aiResult = await callAI(MARKETING_SYSTEM_PROMPT, userPrompt)
    const parsed = parseJsonResponse(aiResult)

    return {
        success: true,
        action: 'analyze_audience',
        result: {
            insights: parsed.insights || [],
            suggestions: parsed.suggestions || [],
            estimated_engagement: parsed.estimated_engagement,
        },
    }
}

// =====================================================
// UTILITIES
// =====================================================

// deno-lint-ignore no-explicit-any
function parseJsonResponse(text: string): any {
    try {
        // Try to extract JSON from the response (may be wrapped in markdown code blocks)
        const jsonMatch = text.match(/\{[\s\S]*\}/)
        if (jsonMatch) {
            return JSON.parse(jsonMatch[0])
        }
    } catch {
        // Not valid JSON, return empty
    }
    return {}
}

// =====================================================
// MAIN HANDLER
// =====================================================

serve(async (req) => {
    if (req.method === 'OPTIONS') {
        return new Response(null, { headers: corsHeaders })
    }

    if (req.method !== 'POST') {
        return new Response('Method not allowed', { status: 405, headers: corsHeaders })
    }

    try {
        const body: EnhanceRequest = await req.json()

        if (!body.tenant_id) {
            return new Response(
                JSON.stringify({ success: false, error: 'tenant_id is required' }),
                { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
            )
        }

        if (!body.action) {
            return new Response(
                JSON.stringify({ success: false, error: 'action is required' }),
                { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
            )
        }

        // Verify tenant exists
        const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY)
        const { data: tenant } = await supabase
            .from('tenants')
            .select('id, status')
            .eq('id', body.tenant_id)
            .eq('status', 'active')
            .single()

        if (!tenant) {
            return new Response(
                JSON.stringify({ success: false, error: 'Tenant not found or inactive' }),
                { status: 404, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
            )
        }

        let result: EnhanceResponse

        switch (body.action) {
            case 'enhance_message':
                result = await handleEnhanceMessage(body)
                break
            case 'generate_product_message':
                result = await handleGenerateProductMessage(body)
                break
            case 'generate_service_message':
                result = await handleGenerateServiceMessage(body)
                break
            case 'suggest_subject':
                result = await handleSuggestSubject(body)
                break
            case 'suggest_name':
                result = await handleSuggestName(body)
                break
            case 'analyze_audience':
                result = await handleAnalyzeAudience(body)
                break
            default:
                result = { success: false, action: body.action, result: {}, error: `Unknown action: ${body.action}` }
        }

        return new Response(
            JSON.stringify(result),
            { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        )

    } catch (error) {
        console.error('[BroadcastAI] Error:', error)
        return new Response(
            JSON.stringify({
                success: false,
                error: error instanceof Error ? error.message : 'Internal server error',
            }),
            { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        )
    }
})
