"use client"

import { useState, useEffect, useCallback } from "react"
import { createSupabaseClient } from "@/lib/supabase"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Skeleton } from "@/components/ui/skeleton"
import { Checkbox } from "@/components/ui/checkbox"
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
    Users,
    ArrowRight,
    Plus,
    Search,
    Trash2,
    Loader2,
    UserPlus,
    Phone,
    Mail,
} from "lucide-react"
import { useToast } from "@/components/ui/use-toast"
import { useRouter, useParams } from "next/navigation"

// =====================================================
// TYPES
// =====================================================

interface ContactList {
    id: string
    name: string
    description: string | null
    list_type: string
    contact_count: number
}

interface Member {
    id: string
    user_id: string | null
    phone_number: string | null
    email: string | null
    display_name: string | null
    is_subscribed: boolean
    tags: string[]
    created_at: string
}

// =====================================================
// MAIN COMPONENT
// =====================================================

export default function ContactListDetailPage() {
    const params = useParams()
    const listId = params.listId as string

    const [list, setList] = useState<ContactList | null>(null)
    const [members, setMembers] = useState<Member[]>([])
    const [loading, setLoading] = useState(true)
    const [tenantId, setTenantId] = useState<string | null>(null)
    const [searchQuery, setSearchQuery] = useState("")
    const [selectedMembers, setSelectedMembers] = useState<Set<string>>(new Set())
    const [deleting, setDeleting] = useState(false)

    // Add member dialog
    const [addDialogOpen, setAddDialogOpen] = useState(false)
    const [newMemberPhone, setNewMemberPhone] = useState("")
    const [newMemberEmail, setNewMemberEmail] = useState("")
    const [newMemberName, setNewMemberName] = useState("")
    const [adding, setAdding] = useState(false)

    const { toast } = useToast()
    const router = useRouter()
    const supabase = createSupabaseClient()

    // =====================================================
    // FETCH DATA
    // =====================================================

    const fetchData = useCallback(async () => {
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

            // Fetch list details
            const listResponse = await fetch(`/api/contact-lists/${listId}?tenantId=${userData.tenant_id}`)
            if (listResponse.ok) {
                const data = await listResponse.json()
                setList(data.list)
            }

            // Fetch members
            const membersResponse = await fetch(
                `/api/contact-lists/${listId}/members?tenantId=${userData.tenant_id}&limit=200`
            )
            if (membersResponse.ok) {
                const data = await membersResponse.json()
                setMembers(data.members || [])
            }

        } catch (err) {
            console.error("Error fetching data:", err)
            toast({
                variant: "destructive",
                title: "خطأ",
                description: "فشل في تحميل البيانات",
            })
        } finally {
            setLoading(false)
        }
    }, [supabase, listId, toast])

    useEffect(() => {
        fetchData()
    }, [fetchData])

    // =====================================================
    // ADD MEMBER
    // =====================================================

    const handleAddMember = async () => {
        if (!tenantId) return
        if (!newMemberPhone && !newMemberEmail) {
            toast({
                variant: "destructive",
                title: "خطأ",
                description: "يرجى إدخال رقم الهاتف أو البريد الإلكتروني",
            })
            return
        }

        setAdding(true)

        try {
            const response = await fetch(`/api/contact-lists/${listId}/members`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    tenant_id: tenantId,
                    members: [{
                        phone_number: newMemberPhone || undefined,
                        email: newMemberEmail || undefined,
                        display_name: newMemberName || undefined,
                    }],
                }),
            })

            const data = await response.json()

            if (!response.ok) throw new Error(data.error)

            toast({
                title: "تمت الإضافة",
                description: `تمت إضافة ${data.added_count} جهة اتصال`,
            })

            setAddDialogOpen(false)
            setNewMemberPhone("")
            setNewMemberEmail("")
            setNewMemberName("")
            fetchData()

        } catch (err) {
            toast({
                variant: "destructive",
                title: "خطأ",
                description: err instanceof Error ? err.message : "فشل في إضافة جهة الاتصال",
            })
        } finally {
            setAdding(false)
        }
    }

    // =====================================================
    // DELETE MEMBERS
    // =====================================================

    const handleDeleteSelected = async () => {
        if (!tenantId || selectedMembers.size === 0) return
        setDeleting(true)

        try {
            const response = await fetch(`/api/contact-lists/${listId}/members`, {
                method: "DELETE",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    tenant_id: tenantId,
                    member_ids: Array.from(selectedMembers),
                }),
            })

            const data = await response.json()

            if (!response.ok) throw new Error(data.error)

            toast({
                title: "تم الحذف",
                description: `تم حذف ${data.removed_count} جهة اتصال`,
            })

            setSelectedMembers(new Set())
            fetchData()

        } catch (err) {
            toast({
                variant: "destructive",
                title: "خطأ",
                description: err instanceof Error ? err.message : "فشل في حذف جهات الاتصال",
            })
        } finally {
            setDeleting(false)
        }
    }

    // =====================================================
    // SELECTION
    // =====================================================

    const toggleSelectAll = () => {
        if (selectedMembers.size === filteredMembers.length) {
            setSelectedMembers(new Set())
        } else {
            setSelectedMembers(new Set(filteredMembers.map(m => m.id)))
        }
    }

    const toggleSelect = (memberId: string) => {
        const newSelected = new Set(selectedMembers)
        if (newSelected.has(memberId)) {
            newSelected.delete(memberId)
        } else {
            newSelected.add(memberId)
        }
        setSelectedMembers(newSelected)
    }

    // =====================================================
    // FILTER
    // =====================================================

    const filteredMembers = members.filter(m => {
        const query = searchQuery.toLowerCase()
        return (
            m.display_name?.toLowerCase().includes(query) ||
            m.phone_number?.includes(query) ||
            m.email?.toLowerCase().includes(query)
        )
    })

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

    if (!list) {
        return (
            <div className="container mx-auto py-6 text-center">
                <p className="text-muted-foreground">القائمة غير موجودة</p>
                <Button variant="link" onClick={() => router.push("/manager-contact-lists")}>
                    العودة للقوائم
                </Button>
            </div>
        )
    }

    return (
        <div className="container mx-auto py-6 space-y-6">
            {/* Header */}
            <div className="flex items-center justify-between">
                <div className="flex items-center gap-4">
                    <Button variant="ghost" size="icon" onClick={() => router.push("/manager-contact-lists")}>
                        <ArrowRight className="h-5 w-5" />
                    </Button>
                    <div>
                        <h1 className="text-2xl font-bold flex items-center gap-2">
                            <Users className="h-6 w-6 text-primary" />
                            {list.name}
                        </h1>
                        {list.description && (
                            <p className="text-muted-foreground">{list.description}</p>
                        )}
                    </div>
                </div>

                <div className="flex gap-2">
                    {selectedMembers.size > 0 && (
                        <Button variant="destructive" onClick={handleDeleteSelected} disabled={deleting}>
                            {deleting && <Loader2 className="h-4 w-4 animate-spin ml-2" />}
                            <Trash2 className="h-4 w-4 ml-2" />
                            حذف المحدد ({selectedMembers.size})
                        </Button>
                    )}

                    <Dialog open={addDialogOpen} onOpenChange={setAddDialogOpen}>
                        <DialogTrigger asChild>
                            <Button>
                                <UserPlus className="h-4 w-4 ml-2" />
                                إضافة جهة اتصال
                            </Button>
                        </DialogTrigger>
                        <DialogContent>
                            <DialogHeader>
                                <DialogTitle>إضافة جهة اتصال</DialogTitle>
                                <DialogDescription>
                                    أضف جهة اتصال جديدة إلى القائمة
                                </DialogDescription>
                            </DialogHeader>

                            <div className="space-y-4 py-4">
                                <div className="space-y-2">
                                    <Label>الاسم (اختياري)</Label>
                                    <Input
                                        placeholder="اسم جهة الاتصال"
                                        value={newMemberName}
                                        onChange={(e) => setNewMemberName(e.target.value)}
                                    />
                                </div>

                                <div className="space-y-2">
                                    <Label>رقم الهاتف</Label>
                                    <Input
                                        placeholder="+966501234567"
                                        value={newMemberPhone}
                                        onChange={(e) => setNewMemberPhone(e.target.value)}
                                        dir="ltr"
                                    />
                                </div>

                                <div className="space-y-2">
                                    <Label>البريد الإلكتروني</Label>
                                    <Input
                                        type="email"
                                        placeholder="email@example.com"
                                        value={newMemberEmail}
                                        onChange={(e) => setNewMemberEmail(e.target.value)}
                                        dir="ltr"
                                    />
                                </div>
                            </div>

                            <DialogFooter>
                                <Button variant="outline" onClick={() => setAddDialogOpen(false)}>
                                    إلغاء
                                </Button>
                                <Button
                                    onClick={handleAddMember}
                                    disabled={adding || (!newMemberPhone && !newMemberEmail)}
                                >
                                    {adding && <Loader2 className="h-4 w-4 animate-spin ml-2" />}
                                    إضافة
                                </Button>
                            </DialogFooter>
                        </DialogContent>
                    </Dialog>
                </div>
            </div>

            {/* Stats */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                <Card>
                    <CardContent className="pt-6">
                        <div className="text-center">
                            <p className="text-3xl font-bold">{list.contact_count}</p>
                            <p className="text-sm text-muted-foreground">إجمالي جهات الاتصال</p>
                        </div>
                    </CardContent>
                </Card>
                <Card>
                    <CardContent className="pt-6">
                        <div className="text-center">
                            <p className="text-3xl font-bold">
                                {members.filter(m => m.phone_number).length}
                            </p>
                            <p className="text-sm text-muted-foreground">لديهم رقم هاتف</p>
                        </div>
                    </CardContent>
                </Card>
                <Card>
                    <CardContent className="pt-6">
                        <div className="text-center">
                            <p className="text-3xl font-bold">
                                {members.filter(m => m.email).length}
                            </p>
                            <p className="text-sm text-muted-foreground">لديهم بريد إلكتروني</p>
                        </div>
                    </CardContent>
                </Card>
                <Card>
                    <CardContent className="pt-6">
                        <div className="text-center">
                            <p className="text-3xl font-bold">
                                {members.filter(m => m.is_subscribed).length}
                            </p>
                            <p className="text-sm text-muted-foreground">مشتركين</p>
                        </div>
                    </CardContent>
                </Card>
            </div>

            {/* Search */}
            <Card>
                <CardContent className="pt-6">
                    <div className="relative">
                        <Search className="absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                        <Input
                            placeholder="بحث في جهات الاتصال..."
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            className="pr-10"
                        />
                    </div>
                </CardContent>
            </Card>

            {/* Members Table */}
            <Card>
                <CardHeader>
                    <CardTitle>جهات الاتصال ({filteredMembers.length})</CardTitle>
                </CardHeader>
                <CardContent>
                    {filteredMembers.length === 0 ? (
                        <div className="text-center py-12 text-muted-foreground">
                            <Users className="h-12 w-12 mx-auto mb-4 opacity-50" />
                            <p>لا توجد جهات اتصال</p>
                            <Button variant="link" onClick={() => setAddDialogOpen(true)}>
                                إضافة جهة اتصال
                            </Button>
                        </div>
                    ) : (
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead className="w-[50px]">
                                        <Checkbox
                                            checked={selectedMembers.size === filteredMembers.length && filteredMembers.length > 0}
                                            onCheckedChange={toggleSelectAll}
                                        />
                                    </TableHead>
                                    <TableHead>الاسم</TableHead>
                                    <TableHead>رقم الهاتف</TableHead>
                                    <TableHead>البريد الإلكتروني</TableHead>
                                    <TableHead>الحالة</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {filteredMembers.map((member) => (
                                    <TableRow key={member.id}>
                                        <TableCell>
                                            <Checkbox
                                                checked={selectedMembers.has(member.id)}
                                                onCheckedChange={() => toggleSelect(member.id)}
                                            />
                                        </TableCell>
                                        <TableCell>
                                            <p className="font-medium">
                                                {member.display_name || "—"}
                                            </p>
                                        </TableCell>
                                        <TableCell>
                                            {member.phone_number ? (
                                                <div className="flex items-center gap-2">
                                                    <Phone className="h-4 w-4 text-muted-foreground" />
                                                    <span dir="ltr">{member.phone_number}</span>
                                                </div>
                                            ) : (
                                                <span className="text-muted-foreground">—</span>
                                            )}
                                        </TableCell>
                                        <TableCell>
                                            {member.email ? (
                                                <div className="flex items-center gap-2">
                                                    <Mail className="h-4 w-4 text-muted-foreground" />
                                                    <span dir="ltr">{member.email}</span>
                                                </div>
                                            ) : (
                                                <span className="text-muted-foreground">—</span>
                                            )}
                                        </TableCell>
                                        <TableCell>
                                            <Badge variant={member.is_subscribed ? "default" : "secondary"}>
                                                {member.is_subscribed ? "مشترك" : "غير مشترك"}
                                            </Badge>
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
