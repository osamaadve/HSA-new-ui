/**
 * Sentiment Analyzer
 * 
 * Detect customer sentiment and frustration levels
 */

export type Sentiment = 'positive' | 'neutral' | 'negative' | 'frustrated'
export type SentimentScore = -1 | -0.5 | 0 | 0.5 | 1

interface SentimentResult {
  sentiment: Sentiment
  score: SentimentScore
  confidence: number
  indicators: string[]
}

// Keyword indicators
const INDICATORS = {
  positive: [
    'شكرا', 'شكراً', 'ممتاز', 'رائع', 'جيد', 'أحسنت', 'مفيد',
    'سعيد', 'مبسوط', 'تمام', 'حلو', 'جميل', 'عظيم',
    'thank', 'thanks', 'great', 'good', 'excellent', 'perfect',
  ],
  negative: [
    'سيء', 'سيئ', 'مشكلة', 'مشاكل', 'خطأ', 'غلط', 'فاشل',
    'محبط', 'مستاء', 'غضبان', 'زعلان', 'bad', 'wrong', 'error',
  ],
  frustrated: [
    'لا يعمل', 'مش شغال', 'لا أفهم', 'مش فاهم', 'كم مرة',
    'للمرة', 'مجددا', 'مرة أخرى', 'متى', 'لماذا لا',
    'ليش ما', 'مللت', 'تعبت', 'ضيعتم', 'أريد حل',
    'not working', 'doesn\'t work', 'again', 'still',
    '!!!', '???',
  ],
  urgent: [
    'عاجل', 'ضروري', 'فوري', 'الآن', 'بسرعة', 'مستعجل',
    'urgent', 'asap', 'immediately', 'now',
  ],
}

/**
 * Analyze sentiment of a single message
 */
export function analyzeSentiment(text: string): SentimentResult {
  if (!text) {
    return { sentiment: 'neutral', score: 0, confidence: 0, indicators: [] }
  }

  const lowerText = text.toLowerCase()
  const foundIndicators: string[] = []
  let score = 0

  // Check frustrated indicators (highest weight)
  for (const indicator of INDICATORS.frustrated) {
    if (lowerText.includes(indicator.toLowerCase())) {
      score -= 0.5
      foundIndicators.push(indicator)
    }
  }

  // Check exclamation/question spam (frustration signal)
  const exclamations = (text.match(/!/g) || []).length
  const questions = (text.match(/\?/g) || []).length
  if (exclamations >= 3) {
    score -= 0.5
    foundIndicators.push('!!!')
  }
  if (questions >= 3) {
    score -= 0.3
    foundIndicators.push('???')
  }

  // Check negative indicators
  for (const indicator of INDICATORS.negative) {
    if (lowerText.includes(indicator.toLowerCase())) {
      score -= 0.3
      foundIndicators.push(indicator)
    }
  }

  // Check positive indicators
  for (const indicator of INDICATORS.positive) {
    if (lowerText.includes(indicator.toLowerCase())) {
      score += 0.5
      foundIndicators.push(indicator)
    }
  }

  // Normalize score to -1 to 1
  score = Math.max(-1, Math.min(1, score))

  // Determine sentiment category
  let sentiment: Sentiment
  if (score <= -0.5 && foundIndicators.some(i => 
    INDICATORS.frustrated.map(f => f.toLowerCase()).includes(i.toLowerCase())
  )) {
    sentiment = 'frustrated'
  } else if (score < -0.25) {
    sentiment = 'negative'
  } else if (score > 0.25) {
    sentiment = 'positive'
  } else {
    sentiment = 'neutral'
  }

  // Calculate confidence based on indicator count
  const confidence = Math.min(1, foundIndicators.length * 0.25)

  return {
    sentiment,
    score: normalizeScore(score),
    confidence,
    indicators: Array.from(new Set(foundIndicators)),
  }
}

/**
 * Analyze sentiment trend across messages
 */
export function analyzeSessionSentiment(
  messages: { content: string; role: string }[]
): {
  overall: Sentiment
  trend: 'improving' | 'stable' | 'declining'
  averageScore: number
  isFrustrated: boolean
} {
  // Only analyze user messages
  const userMessages = messages.filter(m => m.role === 'user')
  if (userMessages.length === 0) {
    return { overall: 'neutral', trend: 'stable', averageScore: 0, isFrustrated: false }
  }

  const scores: number[] = userMessages.map(m => analyzeSentiment(m.content).score)
  const averageScore = scores.reduce((a, b) => a + b, 0) / scores.length

  // Calculate trend (compare first half to second half)
  let trend: 'improving' | 'stable' | 'declining' = 'stable'
  if (scores.length >= 4) {
    const half = Math.floor(scores.length / 2)
    const firstHalf = scores.slice(0, half).reduce((a, b) => a + b, 0) / half
    const secondHalf = scores.slice(half).reduce((a, b) => a + b, 0) / (scores.length - half)
    
    if (secondHalf - firstHalf > 0.25) trend = 'improving'
    else if (firstHalf - secondHalf > 0.25) trend = 'declining'
  }

  // Check last few messages for frustration
  const recentScores = scores.slice(-3)
  const isFrustrated = recentScores.some(s => s <= -0.5)

  // Determine overall sentiment
  let overall: Sentiment
  if (averageScore <= -0.5) overall = 'frustrated'
  else if (averageScore < -0.25) overall = 'negative'
  else if (averageScore > 0.25) overall = 'positive'
  else overall = 'neutral'

  return {
    overall,
    trend,
    averageScore: Math.round(averageScore * 100) / 100,
    isFrustrated,
  }
}

function normalizeScore(score: number): SentimentScore {
  if (score <= -0.75) return -1
  if (score <= -0.25) return -0.5
  if (score < 0.25) return 0
  if (score < 0.75) return 0.5
  return 1
}

/**
 * Should trigger alert for this session?
 */
export function shouldAlertAgent(
  messages: { content: string; role: string }[]
): boolean {
  const analysis = analyzeSessionSentiment(messages)
  return analysis.isFrustrated || analysis.overall === 'frustrated'
}
