/**
 * Analytics Data Transformer Utilities
 * Transforms database results into chart-ready formats
 */

export interface TimeSeriesPoint {
    date: string
    value: number
}

export interface DistributionItem {
    name: string
    value: number
    color?: string
}

export interface ComparisonData {
    name: string
    [key: string]: string | number
}

export interface MatrixData {
    category: string
    priority: string
    count: number
}

/**
 * Transform time series data for line/area charts
 */
export function transformTimeSeriesData(
    data: Record<string, unknown>[],
    valueKey: string = 'value',
    dateKey: string = 'date'
): TimeSeriesPoint[] {
    if (!Array.isArray(data)) return []

    return data.map(item => ({
        date: formatDateLabel(String(item[dateKey] ?? '')),
        value: Number(item[valueKey]) || 0
    }))
}

/**
 * Combine multiple time series into a single dataset for comparison
 */
export function combineTimeSeries(
    datasets: { data: Record<string, unknown>[]; key: string; label: string }[],
    dateKey: string = 'date'
): ComparisonData[] {
    if (!datasets.length || !datasets[0].data?.length) return []

    const primaryData = datasets[0].data

    return primaryData.map((item, index) => {
        const result: ComparisonData = {
            name: formatDateLabel(String(item[dateKey] ?? ''))
        }

        datasets.forEach(dataset => {
            result[dataset.key] = Number(dataset.data[index]?.value) || 0
        })

        return result
    })
}

/**
 * Transform distribution data for pie/donut charts
 */
export function transformDistributionData(
    data: Record<string, number> | Array<{ name: string; value?: number; count?: number; color?: string }>,
    colorMap?: Record<string, string>
): DistributionItem[] {
    // Handle object format { key: value }
    if (!Array.isArray(data)) {
        return Object.entries(data).map(([name, value]) => ({
            name: formatLabel(name),
            value: Number(value) || 0,
            color: colorMap?.[name]
        }))
    }

    // Handle array format [{ name, value }]
    return data.map(item => ({
        name: formatLabel(item.name),
        value: Number(item.value || item.count) || 0,
        color: colorMap?.[item.name] || item.color
    }))
}

/**
 * Transform data for bar charts (horizontal or vertical)
 */
export function transformComparisonData(
    data: Record<string, unknown>[],
    nameKey: string,
    valueKeys: string[]
): ComparisonData[] {
    if (!Array.isArray(data)) return []

    return data.map(item => {
        const result: ComparisonData = {
            name: formatLabel(String(item[nameKey] ?? ''))
        }

        valueKeys.forEach(key => {
            result[key] = Number(item[key]) || 0
        })

        return result
    })
}

/**
 * Transform matrix data for heatmap visualization
 */
export function transformMatrixData(
    data: Record<string, unknown>[],
    categoryKey: string = 'category',
    priorityKey: string = 'priority',
    countKey: string = 'count'
): MatrixData[] {
    if (!Array.isArray(data)) return []

    return data.map(item => ({
        category: formatLabel(String(item[categoryKey] ?? '')),
        priority: formatLabel(String(item[priorityKey] ?? '')),
        count: Number(item[countKey]) || 0
    }))
}

/**
 * Calculate percentage distribution
 */
export function calculatePercentages(
    data: DistributionItem[]
): (DistributionItem & { percentage: number })[] {
    const total = data.reduce((sum, item) => sum + item.value, 0)

    return data.map(item => ({
        ...item,
        percentage: total > 0 ? Math.round((item.value / total) * 1000) / 10 : 0
    }))
}

/**
 * Calculate trend (change from previous period)
 */
export function calculateTrend(
    current: number,
    previous: number
): { value: number; isPositive: boolean; percentage: number } {
    if (previous === 0) {
        return { value: current, isPositive: current >= 0, percentage: 0 }
    }

    const change = current - previous
    const percentage = Math.round((change / previous) * 1000) / 10

    return {
        value: change,
        isPositive: change >= 0,
        percentage
    }
}

/**
 * Aggregate time series by interval
 */
export function aggregateByInterval(
    data: TimeSeriesPoint[],
    interval: 'day' | 'week' | 'month'
): TimeSeriesPoint[] {
    if (!data.length) return []

    const grouped: Record<string, number[]> = {}

    data.forEach(point => {
        const date = new Date(point.date)
        let key: string

        switch (interval) {
            case 'week':
                // Get week start (Sunday)
                const weekStart = new Date(date)
                weekStart.setDate(date.getDate() - date.getDay())
                key = weekStart.toISOString().split('T')[0]
                break
            case 'month':
                key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`
                break
            default:
                key = date.toISOString().split('T')[0]
        }

        if (!grouped[key]) grouped[key] = []
        grouped[key].push(point.value)
    })

    return Object.entries(grouped).map(([date, values]) => ({
        date,
        value: values.reduce((sum, v) => sum + v, 0)
    }))
}

/**
 * Fill missing dates in time series
 */
export function fillMissingDates(
    data: TimeSeriesPoint[],
    startDate: Date,
    endDate: Date,
    interval: 'hour' | 'day' | 'week' | 'month' = 'day'
): TimeSeriesPoint[] {
    const dataMap = new Map(
        data.map(point => [point.date.split(' ')[0], point.value])
    )

    const result: TimeSeriesPoint[] = []
    const current = new Date(startDate)

    while (current <= endDate) {
        const dateKey = current.toISOString().split('T')[0]
        result.push({
            date: dateKey,
            value: dataMap.get(dateKey) || 0
        })

        switch (interval) {
            case 'hour':
                current.setHours(current.getHours() + 1)
                break
            case 'week':
                current.setDate(current.getDate() + 7)
                break
            case 'month':
                current.setMonth(current.getMonth() + 1)
                break
            default:
                current.setDate(current.getDate() + 1)
        }
    }

    return result
}

// Helper functions
function formatDateLabel(date: string): string {
    if (!date) return ''

    // Handle ISO date strings
    const d = new Date(date)
    if (isNaN(d.getTime())) return date

    // Return short format
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
}

function formatLabel(text: string): string {
    if (!text) return ''

    // Convert snake_case to Title Case
    return text
        .replace(/_/g, ' ')
        .replace(/\b\w/g, c => c.toUpperCase())
}

// Default color palettes
export const STATUS_COLORS: Record<string, string> = {
    open: '#3b82f6',
    in_progress: '#f59e0b',
    pending: '#eab308',
    resolved: '#10b981',
    closed: '#6b7280',
    escalated: '#ef4444'
}

export const PRIORITY_COLORS: Record<string, string> = {
    critical: '#ef4444',
    high: '#f97316',
    medium: '#eab308',
    low: '#22c55e'
}

export const CHART_COLORS = [
    '#3b82f6', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6',
    '#ec4899', '#06b6d4', '#84cc16', '#f97316', '#6366f1'
]
