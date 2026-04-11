'use client'

import { useEffect } from 'react'
import { Button } from '@/components/ui/button'
import { AlertTriangle, RefreshCw, Home } from 'lucide-react'

export default function ManagerError({
  error,
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  useEffect(() => {
    console.error('Manager page error:', error)
  }, [error])

  return (
    <div className="flex min-h-[400px] flex-col items-center justify-center p-6">
      <div className="mx-auto max-w-md text-center">
        <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-destructive/10">
          <AlertTriangle className="h-8 w-8 text-destructive" />
        </div>
        <h2 className="mb-2 text-xl font-semibold">حدث خطأ غير متوقع</h2>
        <p className="mb-6 text-sm text-muted-foreground">
          عذراً، حدث خطأ أثناء تحميل الصفحة. يرجى المحاولة مرة أخرى.
        </p>
        {error.digest && (
          <p className="mb-4 text-xs text-muted-foreground">
            رمز الخطأ: {error.digest}
          </p>
        )}
        <div className="flex justify-center gap-3">
          <Button onClick={reset} variant="default">
            <RefreshCw className="me-2 h-4 w-4" />
            إعادة المحاولة
          </Button>
          <Button variant="outline" asChild>
            <a href="/manager-dashboard">
              <Home className="me-2 h-4 w-4" />
              العودة للرئيسية
            </a>
          </Button>
        </div>
      </div>
    </div>
  )
}
