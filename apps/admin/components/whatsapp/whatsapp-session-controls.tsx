"use client"

import { useState } from "react"
import { Button } from "@/components/ui/button"
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Loader2, Play, Square, RefreshCw, Trash2 } from "lucide-react"

interface SessionControlsProps {
    tenantId: string
    sessionStatus: string
    isConnected: boolean
    onStatusChange: () => void
}

export function WhatsAppSessionControls({
    tenantId,
    sessionStatus,
    isConnected,
    onStatusChange,
}: SessionControlsProps) {
    const [actionLoading, setActionLoading] = useState<string | null>(null)
    const [deleteDialogOpen, setDeleteDialogOpen] = useState(false)
    const [error, setError] = useState<string | null>(null)

    const handleAction = async (action: "start" | "stop" | "restart") => {
        setActionLoading(action)
        setError(null)

        try {
            const response = await fetch(`/api/agent/whatsapp/session/${action}`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ tenantId }),
            })

            const data = await response.json()

            if (!data.success) {
                setError(data.error || `Failed to ${action} session`)
            }

            // Refresh status after action
            onStatusChange()
        } catch (err) {
            setError(`Failed to ${action} session`)
            console.error(err)
        } finally {
            setActionLoading(null)
        }
    }

    const handleDelete = async () => {
        setActionLoading("delete")
        setError(null)
        setDeleteDialogOpen(false)

        try {
            const response = await fetch(
                `/api/agent/whatsapp/session/delete?tenantId=${tenantId}`,
                { method: "DELETE" }
            )

            const data = await response.json()

            if (!data.success) {
                setError(data.error || "Failed to delete session")
            }

            // Refresh status after deletion
            onStatusChange()
        } catch (err) {
            setError("Failed to delete session")
            console.error(err)
        } finally {
            setActionLoading(null)
        }
    }

    const isLoading = actionLoading !== null
    const canStart = !isConnected && sessionStatus !== "scan_qr_code" && sessionStatus !== "starting"
    const canStop = isConnected || sessionStatus === "scan_qr_code"
    const canRestart = isConnected

    return (
        <div className="space-y-3">
            <div className="flex flex-wrap gap-2">
                {/* Start Button */}
                <Button
                    variant="default"
                    size="sm"
                    onClick={() => handleAction("start")}
                    disabled={isLoading || !canStart}
                >
                    {actionLoading === "start" ? (
                        <Loader2 className="h-4 w-4 ml-2 animate-spin" />
                    ) : (
                        <Play className="h-4 w-4 ml-2" />
                    )}
                    بدء الجلسة
                </Button>

                {/* Stop Button */}
                <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => handleAction("stop")}
                    disabled={isLoading || !canStop}
                >
                    {actionLoading === "stop" ? (
                        <Loader2 className="h-4 w-4 ml-2 animate-spin" />
                    ) : (
                        <Square className="h-4 w-4 ml-2" />
                    )}
                    إيقاف
                </Button>

                {/* Restart Button */}
                <Button
                    variant="outline"
                    size="sm"
                    onClick={() => handleAction("restart")}
                    disabled={isLoading || !canRestart}
                >
                    {actionLoading === "restart" ? (
                        <Loader2 className="h-4 w-4 ml-2 animate-spin" />
                    ) : (
                        <RefreshCw className="h-4 w-4 ml-2" />
                    )}
                    إعادة تشغيل
                </Button>

                {/* Delete Button */}
                <Button
                    variant="destructive"
                    size="sm"
                    onClick={() => setDeleteDialogOpen(true)}
                    disabled={isLoading}
                >
                    {actionLoading === "delete" ? (
                        <Loader2 className="h-4 w-4 ml-2 animate-spin" />
                    ) : (
                        <Trash2 className="h-4 w-4 ml-2" />
                    )}
                    حذف الجلسة
                </Button>
            </div>

            {/* Error Message */}
            {error && (
                <p className="text-sm text-destructive">{error}</p>
            )}

            {/* Delete Confirmation Dialog */}
            <AlertDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
                <AlertDialogContent dir="rtl">
                    <AlertDialogHeader>
                        <AlertDialogTitle>حذف جلسة واتساب؟</AlertDialogTitle>
                        <AlertDialogDescription>
                            سيؤدي هذا إلى حذف الجلسة بالكامل. ستحتاج إلى مسح رمز QR مرة أخرى للاتصال.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter className="flex-row-reverse gap-2">
                        <AlertDialogCancel>إلغاء</AlertDialogCancel>
                        <AlertDialogAction
                            onClick={handleDelete}
                            className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                        >
                            حذف
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </div>
    )
}

export default WhatsAppSessionControls
