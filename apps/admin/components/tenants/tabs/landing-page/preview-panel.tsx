'use client'

import { useState, useEffect, useRef, useCallback, useImperativeHandle, forwardRef } from 'react'
import { Monitor, Smartphone, Tablet, RefreshCw, ExternalLink, Maximize2, Minimize2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

type DeviceType = 'desktop' | 'tablet' | 'mobile'

interface PreviewPanelProps {
    tenantSlug?: string
    tenantId: string
    isPublished: boolean
    onRefresh?: () => void
    /** Live preview data to send via postMessage (§7.1) */
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    liveData?: { config?: Record<string, unknown>; sections?: any[] } | null
}

export interface PreviewPanelHandle {
    scrollToSection: (target?: string, selector?: string) => void
    openAuthModal: (tab?: 'login' | 'signup') => void
    closeAuthModal: () => void
}

const DEVICE_SIZES = {
    desktop: { width: '100%', height: '100%', label: 'سطح المكتب' },
    tablet: { width: '768px', height: '1024px', label: 'جهاز لوحي' },
    mobile: { width: '375px', height: '667px', label: 'هاتف محمول' }
}

export const PreviewPanel = forwardRef<PreviewPanelHandle, PreviewPanelProps>(function PreviewPanel({ tenantSlug, tenantId, isPublished, onRefresh, liveData }, ref) {
    const [device, setDevice] = useState<DeviceType>('desktop')
    const [isFullscreen, setIsFullscreen] = useState(false)
    const [isLoading, setIsLoading] = useState(true)
    const [refreshKey, setRefreshKey] = useState(0)
    const iframeRef = useRef<HTMLIFrameElement>(null)
    const iframeReady = useRef(false)
    const pendingData = useRef<typeof liveData>(null)

    const previewUrl = tenantSlug 
        ? `/landing/${tenantSlug}?preview=true` 
        : `/landing/${tenantId}?preview=true`

    // Send data to iframe via postMessage
    const sendToIframe = useCallback((data: typeof liveData) => {
        if (!data || !iframeRef.current?.contentWindow) return
        try {
            iframeRef.current.contentWindow.postMessage(
                { type: 'LANDING_PAGE_PREVIEW_UPDATE', payload: data },
                window.location.origin
            )
        } catch {
            // Silently fail — iframe may not be ready
        }
    }, [])

    // Scroll preview iframe to a specific section
    const scrollToSection = useCallback((target?: string, selector?: string) => {
        if (!iframeRef.current?.contentWindow || !iframeReady.current) return
        try {
            iframeRef.current.contentWindow.postMessage(
                { type: 'LANDING_PAGE_SCROLL_TO', payload: { target, selector } },
                window.location.origin
            )
        } catch {
            // Silently fail
        }
    }, [])

    const openAuthModal = useCallback((tab?: 'login' | 'signup') => {
        if (!iframeRef.current?.contentWindow || !iframeReady.current) return
        try {
            iframeRef.current.contentWindow.postMessage(
                { type: 'LANDING_PAGE_OPEN_AUTH_MODAL', payload: { tab: tab || 'login' } },
                window.location.origin
            )
        } catch {
            // Silently fail
        }
    }, [])

    const closeAuthModal = useCallback(() => {
        if (!iframeRef.current?.contentWindow || !iframeReady.current) return
        try {
            iframeRef.current.contentWindow.postMessage(
                { type: 'LANDING_PAGE_CLOSE_AUTH_MODAL' },
                window.location.origin
            )
        } catch {
            // Silently fail
        }
    }, [])

    useImperativeHandle(ref, () => ({ scrollToSection, openAuthModal, closeAuthModal }), [scrollToSection, openAuthModal, closeAuthModal])

    // Live preview: send data to iframe via postMessage when liveData changes (§7.1)
    useEffect(() => {
        if (!liveData) return
        if (iframeReady.current) {
            sendToIframe(liveData)
        } else {
            // Store for sending after iframe loads
            pendingData.current = liveData
        }
    }, [liveData, sendToIframe])

    const handleRefresh = () => {
        setIsLoading(true)
        setRefreshKey(prev => prev + 1)
        onRefresh?.()
    }

    const handleOpenExternal = () => {
        window.open(previewUrl, '_blank')
    }

    const handleIframeLoad = () => {
        setIsLoading(false)
        iframeReady.current = true
        // Send any pending live data that arrived before iframe was ready
        if (pendingData.current) {
            // Small delay to let the iframe JS initialize
            setTimeout(() => {
                sendToIframe(pendingData.current)
                pendingData.current = null
            }, 300)
        }
    }

    return (
        <div className={cn(
            "flex flex-col bg-muted rounded-lg overflow-hidden border",
            isFullscreen ? "fixed inset-0 z-50 rounded-none" : "h-full"
        )}>
            {/* Toolbar */}
            <div className="flex items-center justify-between px-4 py-2 bg-card text-card-foreground border-b">
                <div className="flex items-center gap-1">
                    <span className="text-sm font-medium text-muted-foreground ms-3">المعاينة</span>
                    
                    {/* Device Toggle */}
                    <div className="flex items-center bg-muted rounded-lg p-1">
                        <Button
                            variant="ghost"
                            size="sm"
                            className={cn(
                                "h-8 w-8 p-0",
                                device === 'desktop' && "bg-card text-card-foreground shadow-sm"
                            )}
                            onClick={() => setDevice('desktop')}
                            title={DEVICE_SIZES.desktop.label}
                        >
                            <Monitor className="h-4 w-4" />
                        </Button>
                        <Button
                            variant="ghost"
                            size="sm"
                            className={cn(
                                "h-8 w-8 p-0",
                                device === 'tablet' && "bg-card text-card-foreground shadow-sm"
                            )}
                            onClick={() => setDevice('tablet')}
                            title={DEVICE_SIZES.tablet.label}
                        >
                            <Tablet className="h-4 w-4" />
                        </Button>
                        <Button
                            variant="ghost"
                            size="sm"
                            className={cn(
                                "h-8 w-8 p-0",
                                device === 'mobile' && "bg-card text-card-foreground shadow-sm"
                            )}
                            onClick={() => setDevice('mobile')}
                            title={DEVICE_SIZES.mobile.label}
                        >
                            <Smartphone className="h-4 w-4" />
                        </Button>
                    </div>
                </div>

                <div className="flex items-center gap-2">
                    {/* Status Badge */}
                    <span className={cn(
                        "px-2 py-1 rounded text-xs font-medium",
                        isPublished ? "bg-success/10 text-success" : "bg-warning/10 text-warning"
                    )}>
                        {isPublished ? 'منشورة' : 'مسودة'}
                    </span>

                    {/* Actions */}
                    <Button
                        variant="ghost"
                        size="sm"
                        onClick={handleRefresh}
                        disabled={isLoading}
                        title="تحديث"
                    >
                        <RefreshCw className={cn("h-4 w-4", isLoading && "animate-spin")} />
                    </Button>
                    <Button
                        variant="ghost"
                        size="sm"
                        onClick={handleOpenExternal}
                        title="فتح في نافذة جديدة"
                    >
                        <ExternalLink className="h-4 w-4" />
                    </Button>
                    <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setIsFullscreen(!isFullscreen)}
                        title={isFullscreen ? "تصغير" : "ملء الشاشة"}
                    >
                        {isFullscreen ? (
                            <Minimize2 className="h-4 w-4" />
                        ) : (
                            <Maximize2 className="h-4 w-4" />
                        )}
                    </Button>
                </div>
            </div>

            {/* Preview Container */}
            <div className="flex-1 flex items-center justify-center p-2 overflow-hidden">
                <div 
                    className={cn(
                        "bg-card text-card-foreground overflow-hidden transition-all duration-300",
                        device === 'desktop' && "w-full h-full rounded-lg shadow-card-soft",
                        device !== 'desktop' && "border-8 border-foreground/80 rounded-3xl shadow-lg"
                    )}
                    style={{
                        width: device !== 'desktop' ? DEVICE_SIZES[device].width : '100%',
                        height: device !== 'desktop' ? DEVICE_SIZES[device].height : '100%',
                    }}
                >
                    {/* Device Notch for Mobile */}
                    {device === 'mobile' && (
                        <div className="h-6 bg-foreground/80 flex items-center justify-center">
                            <div className="w-20 h-4 bg-black rounded-full" />
                        </div>
                    )}

                    {/* Iframe */}
                    <div className="relative w-full h-full">
                        {isLoading && (
                            <div className="absolute inset-0 flex items-center justify-center bg-background z-10">
                                <div className="flex flex-col items-center gap-2">
                                    <RefreshCw className="h-8 w-8 animate-spin text-primary" />
                                    <span className="text-sm text-muted-foreground">جاري التحميل...</span>
                                </div>
                            </div>
                        )}
                        <iframe
                            ref={iframeRef}
                            key={refreshKey}
                            src={previewUrl}
                            className="w-full h-full border-0"
                            onLoad={handleIframeLoad}
                            title="معاينة الموقع الإلكتروني"
                        />
                    </div>
                </div>
            </div>

            {/* Device Info */}
            <div className="px-4 py-2 bg-card text-card-foreground border-t text-center">
                <span className="text-xs text-muted-foreground">
                    {DEVICE_SIZES[device].label}
                    {device !== 'desktop' && ` (${DEVICE_SIZES[device].width} × ${DEVICE_SIZES[device].height})`}
                </span>
            </div>
        </div>
    )
})
