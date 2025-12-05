'use client'

import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Download, FileSpreadsheet, FileText, X, Loader2 } from 'lucide-react'
import api from '@/lib/api'

interface ExportDialogProps {
    isOpen: boolean
    onClose: () => void
    tenantId?: string
    dateRange?: { start: Date; end: Date }
}

type ReportType = 'tickets' | 'agents' | 'sla' | 'satisfaction' | 'category_matrix'
type ExportFormat = 'csv' | 'json'

const REPORT_TYPES: { value: ReportType; label: string; description: string }[] = [
    { value: 'tickets', label: 'Ticket Analytics', description: 'Volume, status, priority breakdown' },
    { value: 'agents', label: 'Agent Performance', description: 'Individual agent metrics' },
    { value: 'sla', label: 'SLA Compliance', description: 'SLA performance by priority/category' },
    { value: 'satisfaction', label: 'Customer Satisfaction', description: 'Rating trends and averages' },
    { value: 'category_matrix', label: 'Category Matrix', description: 'Category vs priority distribution' }
]

export function ExportDialog({
    isOpen,
    onClose,
    tenantId,
    dateRange
}: ExportDialogProps) {
    const [selectedReport, setSelectedReport] = useState<ReportType>('tickets')
    const [format, setFormat] = useState<ExportFormat>('csv')
    const [exporting, setExporting] = useState(false)
    const [error, setError] = useState<string | null>(null)

    if (!isOpen) return null

    const handleExport = async () => {
        if (!tenantId) {
            setError('Tenant ID is required')
            return
        }

        setExporting(true)
        setError(null)

        try {
            const result = await api.analytics.exportReport({
                report_type: selectedReport,
                format,
                start_date: dateRange?.start.toISOString() || new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString(),
                end_date: dateRange?.end.toISOString() || new Date().toISOString(),
                tenant_id: tenantId
            })

            if (format === 'csv' && result.data instanceof Blob) {
                // Download CSV file
                const url = URL.createObjectURL(result.data)
                const a = document.createElement('a')
                a.href = url
                a.download = `${selectedReport}_report_${new Date().toISOString().split('T')[0]}.csv`
                document.body.appendChild(a)
                a.click()
                document.body.removeChild(a)
                URL.revokeObjectURL(url)
                onClose()
            } else if (format === 'json') {
                // Download JSON file
                const blob = new Blob([JSON.stringify(result.data, null, 2)], { type: 'application/json' })
                const url = URL.createObjectURL(blob)
                const a = document.createElement('a')
                a.href = url
                a.download = `${selectedReport}_report_${new Date().toISOString().split('T')[0]}.json`
                document.body.appendChild(a)
                a.click()
                document.body.removeChild(a)
                URL.revokeObjectURL(url)
                onClose()
            } else if (result.error) {
                setError(result.error)
            }
        } catch (err) {
            setError('Failed to export report. Please try again.')
            console.error('Export error:', err)
        } finally {
            setExporting(false)
        }
    }

    return (
        <>
            {/* Backdrop */}
            <div
                className="fixed inset-0 bg-black/50 z-50"
                onClick={onClose}
            />

            {/* Dialog */}
            <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
                <Card className="w-full max-w-md">
                    <CardHeader className="flex flex-row items-center justify-between">
                        <div>
                            <CardTitle>Export Report</CardTitle>
                            <CardDescription>Choose report type and format</CardDescription>
                        </div>
                        <Button variant="ghost" size="icon" onClick={onClose}>
                            <X className="h-4 w-4" />
                        </Button>
                    </CardHeader>

                    <CardContent className="space-y-6">
                        {/* Report Type Selection */}
                        <div>
                            <label className="text-sm font-medium mb-2 block">Report Type</label>
                            <div className="space-y-2">
                                {REPORT_TYPES.map((report) => (
                                    <div
                                        key={report.value}
                                        onClick={() => setSelectedReport(report.value)}
                                        className={`p-3 border rounded-lg cursor-pointer transition-colors ${selectedReport === report.value
                                                ? 'border-primary bg-primary/5'
                                                : 'hover:bg-muted'
                                            }`}
                                    >
                                        <div className="font-medium text-sm">{report.label}</div>
                                        <div className="text-xs text-muted-foreground">{report.description}</div>
                                    </div>
                                ))}
                            </div>
                        </div>

                        {/* Format Selection */}
                        <div>
                            <label className="text-sm font-medium mb-2 block">Export Format</label>
                            <div className="grid grid-cols-2 gap-2">
                                <Button
                                    variant={format === 'csv' ? 'default' : 'outline'}
                                    className="justify-start"
                                    onClick={() => setFormat('csv')}
                                >
                                    <FileSpreadsheet className="h-4 w-4 mr-2" />
                                    CSV
                                </Button>
                                <Button
                                    variant={format === 'json' ? 'default' : 'outline'}
                                    className="justify-start"
                                    onClick={() => setFormat('json')}
                                >
                                    <FileText className="h-4 w-4 mr-2" />
                                    JSON
                                </Button>
                            </div>
                        </div>

                        {/* Date Range Info */}
                        {dateRange && (
                            <div className="text-sm text-muted-foreground bg-muted p-3 rounded-lg">
                                <span className="font-medium">Date Range:</span>{' '}
                                {dateRange.start.toLocaleDateString()} - {dateRange.end.toLocaleDateString()}
                            </div>
                        )}

                        {/* Error Message */}
                        {error && (
                            <div className="text-sm text-destructive bg-destructive/10 p-3 rounded-lg">
                                {error}
                            </div>
                        )}

                        {/* Export Button */}
                        <Button
                            className="w-full"
                            onClick={handleExport}
                            disabled={exporting}
                        >
                            {exporting ? (
                                <>
                                    <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                                    Exporting...
                                </>
                            ) : (
                                <>
                                    <Download className="h-4 w-4 mr-2" />
                                    Export {format.toUpperCase()}
                                </>
                            )}
                        </Button>
                    </CardContent>
                </Card>
            </div>
        </>
    )
}

export default ExportDialog
