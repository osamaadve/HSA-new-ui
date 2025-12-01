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
    const [aiEnabled, setAiEnabled] = useState(true)

    const columns: ColumnDef<Document>[] = [
        {
            accessorKey: "name",
            header: "File Name",
            cell: ({ row }) => (
                <div className="flex items-center gap-2">
                    <FileText className="h-4 w-4 text-muted-foreground" />
                    <span className="font-medium">{row.original.name}</span>
                </div>
            ),
        },
        {
            accessorKey: "size",
            header: "Size",
        },
        {
            accessorKey: "status",
            header: "Status",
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
                        {status}
                    </Badge>
                )
            },
        },
        {
            accessorKey: "uploaded_at",
            header: "Uploaded",
            cell: ({ row }) => new Date(row.original.uploaded_at).toLocaleDateString(),
        },
        {
            id: "actions",
            cell: () => (
                <div className="flex justify-end">
                    <Button variant="ghost" size="icon" className="text-destructive">
                        <Trash2 className="h-4 w-4" />
                    </Button>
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
                            AI Configuration
                        </CardTitle>
                        <CardDescription>
                            Configure AI responses and RAG settings.
                        </CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-4">
                        <div className="flex items-center justify-between rounded-lg border p-4">
                            <div className="space-y-0.5">
                                <Label className="text-base">Enable AI Responses</Label>
                                <div className="text-sm text-muted-foreground">
                                    Allow AI to draft responses based on knowledge base.
                                </div>
                            </div>
                            <Switch checked={aiEnabled} onCheckedChange={setAiEnabled} />
                        </div>

                        <div className="space-y-2">
                            <Label>Confidence Threshold</Label>
                            <div className="flex items-center gap-4">
                                <Input type="range" min="0" max="100" defaultValue="75" className="w-full" />
                                <span className="w-12 text-sm font-medium">75%</span>
                            </div>
                            <p className="text-xs text-muted-foreground">
                                Minimum confidence score required for AI to suggest an answer.
                            </p>
                        </div>
                    </CardContent>
                </Card>

                <Card>
                    <CardHeader>
                        <CardTitle>Storage Usage</CardTitle>
                        <CardDescription>
                            Vector database and file storage usage.
                        </CardDescription>
                    </CardHeader>
                    <CardContent>
                        <div className="space-y-4">
                            <div className="space-y-2">
                                <div className="flex items-center justify-between text-sm">
                                    <span>Vector Index</span>
                                    <span className="font-medium">1,240 vectors</span>
                                </div>
                                <div className="h-2 w-full rounded-full bg-secondary">
                                    <div className="h-2 w-[45%] rounded-full bg-primary" />
                                </div>
                            </div>
                            <div className="space-y-2">
                                <div className="flex items-center justify-between text-sm">
                                    <span>File Storage</span>
                                    <span className="font-medium">2.5 MB / 100 MB</span>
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
                            <CardTitle>Knowledge Base Documents</CardTitle>
                            <CardDescription>
                                Upload documents to train the AI. Supported formats: PDF, DOCX, TXT.
                            </CardDescription>
                        </div>
                        <div className="flex gap-2">
                            <Button variant="outline">
                                <RefreshCw className="mr-2 h-4 w-4" />
                                Re-index All
                            </Button>
                            <Button>
                                <Upload className="mr-2 h-4 w-4" />
                                Upload Document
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
