"use client"

import { useState, useEffect, useCallback, useRef } from "react"
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Separator } from "@/components/ui/separator"
import { Loader2, RefreshCw, CheckCircle2, XCircle, QrCode, Smartphone } from "lucide-react"
import { WhatsAppSessionControls } from "./whatsapp-session-controls"

interface WhatsAppConfigDialogProps {
    open: boolean
    onOpenChange: (open: boolean) => void
    tenantId: string
}

interface SessionStatus {
    status: string
    isConnected: boolean
    needsQrScan: boolean
    phoneNumber?: string
    sessionName?: string
    message: string
}

export function WhatsAppConfigDialog({
    open,
    onOpenChange,
    tenantId,
}: WhatsAppConfigDialogProps) {
    const [sessionStatus, setSessionStatus] = useState<SessionStatus | null>(null)
    const [qrCode, setQrCode] = useState<string | null>(null)
    const [loading, setLoading] = useState(false)
    const [qrLoading, setQrLoading] = useState(false)
    const [error, setError] = useState<string | null>(null)

    // Refs to prevent stale closures and duplicate requests
    const needsQrScanRef = useRef(false)
    const fetchingQrRef = useRef(false)
    const fetchingStatusRef = useRef(false)

    // Keep ref in sync with state
    useEffect(() => {
        needsQrScanRef.current = sessionStatus?.needsQrScan ?? false
    }, [sessionStatus?.needsQrScan])

    // Fetch QR code with duplicate request protection
    const fetchQrCode = useCallback(async () => {
        // Prevent duplicate requests
        if (fetchingQrRef.current) return
        fetchingQrRef.current = true

        setQrLoading(true)
        try {
            const response = await fetch(`/api/agent/whatsapp/qr-code?tenantId=${tenantId}`)
            const data = await response.json()
            setQrCode(data.qrCode)
        } catch (err) {
            console.error("Failed to fetch QR code:", err)
        } finally {
            setQrLoading(false)
            fetchingQrRef.current = false
        }
    }, [tenantId])

    // Fetch session status - separated from QR fetching
    const fetchStatus = useCallback(async () => {
        // Prevent duplicate requests
        if (fetchingStatusRef.current) return
        fetchingStatusRef.current = true

        setLoading(true)
        setError(null)
        try {
            const response = await fetch(`/api/agent/whatsapp/session-status?tenantId=${tenantId}`)
            const data = await response.json()
            setSessionStatus(data)

            // Clear QR code if no longer needed (don't auto-fetch here)
            if (!data.needsQrScan) {
                setQrCode(null)
            }
        } catch (err) {
            setError("فشل في جلب حالة الجلسة")
            console.error(err)
        } finally {
            setLoading(false)
            fetchingStatusRef.current = false
        }
    }, [tenantId])

    // Auto-refresh status when dialog is open (using ref to prevent interval recreation)
    useEffect(() => {
        if (open) {
            fetchStatus()

            // Poll for status updates every 5 seconds - uses ref to avoid stale closure
            const interval = setInterval(() => {
                if (needsQrScanRef.current) {
                    fetchStatus()
                }
            }, 5000)

            return () => clearInterval(interval)
        }
    }, [open, fetchStatus]) // Removed sessionStatus?.needsQrScan to prevent interval recreation

    // Fetch QR code once when entering scan mode (manual refresh via button)
    useEffect(() => {
        if (open && sessionStatus?.needsQrScan) {
            // Fetch only once when entering QR scan mode
            fetchQrCode()
        }
    }, [open, sessionStatus?.needsQrScan, fetchQrCode])

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="sm:max-w-md" dir="rtl">
                <DialogHeader>
                    <DialogTitle className="flex items-center gap-2">
                        <Smartphone className="h-5 w-5" />
                        إعدادات واتساب
                    </DialogTitle>
                    <DialogDescription>
                        قم بربط حساب واتساب الأعمال الخاص بك لتلقي وإرسال الرسائل.
                    </DialogDescription>
                </DialogHeader>

                <div className="space-y-4">
                    {/* Status Section */}
                    <div className="flex items-center justify-between p-3 bg-muted/50 rounded-lg">
                        <div className="flex items-center gap-2">
                            <span className="text-sm font-medium">حالة الاتصال:</span>
                            {loading ? (
                                <Loader2 className="h-4 w-4 animate-spin" />
                            ) : sessionStatus?.isConnected ? (
                                <Badge variant="default" className="bg-green-500">
                                    <CheckCircle2 className="h-3 w-3 ml-1" />
                                    متصل
                                </Badge>
                            ) : sessionStatus?.needsQrScan ? (
                                <Badge variant="secondary">
                                    <QrCode className="h-3 w-3 ml-1" />
                                    في انتظار المسح
                                </Badge>
                            ) : (
                                <Badge variant="destructive">
                                    <XCircle className="h-3 w-3 ml-1" />
                                    غير متصل
                                </Badge>
                            )}
                        </div>
                        <Button
                            variant="ghost"
                            size="sm"
                            onClick={fetchStatus}
                            disabled={loading}
                        >
                            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
                        </Button>
                    </div>

                    {/* Phone Number (if connected) */}
                    {sessionStatus?.isConnected && sessionStatus.phoneNumber && (
                        <div className="p-3 bg-green-50 dark:bg-green-950/20 rounded-lg border border-green-200 dark:border-green-900">
                            <p className="text-sm text-green-700 dark:text-green-300">
                                <span className="font-medium">الرقم المتصل:</span>{" "}
                                <span dir="ltr">{sessionStatus.phoneNumber}</span>
                            </p>
                        </div>
                    )}

                    {/* Session Controls */}
                    {sessionStatus?.status !== "not_configured" && sessionStatus?.status !== "incomplete_config" && (
                        <>
                            <Separator />
                            <div className="space-y-2">
                                <p className="text-sm font-medium">إدارة الجلسة</p>
                                <WhatsAppSessionControls
                                    tenantId={tenantId}
                                    sessionStatus={sessionStatus?.status || "disconnected"}
                                    isConnected={sessionStatus?.isConnected || false}
                                    onStatusChange={fetchStatus}
                                />
                            </div>
                        </>
                    )}

                    {/* QR Code Section */}
                    {sessionStatus?.needsQrScan && (
                        <div className="flex flex-col items-center space-y-4 p-4 border rounded-lg">
                            <p className="text-sm text-muted-foreground text-center">
                                امسح رمز QR باستخدام تطبيق واتساب على هاتفك
                            </p>

                            {qrLoading ? (
                                <div className="w-64 h-64 flex items-center justify-center bg-muted rounded-lg">
                                    <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
                                </div>
                            ) : qrCode ? (
                                <div className="bg-white p-4 rounded-lg">
                                    <img
                                        src={qrCode}
                                        alt="WhatsApp QR Code"
                                        className="w-64 h-64 object-contain"
                                    />
                                </div>
                            ) : (
                                <div className="w-64 h-64 flex items-center justify-center bg-muted rounded-lg">
                                    <p className="text-sm text-muted-foreground">
                                        فشل في تحميل رمز QR
                                    </p>
                                </div>
                            )}

                            <Button
                                variant="outline"
                                size="sm"
                                onClick={fetchQrCode}
                                disabled={qrLoading}
                            >
                                <RefreshCw className={`h-4 w-4 ml-2 ${qrLoading ? "animate-spin" : ""}`} />
                                تحديث الرمز
                            </Button>

                            <p className="text-xs text-muted-foreground text-center">
                                افتح واتساب على هاتفك → الأجهزة المرتبطة → ربط جهاز
                            </p>
                        </div>
                    )}

                    {/* Error Message */}
                    {error && (
                        <div className="p-3 bg-destructive/10 rounded-lg">
                            <p className="text-sm text-destructive">{error}</p>
                        </div>
                    )}

                    {/* Not Configured Message */}
                    {sessionStatus?.status === "not_configured" && (
                        <div className="p-3 bg-yellow-50 dark:bg-yellow-950/20 rounded-lg border border-yellow-200 dark:border-yellow-900">
                            <p className="text-sm text-yellow-700 dark:text-yellow-300">
                                قناة واتساب غير مكونة. يرجى التواصل مع المسؤول لإعداد التكامل.
                            </p>
                        </div>
                    )}

                    {/* Incomplete Config Message */}
                    {sessionStatus?.status === "incomplete_config" && (
                        <div className="p-3 bg-orange-50 dark:bg-orange-950/20 rounded-lg border border-orange-200 dark:border-orange-900">
                            <p className="text-sm text-orange-700 dark:text-orange-300">
                                تكوين WAHA غير مكتمل. تأكد من تعيين عنوان URL ومفتاح API.
                            </p>
                        </div>
                    )}
                </div>
            </DialogContent>
        </Dialog>
    )
}

export default WhatsAppConfigDialog
