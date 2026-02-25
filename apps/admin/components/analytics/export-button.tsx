/**
 * Export Button Component
 * 
 * Button wrapper for ExportDialog that provides download functionality.
 */

'use client'

import { Download } from 'lucide-react'
import { Button } from '@/components/ui/button'

interface ExportButtonProps {
    data: Record<string, unknown>
    filename?: string
    onExport?: (format: 'csv' | 'pdf') => void
}

export function ExportButton({ data, filename = 'export', onExport }: ExportButtonProps) {
    const handleExport = () => {
        // For now, just trigger CSV export
        if (onExport) {
            onExport('csv')
        } else {
            // Default CSV export
            const jsonStr = JSON.stringify(data, null, 2)
            const blob = new Blob([jsonStr], { type: 'application/json' })
            const url = URL.createObjectURL(blob)
            const a = document.createElement('a')
            a.href = url
            a.download = `${filename}.json`
            a.click()
            URL.revokeObjectURL(url)
        }
    }

    return (
        <Button variant="outline" size="sm" onClick={handleExport}>
            <Download className="h-4 w-4" />
        </Button>
    )
}

export default ExportButton
