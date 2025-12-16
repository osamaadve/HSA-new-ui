/**
 * Conversation Summarizer
 * 
 * Generate AI-powered summaries for handoffs and tickets
 */

interface ChatMessage {
  role: 'user' | 'assistant'
  content: string
  created_at?: string
}

interface SummaryResult {
  summary: string
  keyTopics: string[]
  customerIntent: string
  urgency: 'low' | 'medium' | 'high'
  sentiment: 'positive' | 'neutral' | 'negative'
}

/**
 * Generate a conversation summary using Gemini
 */
export async function summarizeConversation(
  messages: ChatMessage[],
  geminiApiKey: string
): Promise<SummaryResult> {
  if (!messages || messages.length === 0) {
    return {
      summary: 'لا توجد رسائل للتلخيص',
      keyTopics: [],
      customerIntent: 'غير محدد',
      urgency: 'low',
      sentiment: 'neutral',
    }
  }

  const conversationText = messages
    .map(m => `${m.role === 'user' ? 'العميل' : 'المساعد'}: ${m.content}`)
    .join('\n')

  const prompt = `أنت مساعد لتحليل المحادثات. قم بتحليل المحادثة التالية وأعط:
1. ملخص مختصر (جملتين كحد أقصى)
2. المواضيع الرئيسية (قائمة)
3. ما يريده العميل (جملة واحدة)
4. مستوى الإلحاح (low/medium/high)
5. المزاج العام (positive/neutral/negative)

المحادثة:
${conversationText}

أجب بصيغة JSON فقط:
{
  "summary": "...",
  "keyTopics": ["..."],
  "customerIntent": "...",
  "urgency": "low|medium|high",
  "sentiment": "positive|neutral|negative"
}`

  try {
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${geminiApiKey}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: {
            temperature: 0.3,
            maxOutputTokens: 500,
          },
        }),
      }
    )

    const data = await response.json()
    const text = data.candidates?.[0]?.content?.parts?.[0]?.text || ''

    // Parse JSON from response
    const jsonMatch = text.match(/\{[\s\S]*\}/)
    if (jsonMatch) {
      const parsed = JSON.parse(jsonMatch[0])
      return {
        summary: parsed.summary || 'ملخص غير متوفر',
        keyTopics: parsed.keyTopics || [],
        customerIntent: parsed.customerIntent || 'غير محدد',
        urgency: parsed.urgency || 'low',
        sentiment: parsed.sentiment || 'neutral',
      }
    }

    return {
      summary: text.slice(0, 200),
      keyTopics: [],
      customerIntent: 'غير محدد',
      urgency: 'low',
      sentiment: 'neutral',
    }
  } catch (error) {
    console.error('Summarization error:', error)
    return {
      summary: 'خطأ في إنشاء الملخص',
      keyTopics: [],
      customerIntent: 'غير محدد',
      urgency: 'low',
      sentiment: 'neutral',
    }
  }
}

/**
 * Generate a quick one-line summary
 */
export async function quickSummary(
  messages: ChatMessage[],
  geminiApiKey: string
): Promise<string> {
  if (!messages || messages.length === 0) {
    return 'لا توجد رسائل'
  }

  const lastMessages = messages.slice(-5)
  const text = lastMessages
    .map(m => `${m.role === 'user' ? 'العميل' : 'المساعد'}: ${m.content.slice(0, 100)}`)
    .join('\n')

  const prompt = `لخص هذه المحادثة في جملة واحدة قصيرة بالعربية:
${text}

الملخص:`

  try {
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${geminiApiKey}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: {
            temperature: 0.3,
            maxOutputTokens: 100,
          },
        }),
      }
    )

    const data = await response.json()
    return data.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || 'ملخص غير متوفر'
  } catch (error) {
    return 'خطأ في التلخيص'
  }
}
