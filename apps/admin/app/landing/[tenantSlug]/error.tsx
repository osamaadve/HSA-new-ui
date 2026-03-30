'use client'

/**
 * Error Boundary for Landing Pages (§8.1)
 * Catches rendering errors and shows a friendly fallback instead of white screen
 */
export default function LandingPageError({
    error,
    reset,
}: {
    error: Error & { digest?: string }
    reset: () => void
}) {
    return (
        <div
            dir="rtl"
            className="min-h-screen flex items-center justify-center"
            style={{ backgroundColor: '#f9fafb' }}
        >
            <div className="text-center p-8 max-w-md">
                <div className="text-5xl mb-4">⚠️</div>
                <h1 className="text-2xl font-bold mb-2" style={{ color: '#1f2937' }}>
                    حدث خطأ
                </h1>
                <p className="mb-6" style={{ color: '#6b7280' }}>
                    عذراً، حدث خطأ أثناء تحميل الصفحة. يرجى المحاولة مرة أخرى.
                </p>
                <button
                    onClick={reset}
                    className="px-6 py-3 rounded-lg text-primary-foreground font-medium transition-colors"
                    style={{
                        backgroundColor: '#3B82F6',
                    }}
                    onMouseOver={(e) => (e.currentTarget.style.backgroundColor = '#2563EB')}
                    onMouseOut={(e) => (e.currentTarget.style.backgroundColor = '#3B82F6')}
                >
                    إعادة المحاولة
                </button>
                {process.env.NODE_ENV === 'development' && error?.message && (
                    <pre
                        className="mt-6 p-4 rounded-lg text-start text-xs overflow-auto max-h-40"
                        style={{ backgroundColor: '#fef2f2', color: '#991b1b' }}
                        dir="ltr"
                    >
                        {error.message}
                    </pre>
                )}
            </div>
        </div>
    )
}
