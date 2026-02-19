'use client'

import { useState, useCallback, useEffect, useMemo } from 'react'
import type { LandingPageSection, LandingPageConfig } from '@/lib/types/landing-page'

/**
 * A/B Test variant
 */
export interface ABTestVariant {
    id: string
    name: string
    weight: number // 0-100, percentage of traffic
    config?: Partial<LandingPageConfig>
    sections?: Partial<LandingPageSection>[]
    isControl?: boolean
}

/**
 * A/B Test definition
 */
export interface ABTest {
    id: string
    name: string
    description?: string
    status: 'draft' | 'running' | 'paused' | 'completed'
    startDate?: string
    endDate?: string
    variants: ABTestVariant[]
    targetMetric: 'conversions' | 'clicks' | 'time_on_page' | 'bounce_rate' | 'custom'
    customMetricName?: string
    createdAt: string
    updatedAt: string
}

/**
 * A/B Test result for a variant
 */
export interface ABTestResult {
    variantId: string
    visitors: number
    conversions: number
    conversionRate: number
    clicks: number
    clickRate: number
    avgTimeOnPage: number
    bounceRate: number
    confidence: number // Statistical confidence percentage
}

/**
 * A/B Test analytics
 */
export interface ABTestAnalytics {
    testId: string
    totalVisitors: number
    startDate: string
    endDate?: string
    results: ABTestResult[]
    winner?: string
    isSignificant: boolean
}

/**
 * Options for useABTesting hook
 */
export interface UseABTestingOptions {
    configId: string
    storageKey?: string
    onVariantAssigned?: (variantId: string) => void
    onConversion?: (variantId: string, metricName: string) => void
}

/**
 * Return type for useABTesting hook
 */
export interface UseABTestingReturn {
    tests: ABTest[]
    activeTest: ABTest | null
    currentVariant: ABTestVariant | null
    createTest: (test: Omit<ABTest, 'id' | 'createdAt' | 'updatedAt'>) => ABTest
    updateTest: (testId: string, updates: Partial<ABTest>) => void
    deleteTest: (testId: string) => void
    startTest: (testId: string) => void
    pauseTest: (testId: string) => void
    completeTest: (testId: string) => void
    addVariant: (testId: string, variant: Omit<ABTestVariant, 'id'>) => void
    removeVariant: (testId: string, variantId: string) => void
    updateVariant: (testId: string, variantId: string, updates: Partial<ABTestVariant>) => void
    trackConversion: (metricName?: string) => void
    getAnalytics: (testId: string) => ABTestAnalytics | null
    assignVariant: (testId: string) => ABTestVariant
}

/**
 * Generate unique ID
 */
function generateId(prefix: string): string {
    return `${prefix}_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`
}

/**
 * Select a variant based on weights using weighted random selection
 */
function selectVariantByWeight(variants: ABTestVariant[]): ABTestVariant {
    const totalWeight = variants.reduce((sum, v) => sum + v.weight, 0)
    let random = Math.random() * totalWeight
    
    for (const variant of variants) {
        random -= variant.weight
        if (random <= 0) {
            return variant
        }
    }
    
    return variants[0] // Fallback to first variant
}

/**
 * Get or create visitor ID for consistent variant assignment
 */
function getVisitorId(): string {
    if (typeof window === 'undefined') return 'server'
    
    let visitorId = localStorage.getItem('ab_visitor_id')
    if (!visitorId) {
        visitorId = generateId('visitor')
        localStorage.setItem('ab_visitor_id', visitorId)
    }
    return visitorId
}

/**
 * Get stored variant assignment for a test
 */
function getStoredVariantAssignment(testId: string): string | null {
    if (typeof window === 'undefined') return null
    return localStorage.getItem(`ab_variant_${testId}`)
}

/**
 * Store variant assignment for a test
 */
function storeVariantAssignment(testId: string, variantId: string): void {
    if (typeof window !== 'undefined') {
        localStorage.setItem(`ab_variant_${testId}`, variantId)
    }
}

/**
 * Hook for managing A/B tests
 */
export function useABTesting(options: UseABTestingOptions): UseABTestingReturn {
    const { configId, storageKey, onVariantAssigned, onConversion } = options
    
    const [tests, setTests] = useState<ABTest[]>([])
    const [analytics, setAnalytics] = useState<Record<string, ABTestAnalytics>>({})

    // Load tests from localStorage
    useEffect(() => {
        if (storageKey && typeof window !== 'undefined') {
            const saved = localStorage.getItem(`${storageKey}-${configId}`)
            if (saved) {
                try {
                    setTests(JSON.parse(saved))
                } catch (e) {
                    console.error('Failed to parse A/B tests:', e)
                }
            }
        }
    }, [storageKey, configId])

    // Save tests to localStorage
    useEffect(() => {
        if (storageKey && typeof window !== 'undefined') {
            localStorage.setItem(`${storageKey}-${configId}`, JSON.stringify(tests))
        }
    }, [tests, storageKey, configId])

    // Get active test
    const activeTest = useMemo(() => {
        return tests.find(t => t.status === 'running') || null
    }, [tests])

    // Get current variant for active test
    const currentVariant = useMemo(() => {
        if (!activeTest) return null
        
        const storedVariantId = getStoredVariantAssignment(activeTest.id)
        if (storedVariantId) {
            return activeTest.variants.find(v => v.id === storedVariantId) || null
        }
        
        return null
    }, [activeTest])

    const createTest = useCallback((
        testData: Omit<ABTest, 'id' | 'createdAt' | 'updatedAt'>
    ): ABTest => {
        const now = new Date().toISOString()
        const newTest: ABTest = {
            ...testData,
            id: generateId('test'),
            createdAt: now,
            updatedAt: now,
        }
        
        setTests(prev => [...prev, newTest])
        return newTest
    }, [])

    const updateTest = useCallback((testId: string, updates: Partial<ABTest>): void => {
        setTests(prev => prev.map(t => 
            t.id === testId 
                ? { ...t, ...updates, updatedAt: new Date().toISOString() }
                : t
        ))
    }, [])

    const deleteTest = useCallback((testId: string): void => {
        setTests(prev => prev.filter(t => t.id !== testId))
    }, [])

    const startTest = useCallback((testId: string): void => {
        updateTest(testId, { 
            status: 'running', 
            startDate: new Date().toISOString() 
        })
    }, [updateTest])

    const pauseTest = useCallback((testId: string): void => {
        updateTest(testId, { status: 'paused' })
    }, [updateTest])

    const completeTest = useCallback((testId: string): void => {
        updateTest(testId, { 
            status: 'completed',
            endDate: new Date().toISOString()
        })
    }, [updateTest])

    const addVariant = useCallback((
        testId: string,
        variant: Omit<ABTestVariant, 'id'>
    ): void => {
        setTests(prev => prev.map(t => {
            if (t.id !== testId) return t
            
            return {
                ...t,
                variants: [...t.variants, { ...variant, id: generateId('variant') }],
                updatedAt: new Date().toISOString(),
            }
        }))
    }, [])

    const removeVariant = useCallback((testId: string, variantId: string): void => {
        setTests(prev => prev.map(t => {
            if (t.id !== testId) return t
            
            return {
                ...t,
                variants: t.variants.filter(v => v.id !== variantId),
                updatedAt: new Date().toISOString(),
            }
        }))
    }, [])

    const updateVariant = useCallback((
        testId: string,
        variantId: string,
        updates: Partial<ABTestVariant>
    ): void => {
        setTests(prev => prev.map(t => {
            if (t.id !== testId) return t
            
            return {
                ...t,
                variants: t.variants.map(v => 
                    v.id === variantId ? { ...v, ...updates } : v
                ),
                updatedAt: new Date().toISOString(),
            }
        }))
    }, [])

    const assignVariant = useCallback((testId: string): ABTestVariant => {
        const test = tests.find(t => t.id === testId)
        if (!test || test.variants.length === 0) {
            throw new Error(`Test ${testId} not found or has no variants`)
        }

        // Check for existing assignment
        const storedVariantId = getStoredVariantAssignment(testId)
        if (storedVariantId) {
            const existingVariant = test.variants.find(v => v.id === storedVariantId)
            if (existingVariant) return existingVariant
        }

        // Select new variant
        const selectedVariant = selectVariantByWeight(test.variants)
        storeVariantAssignment(testId, selectedVariant.id)
        
        onVariantAssigned?.(selectedVariant.id)
        
        return selectedVariant
    }, [tests, onVariantAssigned])

    const trackConversion = useCallback((metricName?: string): void => {
        if (!activeTest || !currentVariant) return
        
        onConversion?.(currentVariant.id, metricName || activeTest.targetMetric)
        
        // Update local analytics
        setAnalytics(prev => {
            const testAnalytics = prev[activeTest.id] || {
                testId: activeTest.id,
                totalVisitors: 0,
                startDate: activeTest.startDate || new Date().toISOString(),
                results: activeTest.variants.map(v => ({
                    variantId: v.id,
                    visitors: 0,
                    conversions: 0,
                    conversionRate: 0,
                    clicks: 0,
                    clickRate: 0,
                    avgTimeOnPage: 0,
                    bounceRate: 0,
                    confidence: 0,
                })),
                isSignificant: false,
            }

            const variantResult = testAnalytics.results.find(
                r => r.variantId === currentVariant.id
            )
            if (variantResult) {
                variantResult.conversions++
                variantResult.conversionRate = 
                    variantResult.visitors > 0 
                        ? (variantResult.conversions / variantResult.visitors) * 100 
                        : 0
            }

            return { ...prev, [activeTest.id]: testAnalytics }
        })
    }, [activeTest, currentVariant, onConversion])

    const getAnalytics = useCallback((testId: string): ABTestAnalytics | null => {
        return analytics[testId] || null
    }, [analytics])

    return {
        tests,
        activeTest,
        currentVariant,
        createTest,
        updateTest,
        deleteTest,
        startTest,
        pauseTest,
        completeTest,
        addVariant,
        removeVariant,
        updateVariant,
        trackConversion,
        getAnalytics,
        assignVariant,
    }
}

/**
 * Calculate statistical significance using chi-squared test
 */
export function calculateSignificance(
    controlConversions: number,
    controlVisitors: number,
    variantConversions: number,
    variantVisitors: number
): number {
    if (controlVisitors === 0 || variantVisitors === 0) return 0

    const controlRate = controlConversions / controlVisitors
    const variantRate = variantConversions / variantVisitors
    const pooledRate = (controlConversions + variantConversions) / (controlVisitors + variantVisitors)
    
    if (pooledRate === 0 || pooledRate === 1) return 0

    const standardError = Math.sqrt(
        pooledRate * (1 - pooledRate) * (1/controlVisitors + 1/variantVisitors)
    )
    
    if (standardError === 0) return 0

    const zScore = (variantRate - controlRate) / standardError
    
    // Convert z-score to confidence percentage (approximate)
    const confidence = Math.min(99.9, Math.abs(zScore) * 30)
    
    return Math.round(confidence * 10) / 10
}

/**
 * Determine test winner based on results
 */
export function determineWinner(
    results: ABTestResult[],
    minConfidence = 95
): { winnerId: string | null; confidence: number } {
    if (results.length < 2) return { winnerId: null, confidence: 0 }

    const control = results.find(r => r.variantId.includes('control')) || results[0]
    let bestVariant: ABTestResult | null = null
    let bestImprovement = 0
    let bestConfidence = 0

    for (const result of results) {
        if (result.variantId === control.variantId) continue

        const improvement = result.conversionRate - control.conversionRate
        if (improvement > bestImprovement && result.confidence >= minConfidence) {
            bestImprovement = improvement
            bestVariant = result
            bestConfidence = result.confidence
        }
    }

    return {
        winnerId: bestVariant?.variantId || null,
        confidence: bestConfidence,
    }
}
