"use client"

import { useState, useEffect, useCallback } from "react"
import { createSupabaseClient } from "@/lib/supabase"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Skeleton } from "@/components/ui/skeleton"
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from "@/components/ui/table-primitives"
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
    DialogTrigger,
} from "@/components/ui/dialog"
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import {
    Users,
    Plus,
    Search,
    MoreHorizontal,
    Eye,
    Trash2,
    Upload,
    Loader2,
    UserPlus,
} from "lucide-react"
import { useToast } from "@/components/ui/use-toast"
import { useRouter } from "next/navigation"
import { formatDistanceToNow } from "date-fns"
import { ar } from "date-fns/locale"

// =====================================================
// TYPES
// =====================================================

interface ContactList {
    id: string
    name: string
    description: string | null
    list_type: "manual" | "dynamic" | "import"
    contact_count: number
    is_active: boolean
    created_at: string
    updated_at: string
}

const LIST_TYPE_LABELS: Record<string, string> = {
    manual: "يدوية",
    dynamic: "ديناميكية",
    import: "مستوردة",
}

// =====================================================
// MAIN COMPONENT
// =====================================================

export default function ContactListsPage() {
    const [lists, setLists] = useState<ContactList[]>([])
    const [loading, setLoading] = useState(true)
    const [tenantId, setTenantId] = useState<string | null>(null)
    const [userId, setUserId] = useState<string | null>(null)
    const [searchQuery, setSearchQuery] = useState("")
    const [actionLoading, setActionLoading] = useState<string | null>(null)

    // Create dialog state
    const [createDialogOpen, setCreateDialogOpen] = useState(false)
    const [newListName, setNewListName] = useState("")
    const [newListDescription, setNewListDescription] = useState("")
    const [creating, setCreating] = useState(false)

    const { toast } = useToast()
    const router = useRouter()
    const supabase = createSupabaseClient()

    // =====================================================
    // FETCH LISTS
    // =====================================================

    const fetchLists = useCallback(async () => {
        try {
            const { data: { user } } = await supabase.auth.getUser()
            if (!user) return

            const { data: userData } = await supabase
                .from("users")
                .select("tenant_id")
                .eq("id", user.id)
                .single()

            if (!userData?.tenant_id) return
            setTenantId(userData.tenant_id)
            setUserId(user.id)

            const response = await fetch(`/api/contact-lists?tenantId=${userData.tenant_id}`)

            if (!response.ok) throw new Error("Failed to fetch lists")

            const data = await response.json()
            setLists(data.lists || [])

        } catch (err) {
            console.error("Error fetching lists:", err)
            toast({
                variant: "destructive",
                title: "خطأ",
                description: "فشل في تحميل القوائم",
            })
        } finally {
            setLoading(false)
        }
    }, [supabase, toast])

    useEffect(() => {
        fetchLists()
    }, [fetchLists])

    // =====================================================
    // CREATE LIST
    // =====================================================

    const handleCreate = async () => {
        if (!tenantId || !newListName.trim()) return
        setCreating(true)

        try {
            const response = await fetch("/api/contact-lists", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    tenant_id: tenantId,
                    name: newListName,
                    description: newListDescription || null,
                    list_type: "manual",
                    created_by: userId,
                }),
            })

            const data = await response.json()

            if (!response.ok) throw new Error(data.error)

            toast({
                title: "تم الإنشاء",
                description: "تم إنشاء القائمة بنجاح",
            })

            setCreateDialogOpen(false)
            setNewListName("")
            setNewListDescription("")
            fetchLists()

        } catch (err) {
            toast({
                variant: "destructive",
                title: "خطأ",
                description: err instanceof Error ? err.message : "فشل في إنشاء القائمة",
            })
        } finally {
            setCreating(false)
        }
    }

    // =====================================================
    // DELETE LIST
    // =====================================================

    const handleDelete = async (listId: string) => {
        if (!tenantId) return
        setActionLoading(listId)

        try {
            const response = await fetch(`/api/contact-lists/${listId}?tenantId=${tenantId}`, {
                method: "DELETE",
            })

            if (!response.ok) {
                const data = await response.json()
                throw new Error(data.error)
            }

            toast({
                title: "تم الحذف",
                description: "تم حذف القائمة",
            })

            fetchLists()

        } catch (err) {
            toast({
                variant: "destructive",
                title: "خطأ",
                description: err instanceof Error ? err.message : "فشل في حذف القائمة",
            })
        } finally {
            setActionLoading(null)
        }
    }

    // =====================================================
    // FILTER
    // =====================================================

    const filteredLists = lists.filter(l =>
        l.name.toLowerCase().includes(searchQuery.toLowerCase())
    )

    // =====================================================
    // RENDER
    // =====================================================

    if (loading) {
        return (
            <div className="container mx-auto py-6 space-y-6">
                <Skeleton className="h-10 w-64" />
                <Skeleton className="h-[500px] w-full" />
            </div>
        )
    }

    return (
        <div className="container mx-auto py-6 space-y-6">
            {/* Header */}
            <div className="flex items-center justify-between">
                <div>
                    <h1 className="text-2xl font-bold flex items-center gap-2">
                        <Users className="h-6 w-6 text-primary" />
                        قوائم جهات الاتصال
                    </h1>
                    <p className="text-muted-foreground">
                        إدارة قوائم المستلمين للحملات الجماعية
                    </p>
                </div>

                <div className="flex gap-2">
                    <Button variant="outline" onClick={() => router.push("/manager-contact-lists/import")}>
                        <Upload className="h-4 w-4 ml-2" />
                        استيراد CSV
                    </Button>

                    <Dialog open={createDialogOpen} onOpenChange={setCreateDialogOpen}>
                        <DialogTrigger asChild>
                            <Button>
                                <Plus className="h-4 w-4 ml-2" />
                                قائمة جديدة
                            </Button>
                        </DialogTrigger>
                        <DialogContent>
                            <DialogHeader>
                                <DialogTitle>إنشاء قائمة جديدة</DialogTitle>
                                <DialogDescription>
                                    أنشئ قائمة جهات اتصال جديدة لاستخدامها في الحملات
                                </DialogDescription>
                            </DialogHeader>

                            <div className="space-y-4 py-4">
                                <div className="space-y-2">
                                    <Label>اسم القائمة *</Label>
                                    <Input
                                        placeholder="مثال: عملاء VIP"
                                        value={newListName}
                                        onChange={(e) => setNewListName(e.target.value)}
                                    />
                                </div>

                                <div className="space-y-2">
                                    <Label>الوصف (اختياري)</Label>
                                    <Textarea
                                        placeholder="وصف مختصر للقائمة..."
                                        value={newListDescription}
                                        onChange={(e) => setNewListDescription(e.target.value)}
                                        rows={2}
                                    />
                                </div>
                            </div>

                            <DialogFooter>
                                <Button variant="outline" onClick={() => setCreateDialogOpen(false)}>
                                    إلغاء
                                </Button>
                                <Button onClick={handleCreate} disabled={creating || !newListName.trim()}>
                                    {creating && <Loader2 className="h-4 w-4 animate-spin ml-2" />}
                                    إنشاء
                                </Button>
                            </DialogFooter>
                        </DialogContent>
                    </Dialog>
                </div>
            </div>

            {/* Search */}
            <Card>
                <CardContent className="pt-6">
                    <div className="relative">
                        <Search className="absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                        <Input
                            placeholder="بحث في القوائم..."
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            className="pr-10"
                        />
                    </div>
                </CardContent>
            </Card>

            {/* Lists Table */}
            <Card>
                <CardHeader>
                    <CardTitle>القوائم ({filteredLists.length})</CardTitle>
                </CardHeader>
                <CardContent>
                    {filteredLists.length === 0 ? (
                        <div className="text-center py-12 text-muted-foreground">
                            <Users className="h-12 w-12 mx-auto mb-4 opacity-50" />
                            <p>لا توجد قوائم</p>
                            <Button variant="link" onClick={() => setCreateDialogOpen(true)}>
                                إنشاء قائمة جديدة
                            </Button>
                        </div>
                    ) : (
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead>الاسم</TableHead>
                                    <TableHead>النوع</TableHead>
                                    <TableHead>جهات الاتصال</TableHead>
                                    <TableHead>الحالة</TableHead>
                                    <TableHead>آخر تحديث</TableHead>
                                    <TableHead className="w-[50px]"></TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {filteredLists.map((list) => (
                                    <TableRow key={list.id}>
                                        <TableCell>
                                            <div>
                                                <p className="font-medium">{list.name}</p>
                                                {list.description && (
                                                    <p className="text-sm text-muted-foreground line-clamp-1">
                                                        {list.description}
                                                    </p>
                                                )}
                                            </div>
                                        </TableCell>
                                        <TableCell>
                                            <Badge variant="outline">
                                                {LIST_TYPE_LABELS[list.list_type] || list.list_type}
                                            </Badge>
                                        </TableCell>
                                        <TableCell>
                                            <div className="flex items-center gap-2">
                                                <Users className="h-4 w-4 text-muted-foreground" />
                                                {list.contact_count.toLocaleString()}
                                            </div>
                                        </TableCell>
                                        <TableCell>
                                            <Badge variant={list.is_active ? "default" : "secondary"}>
                                                {list.is_active ? "نشطة" : "غير نشطة"}
                                            </Badge>
                                        </TableCell>
                                        <TableCell>
                                            <span className="text-sm">
                                                {formatDistanceToNow(new Date(list.updated_at), {
                                                    addSuffix: true,
                                                    locale: ar,
                                                })}
                                            </span>
                                        </TableCell>
                                        <TableCell>
                                            <DropdownMenu>
                                                <DropdownMenuTrigger asChild>
                                                    <Button
                                                        variant="ghost"
                                                        size="icon"
                                                        disabled={actionLoading === list.id}
                                                    >
                                                        {actionLoading === list.id ? (
                                                            <Loader2 className="h-4 w-4 animate-spin" />
                                                        ) : (
                                                            <MoreHorizontal className="h-4 w-4" />
                                                        )}
                                                    </Button>
                                                </DropdownMenuTrigger>
                                                <DropdownMenuContent align="end">
                                                    <DropdownMenuItem
                                                        onClick={() => router.push(`/manager-contact-lists/${list.id}`)}
                                                    >
                                                        <Eye className="h-4 w-4 ml-2" />
                                                        عرض الأعضاء
                                                    </DropdownMenuItem>
                                                    <DropdownMenuItem
                                                        onClick={() => router.push(`/manager-contact-lists/${list.id}`)}
                                                    >
                                                        <UserPlus className="h-4 w-4 ml-2" />
                                                        إضافة أعضاء
                                                    </DropdownMenuItem>
                                                    <DropdownMenuItem
                                                        onClick={() => handleDelete(list.id)}
                                                        className="text-destructive"
                                                    >
                                                        <Trash2 className="h-4 w-4 ml-2" />
                                                        حذف
                                                    </DropdownMenuItem>
                                                </DropdownMenuContent>
                                            </DropdownMenu>
                                        </TableCell>
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                    )}
                </CardContent>
            </Card>
        </div>
    )
}
