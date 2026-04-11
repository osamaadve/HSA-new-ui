"use client"

import { useState } from "react"
import { Upload, FileText, Trash2, RefreshCw, Bot } from "lucide-react"
import { Tenant } from "@/lib/types/tenant"
import { Button } from "@/components/ui/button"
import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Switch } from "@/components/ui/switch"
import { Badge } from "@/components/ui/badge"
import { Separator } from "@/components/ui/separator"
import { DataTable } from "@/components/ui/data-table"
import { ColumnDef } from "@tanstack/react-table"
import { useAdminPermissions } from "@/lib/hooks/use-admin-permissions"

interface KnowledgeBaseTabProps {
    tenant: Tenant
}

interface Document {
    id: string
    name: string
    size: string
    status: "indexed" | "processing" | "error"
    uploaded_at: string
}

const mockDocuments: Document[] = [
    {
        id: "1",
        name: "Product_Manual_v2.pdf",
        size: "2.4 MB",
        status: "indexed",
        uploaded_at: "2024-11-28T10:00:00Z",
    },
    {
        id: "2",
        name: "FAQ_2024.docx",
        size: "156 KB",
        status: "processing",
        uploaded_at: "2024-12-01T09:30:00Z",
    },
]

export function KnowledgeBaseTab({ tenant }: KnowledgeBaseTabProps) {
    const { hasPermission } = useAdminPermissions()
    const canDeleteKB = hasPermission('tenant_settings.knowledge_base_delete')
    
    const [aiEnabled, setAiEnabled] = useState(true)

    const columns: ColumnDef<Document>[] = [
        {
            accessorKey: "name",
            header: "اسم الملف",
            cell: ({ row }) => (
                <div className="flex items-center gap-2">
                    <FileText className="h-4 w-4 text-muted-foreground" />
                    <span className="font-medium">{row.original.name}</span>
                </div>
            ),
        },
        {
            accessorKey: "size",
            header: "الحجم",
        },
        {
            accessorKey: "status",
            header: "الحالة",
            cell: ({ row }) => {
                const status = row.original.status
                return (
                    <Badge
                        variant={
                            status === "indexed"
                                ? "default"
                                : status === "processing"
                                    ? "secondary"
                                    : "destructive"
                        }
                    >
                        {status === "indexed" ? "مفهرس" : status === "processing" ? "معالجة" : "خطأ"}
                    </Badge>
                )
            },
        },
        {
            accessorKey: "uploaded_at",
            header: "تاريخ الرفع",
            cell: ({ row }) => new Date(row.original.uploaded_at).toLocaleDateString('ar-EG'),
        },
        {
            id: "actions",
            cell: () => (
                <div className="flex justify-end">
                    {canDeleteKB && (
                        <Button variant="ghost" size="icon" className="text-destructive">
                            <Trash2 className="h-4 w-4" />
                        </Button>
                    )}
                </div>
            ),
        },
    ]

    return (
        <div className="space-y-6">
            <div className="grid gap-4 md:grid-cols-2">
                <Card>
                    <CardHeader>
                        <CardTitle className="flex items-center gap-2">
                            <Bot className="h-5 w-5" />
                            تكوين الذكاء الاصطناعي
                        </CardTitle>
                        <CardDescription>
                            تكوين ردود الذكاء الاصطناعي وإعدادات RAG.
                        </CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-4">
                        <div className="flex items-center justify-between rounded-lg border p-4">
                            <div className="space-y-0.5">
                                <Label className="text-base">تمكين ردود الذكاء الاصطناعي</Label>
                                <div className="text-sm text-muted-foreground">
                                    السماح للذكاء الاصطناعي بصياغة ردود بناءً على قاعدة المعرفة.
                                </div>
                            </div>
                            <Switch checked={aiEnabled} onCheckedChange={setAiEnabled} />
                        </div>

                        <div className="space-y-2">
                            <Label>حد الثقة</Label>
                            <div className="flex items-center gap-4">
                                <Input type="range" min="0" max="100" defaultValue="75" className="w-full" />
                                <span className="w-12 text-sm font-medium">75%</span>
                            </div>
                            <p className="text-xs text-muted-foreground">
                                الحد الأدنى لدرجة الثقة المطلوبة للذكاء الاصطناعي لاقتراح إجابة.
                            </p>
                        </div>
                    </CardContent>
                </Card>

                <Card>
                    <CardHeader>
                        <CardTitle>استخدام التخزين</CardTitle>
                        <CardDescription>
                            استخدام قاعدة بيانات المتجهات وتخزين الملفات.
                        </CardDescription>
                    </CardHeader>
                    <CardContent>
                        <div className="space-y-4">
                            <div className="space-y-2">
                                <div className="flex items-center justify-between text-sm">
                                    <span>فهرس المتجهات</span>
                                    <span className="font-medium">1,240 متجه</span>
                                </div>
                                <div className="h-2 w-full rounded-full bg-secondary">
                                    <div className="h-2 w-[45%] rounded-full bg-primary" />
                                </div>
                            </div>
                            <div className="space-y-2">
                                <div className="flex items-center justify-between text-sm">
                                    <span>مساحة تخزين الملفات</span>
                                    <span className="font-medium">2.5 ميجابايت / 100 ميجابايت</span>
                                </div>
                                <div className="h-2 w-full rounded-full bg-secondary">
                                    <div className="h-2 w-[2.5%] rounded-full bg-primary" />
                                </div>
                            </div>
                        </div>
                    </CardContent>
                </Card>
            </div>

            <Card>
                <CardHeader>
                    <div className="flex items-center justify-between">
                        <div>
                            <CardTitle>مستندات قاعدة المعرفة</CardTitle>
                            <CardDescription>
                                رفع المستندات لتدريب الذكاء الاصطناعي. التنسيقات المدعومة: PDF، DOCX، TXT.
                            </CardDescription>
                        </div>
                        <div className="flex gap-2">
                            <Button variant="outline">
                                <RefreshCw className="ms-2 h-4 w-4" />
                                إعادة فهرسة الكل
                            </Button>
                            <Button>
                                <Upload className="ms-2 h-4 w-4" />
                                رفع مستند
                            </Button>
                        </div>
                    </div>
                </CardHeader>
                <CardContent>
                    <DataTable
                        columns={columns}
                        data={mockDocuments}
                        searchKey="name"
                    />
                </CardContent>
            </Card>
        </div>
    )
}
