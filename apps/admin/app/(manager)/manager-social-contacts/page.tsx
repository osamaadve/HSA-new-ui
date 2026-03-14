"use client"

import { useState, useEffect, useCallback } from "react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Skeleton } from "@/components/ui/skeleton"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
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
} from "@/components/ui/dialog"
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select"
import {
    Users,
    Search,
    MoreHorizontal,
    Eye,
    Loader2,
    UserPlus,
    RefreshCw,
    ChevronLeft,
    ChevronRight,
    Phone,
    MessageCircle,
    Instagram,
    Send,
    Music2,
    MessageSquare,
    ShieldCheck,
    ListPlus,
    Download,
    BarChart3,
    UserCheck,
    Mail,
} from "lucide-react"
import { useToast } from "@/components/ui/use-toast"
import { ContactTierBadge, deriveTier } from "@/components/contacts/ContactTierBadge"
import { useRouter } from "next/navigation"
import { formatDistanceToNow } from "date-fns"
import { ar } from "date-fns/locale"
import { cn } from "@/lib/utils"

// =====================================================
// TYPES
// =====================================================

interface SocialContact {
    platform: string
    contact_id: string
    platform_identifier: string
    display_name: string | null
    user_id: string | null
    auth_status: string
    total_messages: number
    total_sessions: number
    last_message_at: string | null
    last_user_message_at: string | null
    profile_pic_url: string | null
    username: string | null
    phone: string | null
    email: string | null
    created_at: string
    linked_user_name: string | null
    linked_user_email: string | null
}

interface PlatformStats {
    platform: string
    total_contacts: number
    authenticated_contacts: number
    active_last_7_days: number
    active_last_30_days: number
    with_user_account: number
}

interface ContactList {
    id: string
    name: string
    contact_count: number
}

// =====================================================
// PLATFORM CONFIG
// =====================================================

const platformConfig: Record<string, {
    icon: typeof MessageCircle
    color: string
    bgColor: string
    borderColor: string
    label: string
}> = {
    whatsapp: {
        icon: Phone,
        color: "text-green-600",
        bgColor: "bg-green-50 dark:bg-green-950/30",
        borderColor: "border-green-200 dark:border-green-800",
        label: "واتساب",
    },
    messenger: {
        icon: MessageCircle,
        color: "text-blue-600",
        bgColor: "bg-blue-50 dark:bg-blue-950/30",
        borderColor: "border-blue-200 dark:border-blue-800",
        label: "ماسنجر",
    },
    instagram: {
        icon: Instagram,
        color: "text-pink-600",
        bgColor: "bg-pink-50 dark:bg-pink-950/30",
        borderColor: "border-pink-200 dark:border-pink-800",
        label: "انستغرام",
    },
    telegram: {
        icon: Send,
        color: "text-sky-600",
        bgColor: "bg-sky-50 dark:bg-sky-950/30",
        borderColor: "border-sky-200 dark:border-sky-800",
        label: "تليجرام",
    },
    tiktok: {
        icon: Music2,
        color: "text-gray-900 dark:text-gray-100",
        bgColor: "bg-gray-50 dark:bg-gray-950/30",
        borderColor: "border-gray-200 dark:border-gray-700",
        label: "تيك توك",
    },
}

function PlatformIcon({ platform, className }: { platform: string; className?: string }) {
    const config = platformConfig[platform]
    if (!config) return <MessageSquare className={className} />
    const Icon = config.icon
    return <Icon className={cn(className, config.color)} />
}

function PlatformBadge({ platform }: { platform: string }) {
    const config = platformConfig[platform]
    if (!config) return <Badge variant="secondary">{platform}</Badge>
    return (
        <Badge variant="outline" className={cn("gap-1.5 font-medium", config.bgColor, config.borderColor)}>
            <PlatformIcon platform={platform} className="h-3 w-3" />
            {config.label}
        </Badge>
    )
}

// =====================================================
// MAIN COMPONENT
// =====================================================

export default function SocialContactsPage() {
    const [contacts, setContacts] = useState<SocialContact[]>([])
    const [stats, setStats] = useState<PlatformStats[]>([])
    const [loading, setLoading] = useState(true)
    const [refreshing, setRefreshing] = useState(false)

    // Pagination
    const [page, setPage] = useState(1)
    const [totalPages, setTotalPages] = useState(1)
    const [totalCount, setTotalCount] = useState(0)

    // Filters
    const [searchQuery, setSearchQuery] = useState("")
    const [debouncedSearch, setDebouncedSearch] = useState("")
    const [selectedPlatform, setSelectedPlatform] = useState("all")
    const [selectedAuthStatus, setSelectedAuthStatus] = useState("all")
    const [hasUserFilter, setHasUserFilter] = useState<string>("all")

    // Bulk selection
    const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set())

    // Convert dialog
    const [convertOpen, setConvertOpen] = useState(false)
    const [convertContact, setConvertContact] = useState<SocialContact | null>(null)
    const [convertEmail, setConvertEmail] = useState("")
    const [convertName, setConvertName] = useState("")
    const [converting, setConverting] = useState(false)

    // Add to list dialog
    const [addToListOpen, setAddToListOpen] = useState(false)
    const [availableLists, setAvailableLists] = useState<ContactList[]>([])
    const [selectedListId, setSelectedListId] = useState("")
    const [addingToList, setAddingToList] = useState(false)

    // Detail dialog
    const [detailOpen, setDetailOpen] = useState(false)
    const [detailContact, setDetailContact] = useState<SocialContact | null>(null)
    const [detailLoading, setDetailLoading] = useState(false)
    const [detailInterests, setDetailInterests] = useState<Array<Record<string, unknown>>>([])
    const [detailTemplateHistory, setDetailTemplateHistory] = useState<Array<{
        id: string
        channel: string
        template_name: string
        template_category: string | null
        message_type: string
        broadcast_name: string | null
        status: string
        sent_at: string
        delivered_at: string | null
        read_at: string | null
        error_message: string | null
    }>>([])
    const [detailTemplateStats, setDetailTemplateStats] = useState<{
        total_messages: number
        marketing_messages: number
        utility_messages: number
        broadcast_messages: number
        ai_chat_messages: number
        delivered_count: number
        failed_count: number
        last_template_sent_at: string | null
        last_marketing_sent_at: string | null
    } | null>(null)

    const { toast } = useToast()
    const router = useRouter()

    // =====================================================
    // DEBOUNCE SEARCH
    // =====================================================

    useEffect(() => {
        const timer = setTimeout(() => setDebouncedSearch(searchQuery), 400)
        return () => clearTimeout(timer)
    }, [searchQuery])

    useEffect(() => { setPage(1) }, [selectedPlatform, debouncedSearch, selectedAuthStatus, hasUserFilter])

    // =====================================================
    // FETCH CONTACTS
    const fetchContacts = useCallback(async (isRefresh = false) => {
        try {
            if (isRefresh) setRefreshing(true)
            else setLoading(true)

            const params = new URLSearchParams()
            if (selectedPlatform !== "all") params.set("platform", selectedPlatform)
            if (debouncedSearch) params.set("search", debouncedSearch)
            if (selectedAuthStatus !== "all") params.set("auth_status", selectedAuthStatus)
            if (hasUserFilter === "yes") params.set("has_user", "true")
            if (hasUserFilter === "no") params.set("has_user", "false")
            params.set("page", page.toString())
            params.set("limit", "30")

            const response = await fetch(`/api/manager/social-contacts?${params}`)
            if (!response.ok) throw new Error("Failed to load contacts")

            const data = await response.json()
            setContacts(data.data || [])
            setTotalPages(data.meta?.totalPages || 1)
            setTotalCount(data.meta?.total || 0)
        } catch (error) {
            console.error("Error loading contacts:", error)
            setContacts([])
        } finally {
            setLoading(false)
            setRefreshing(false)
        }
    }, [selectedPlatform, debouncedSearch, selectedAuthStatus, hasUserFilter, page, setRefreshing])

    useEffect(() => { fetchContacts() }, [fetchContacts])

    // =====================================================
    // FETCH STATS
    // =====================================================

    const fetchStats = useCallback(async () => {
        try {
            const response = await fetch("/api/manager/social-contacts/stats")
            if (response.ok) {
                const data = await response.json()
                setStats(data.data || [])
            }
        } catch { /* non-critical */ }
    }, [])

    useEffect(() => { fetchStats() }, [fetchStats])

    // =====================================================
    // CONVERT TO USER
    // =====================================================

    const openConvertDialog = (contact: SocialContact) => {
        setConvertContact(contact)
        setConvertEmail(contact.email || contact.linked_user_email || "")
        setConvertName(contact.display_name || contact.linked_user_name || "")
        setConvertOpen(true)
    }

    const handleConvert = async () => {
        if (!convertContact || !convertEmail.trim()) return
        setConverting(true)

        try {
            const response = await fetch("/api/manager/social-contacts/convert", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    platform: convertContact.platform,
                    contact_id: convertContact.contact_id,
                    email: convertEmail.trim(),
                    full_name: convertName.trim() || undefined,
                }),
            })

            const data = await response.json()
            if (!data.success) throw new Error(data.error || "فشل في تحويل جهة الاتصال")

            toast({
                title: "تم التحويل بنجاح",
                description: `تم إنشاء حساب مستخدم لـ ${convertName || convertEmail}`,
            })

            setConvertOpen(false)
            setConvertContact(null)
            setConvertEmail("")
            setConvertName("")
            fetchContacts(true)
        } catch (err) {
            toast({
                variant: "destructive",
                title: "خطأ",
                description: err instanceof Error ? err.message : "فشل في التحويل",
            })
        } finally {
            setConverting(false)
        }
    }

    // =====================================================
    // ADD TO LIST
    // =====================================================

    const openAddToListDialog = async () => {
        setAddToListOpen(true)

        try {
            const response = await fetch(`/api/contact-lists`)
            if (response.ok) {
                const data = await response.json()
                setAvailableLists(data.lists || [])
            }
        } catch { /* */ }
    }

    const handleAddToList = async () => {
        if (!selectedListId || selectedIds.size === 0) return
        setAddingToList(true)

        try {
            // Parse selected IDs (format: "platform:contact_id")
            const selectedContacts = Array.from(selectedIds).map(id => {
                const [platform, contact_id] = id.split(":")
                return { platform, contact_id }
            })

            const response = await fetch(`/api/contact-lists/${selectedListId}/import-social`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    contacts: selectedContacts,
                }),
            })

            const data = await response.json()
            if (!data.success) throw new Error(data.error)

            toast({
                title: "تم الاستيراد",
                description: data.message || `تمت إضافة ${data.added_count} جهة اتصال`,
            })

            setAddToListOpen(false)
            setSelectedListId("")
            setSelectedIds(new Set())
        } catch (err) {
            toast({
                variant: "destructive",
                title: "خطأ",
                description: err instanceof Error ? err.message : "فشل في الإضافة",
            })
        } finally {
            setAddingToList(false)
        }
    }

    // =====================================================
    // VIEW DETAIL
    // =====================================================

    const openDetail = async (contact: SocialContact) => {
        setDetailContact(contact)
        setDetailOpen(true)
        setDetailLoading(true)
        setDetailTemplateHistory([])
        setDetailTemplateStats(null)

        try {
            // Fetch interests
            const response = await fetch(
                `/api/manager/social-contacts/${contact.contact_id}?platform=${contact.platform}`
            )
            if (response.ok) {
                const data = await response.json()
                setDetailInterests(data.interests || [])
            }

            // Fetch template message history
            const templateResponse = await fetch(
                `/api/manager/social-contacts/${contact.contact_id}/template-history?limit=10`
            )
            if (templateResponse.ok) {
                const templateData = await templateResponse.json()
                setDetailTemplateHistory(templateData.data || [])
                setDetailTemplateStats(templateData.stats || null)
            }
        } catch { /* */ }
        finally { setDetailLoading(false) }
    }

    // =====================================================
    // BULK SELECTION
    // =====================================================

    const toggleSelect = (id: string) => {
        setSelectedIds(prev => {
            const next = new Set(prev)
            if (next.has(id)) next.delete(id)
            else next.add(id)
            return next
        })
    }

    const toggleSelectAll = () => {
        if (selectedIds.size === contacts.length) {
            setSelectedIds(new Set())
        } else {
            setSelectedIds(new Set(contacts.map(c => `${c.platform}:${c.contact_id}`)))
        }
    }

    // =====================================================
    // COMPUTED
    // =====================================================

    const totalContacts = stats.reduce((sum, s) => sum + s.total_contacts, 0)
    const totalAuthenticated = stats.reduce((sum, s) => sum + s.with_user_account, 0)
    const totalActive7d = stats.reduce((sum, s) => sum + s.active_last_7_days, 0)

    // =====================================================
    // RENDER
    // =====================================================

    if (loading && !contacts.length) {
        return (
            <div className="container mx-auto py-6 space-y-6">
                <Skeleton className="h-10 w-80" />
                <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                    {[1, 2, 3, 4].map(i => <Skeleton key={i} className="h-24" />)}
                </div>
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
                        جهات الاتصال الاجتماعية
                    </h1>
                    <p className="text-muted-foreground">
                        عرض موحد لجميع جهات الاتصال عبر منصات التواصل الاجتماعي
                    </p>
                </div>

                <div className="flex gap-2">
                    <Button
                        variant="outline"
                        size="sm"
                        onClick={() => { fetchContacts(true); fetchStats() }}
                        disabled={refreshing}
                    >
                        <RefreshCw className={cn("h-4 w-4 ml-2", refreshing && "animate-spin")} />
                        تحديث
                    </Button>
                    <Button
                        variant="outline"
                        size="sm"
                        onClick={() => {
                            const params = new URLSearchParams()
                            if (selectedPlatform !== "all") params.set("platform", selectedPlatform)
                            if (selectedAuthStatus !== "all") params.set("auth_status", selectedAuthStatus)
                            if (hasUserFilter === "yes") params.set("has_user", "true")
                            if (hasUserFilter === "no") params.set("has_user", "false")
                            window.open(`/api/manager/social-contacts/export?${params}`, "_blank")
                        }}
                    >
                        <Download className="h-4 w-4 ml-2" />
                        تصدير CSV
                    </Button>
                    <Button variant="outline" size="sm" onClick={openAddToListDialog}>
                        <ListPlus className="h-4 w-4 ml-2" />
                        استيراد إلى قائمة
                    </Button>
                </div>
            </div>

            {/* Stats Cards */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                <Card>
                    <CardContent className="pt-6">
                        <div className="flex items-center justify-between">
                            <div>
                                <p className="text-sm text-muted-foreground">إجمالي جهات الاتصال</p>
                                <p className="text-2xl font-bold">{totalContacts.toLocaleString()}</p>
                            </div>
                            <Users className="h-8 w-8 text-muted-foreground/30" />
                        </div>
                    </CardContent>
                </Card>
                <Card>
                    <CardContent className="pt-6">
                        <div className="flex items-center justify-between">
                            <div>
                                <p className="text-sm text-muted-foreground">حسابات مفعلة</p>
                                <p className="text-2xl font-bold">{totalAuthenticated.toLocaleString()}</p>
                            </div>
                            <UserCheck className="h-8 w-8 text-muted-foreground/30" />
                        </div>
                    </CardContent>
                </Card>
                <Card>
                    <CardContent className="pt-6">
                        <div className="flex items-center justify-between">
                            <div>
                                <p className="text-sm text-muted-foreground">نشطون (7 أيام)</p>
                                <p className="text-2xl font-bold">{totalActive7d.toLocaleString()}</p>
                            </div>
                            <BarChart3 className="h-8 w-8 text-muted-foreground/30" />
                        </div>
                    </CardContent>
                </Card>
                <Card>
                    <CardContent className="pt-6">
                        <div className="flex flex-wrap gap-2">
                            {stats.map(s => (
                                <div key={s.platform} className="flex items-center gap-1.5">
                                    <PlatformIcon platform={s.platform} className="h-4 w-4" />
                                    <span className="text-sm font-medium">{s.total_contacts}</span>
                                </div>
                            ))}
                        </div>
                        <p className="text-xs text-muted-foreground mt-2">توزيع المنصات</p>
                    </CardContent>
                </Card>
            </div>

            {/* Filters */}
            <Card>
                <CardContent className="pt-6">
                    <div className="flex flex-wrap gap-3 items-end">
                        <div className="flex-1 min-w-[200px]">
                            <div className="relative">
                                <Search className="absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                                <Input
                                    placeholder="بحث بالاسم أو الرقم أو البريد..."
                                    value={searchQuery}
                                    onChange={(e) => setSearchQuery(e.target.value)}
                                    className="pr-10"
                                />
                            </div>
                        </div>

                        <Select value={selectedPlatform} onValueChange={setSelectedPlatform}>
                            <SelectTrigger className="w-[150px]">
                                <SelectValue placeholder="المنصة" />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="all">كل المنصات</SelectItem>
                                <SelectItem value="whatsapp">واتساب</SelectItem>
                                <SelectItem value="messenger">ماسنجر</SelectItem>
                                <SelectItem value="instagram">انستغرام</SelectItem>
                                <SelectItem value="telegram">تليجرام</SelectItem>
                                <SelectItem value="tiktok">تيك توك</SelectItem>
                            </SelectContent>
                        </Select>

                        <Select value={selectedAuthStatus} onValueChange={setSelectedAuthStatus}>
                            <SelectTrigger className="w-[160px]">
                                <SelectValue placeholder="حالة التوثيق" />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="all">كل الحالات</SelectItem>
                                <SelectItem value="authenticated">موثق</SelectItem>
                                <SelectItem value="unauthenticated">غير موثق</SelectItem>
                            </SelectContent>
                        </Select>

                        <Select value={hasUserFilter} onValueChange={setHasUserFilter}>
                            <SelectTrigger className="w-[150px]">
                                <SelectValue placeholder="حساب مستخدم" />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="all">الكل</SelectItem>
                                <SelectItem value="yes">له حساب</SelectItem>
                                <SelectItem value="no">بدون حساب</SelectItem>
                            </SelectContent>
                        </Select>
                    </div>
                </CardContent>
            </Card>

            {/* Contacts Table */}
            <Card>
                <CardHeader className="flex flex-row items-center justify-between pb-4">
                    <CardTitle className="text-lg">
                        جهات الاتصال ({totalCount.toLocaleString()})
                    </CardTitle>
                    {selectedIds.size > 0 && (
                        <div className="flex items-center gap-2">
                            <Badge variant="secondary">{selectedIds.size} محدد</Badge>
                            <Button size="sm" variant="outline" onClick={openAddToListDialog}>
                                <ListPlus className="h-4 w-4 ml-1" />
                                إضافة للقائمة
                            </Button>
                        </div>
                    )}
                </CardHeader>
                <CardContent>
                    {contacts.length === 0 && !loading ? (
                        <div className="text-center py-16 text-muted-foreground">
                            <Users className="h-12 w-12 mx-auto mb-4 opacity-50" />
                            <p className="text-lg">لا توجد جهات اتصال</p>
                            <p className="text-sm mt-1">ستظهر جهات الاتصال تلقائياً عندما يراسلك عملاء عبر منصات التواصل</p>
                        </div>
                    ) : (
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead className="w-[40px]">
                                        <Checkbox
                                            checked={contacts.length > 0 && selectedIds.size === contacts.length}
                                            onCheckedChange={toggleSelectAll}
                                        />
                                    </TableHead>
                                    <TableHead>جهة الاتصال</TableHead>
                                    <TableHead>المنصة</TableHead>
                                    <TableHead>الحالة</TableHead>
                                    <TableHead>الرسائل</TableHead>
                                    <TableHead>آخر نشاط</TableHead>
                                    <TableHead className="w-[50px]"></TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {contacts.map((contact) => {
                                    const key = `${contact.platform}:${contact.contact_id}`
                                    return (
                                        <TableRow key={key} className="cursor-pointer" onClick={() => openDetail(contact)}>
                                            <TableCell onClick={(e) => e.stopPropagation()}>
                                                <Checkbox
                                                    checked={selectedIds.has(key)}
                                                    onCheckedChange={() => toggleSelect(key)}
                                                />
                                            </TableCell>
                                            <TableCell>
                                                <div className="flex items-center gap-3">
                                                    <Avatar className="h-9 w-9">
                                                        <AvatarImage src={contact.profile_pic_url || undefined} />
                                                        <AvatarFallback className="text-xs">
                                                            {(contact.display_name || contact.platform_identifier || "?").slice(0, 2)}
                                                        </AvatarFallback>
                                                    </Avatar>
                                                    <div className="min-w-0">
                                                        <p className="font-medium truncate">
                                                            {contact.display_name || contact.username || contact.platform_identifier}
                                                        </p>
                                                        <p className="text-xs text-muted-foreground truncate">
                                                            {contact.phone || contact.username || contact.platform_identifier}
                                                        </p>
                                                    </div>
                                                </div>
                                            </TableCell>
                                            <TableCell>
                                                <PlatformBadge platform={contact.platform} />
                                            </TableCell>
                                            <TableCell>
                                                <ContactTierBadge tier={deriveTier(contact)} />
                                            </TableCell>
                                            <TableCell>
                                                <span className="text-sm font-medium">{contact.total_messages}</span>
                                                <span className="text-xs text-muted-foreground mr-1">رسالة</span>
                                            </TableCell>
                                            <TableCell>
                                                {contact.last_message_at ? (
                                                    <span className="text-sm text-muted-foreground">
                                                        {formatDistanceToNow(new Date(contact.last_message_at), {
                                                            addSuffix: true,
                                                            locale: ar,
                                                        })}
                                                    </span>
                                                ) : (
                                                    <span className="text-xs text-muted-foreground">—</span>
                                                )}
                                            </TableCell>
                                            <TableCell onClick={(e) => e.stopPropagation()}>
                                                <DropdownMenu>
                                                    <DropdownMenuTrigger asChild>
                                                        <Button variant="ghost" size="icon">
                                                            <MoreHorizontal className="h-4 w-4" />
                                                        </Button>
                                                    </DropdownMenuTrigger>
                                                    <DropdownMenuContent align="end">
                                                        <DropdownMenuItem onClick={() => openDetail(contact)}>
                                                            <Eye className="h-4 w-4 ml-2" />
                                                            عرض التفاصيل
                                                        </DropdownMenuItem>
                                                        {!contact.user_id && (
                                                            <DropdownMenuItem onClick={() => openConvertDialog(contact)}>
                                                                <UserPlus className="h-4 w-4 ml-2" />
                                                                تحويل لمستخدم
                                                            </DropdownMenuItem>
                                                        )}
                                                        <DropdownMenuSeparator />
                                                        <DropdownMenuItem onClick={openAddToListDialog}>
                                                            <ListPlus className="h-4 w-4 ml-2" />
                                                            إضافة لقائمة
                                                        </DropdownMenuItem>
                                                    </DropdownMenuContent>
                                                </DropdownMenu>
                                            </TableCell>
                                        </TableRow>
                                    )
                                })}
                            </TableBody>
                        </Table>
                    )}

                    {/* Pagination */}
                    {totalPages > 1 && (
                        <div className="flex items-center justify-between mt-4 pt-4 border-t">
                            <p className="text-sm text-muted-foreground">
                                صفحة {page} من {totalPages}
                            </p>
                            <div className="flex gap-2">
                                <Button
                                    variant="outline"
                                    size="sm"
                                    onClick={() => setPage(p => Math.max(1, p - 1))}
                                    disabled={page <= 1}
                                >
                                    <ChevronRight className="h-4 w-4" />
                                </Button>
                                <Button
                                    variant="outline"
                                    size="sm"
                                    onClick={() => setPage(p => Math.min(totalPages, p + 1))}
                                    disabled={page >= totalPages}
                                >
                                    <ChevronLeft className="h-4 w-4" />
                                </Button>
                            </div>
                        </div>
                    )}
                </CardContent>
            </Card>

            {/* ==================== DIALOGS ==================== */}

            {/* Convert to User Dialog */}
            <Dialog open={convertOpen} onOpenChange={setConvertOpen}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle className="flex items-center gap-2">
                            <UserPlus className="h-5 w-5" />
                            تحويل جهة اتصال إلى مستخدم
                        </DialogTitle>
                        <DialogDescription>
                            سيتم إنشاء حساب مستخدم جديد وربطه بجهة الاتصال هذه
                        </DialogDescription>
                    </DialogHeader>

                    {convertContact && (
                        <div className="space-y-4 py-2">
                            <div className="flex items-center gap-3 p-3 rounded-lg bg-muted/50">
                                <PlatformIcon platform={convertContact.platform} className="h-5 w-5" />
                                <div>
                                    <p className="font-medium">
                                        {convertContact.display_name || convertContact.platform_identifier}
                                    </p>
                                    <p className="text-sm text-muted-foreground">
                                        {convertContact.platform_identifier} • {convertContact.total_messages} رسالة
                                    </p>
                                </div>
                            </div>

                            <div className="space-y-2">
                                <Label>البريد الإلكتروني *</Label>
                                <Input
                                    type="email"
                                    placeholder="example@email.com"
                                    value={convertEmail}
                                    onChange={(e) => setConvertEmail(e.target.value)}
                                    dir="ltr"
                                />
                            </div>

                            <div className="space-y-2">
                                <Label>الاسم الكامل</Label>
                                <Input
                                    placeholder="اسم المستخدم"
                                    value={convertName}
                                    onChange={(e) => setConvertName(e.target.value)}
                                />
                            </div>
                        </div>
                    )}

                    <DialogFooter>
                        <Button variant="outline" onClick={() => setConvertOpen(false)}>إلغاء</Button>
                        <Button onClick={handleConvert} disabled={converting || !convertEmail.includes("@")}>
                            {converting && <Loader2 className="h-4 w-4 animate-spin ml-2" />}
                            تحويل لمستخدم
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            {/* Add to List Dialog */}
            <Dialog open={addToListOpen} onOpenChange={setAddToListOpen}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle className="flex items-center gap-2">
                            <ListPlus className="h-5 w-5" />
                            استيراد جهات الاتصال إلى قائمة
                        </DialogTitle>
                        <DialogDescription>
                            سيتم إضافة جهات الاتصال المطابقة للفلاتر الحالية إلى القائمة المختارة
                        </DialogDescription>
                    </DialogHeader>

                    <div className="space-y-4 py-2">
                        <div className="space-y-2">
                            <Label>اختر القائمة</Label>
                            <Select value={selectedListId} onValueChange={setSelectedListId}>
                                <SelectTrigger>
                                    <SelectValue placeholder="اختر قائمة..." />
                                </SelectTrigger>
                                <SelectContent>
                                    {availableLists.map(list => (
                                        <SelectItem key={list.id} value={list.id}>
                                            {list.name} ({list.contact_count} عضو)
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>

                        {selectedPlatform !== "all" && (
                            <p className="text-sm text-muted-foreground">
                                سيتم استيراد جهات اتصال <strong>{platformConfig[selectedPlatform]?.label}</strong> فقط
                            </p>
                        )}
                    </div>

                    <DialogFooter>
                        <Button variant="outline" onClick={() => setAddToListOpen(false)}>إلغاء</Button>
                        <Button onClick={handleAddToList} disabled={addingToList || !selectedListId}>
                            {addingToList && <Loader2 className="h-4 w-4 animate-spin ml-2" />}
                            استيراد
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            {/* Contact Detail Dialog */}
            <Dialog open={detailOpen} onOpenChange={setDetailOpen}>
                <DialogContent className="max-w-xl max-h-[85vh] overflow-y-auto">
                    <DialogHeader>
                        <DialogTitle>تفاصيل جهة الاتصال</DialogTitle>
                    </DialogHeader>

                    {detailLoading ? (
                        <div className="space-y-4 py-4">
                            <Skeleton className="h-16 w-full" />
                            <Skeleton className="h-32 w-full" />
                        </div>
                    ) : detailContact && (
                        <div className="space-y-4 py-2">
                            {/* Contact header */}
                            <div className="flex items-center gap-3 p-4 rounded-lg bg-muted/50">
                                <Avatar className="h-12 w-12">
                                    <AvatarImage src={detailContact.profile_pic_url || undefined} />
                                    <AvatarFallback>
                                        {(detailContact.display_name || "?").slice(0, 2)}
                                    </AvatarFallback>
                                </Avatar>
                                <div className="flex-1">
                                    <p className="font-semibold text-lg">
                                        {detailContact.display_name || detailContact.platform_identifier}
                                    </p>
                                    <div className="flex items-center gap-2 mt-1">
                                        <PlatformBadge platform={detailContact.platform} />
                                        {detailContact.user_id && (
                                            <Badge variant="default" className="gap-1">
                                                <ShieldCheck className="h-3 w-3" />
                                                مستخدم مسجل
                                            </Badge>
                                        )}
                                    </div>
                                </div>
                            </div>

                            {/* Info grid */}
                            <div className="grid grid-cols-2 gap-3 text-sm">
                                <div className="p-3 rounded-md bg-muted/30">
                                    <p className="text-muted-foreground">المعرّف</p>
                                    <p className="font-mono text-xs mt-1" dir="ltr">{detailContact.platform_identifier}</p>
                                </div>
                                {detailContact.phone && (
                                    <div className="p-3 rounded-md bg-muted/30">
                                        <p className="text-muted-foreground">الهاتف</p>
                                        <p className="font-mono text-xs mt-1" dir="ltr">{detailContact.phone}</p>
                                    </div>
                                )}
                                {detailContact.username && (
                                    <div className="p-3 rounded-md bg-muted/30">
                                        <p className="text-muted-foreground">اسم المستخدم</p>
                                        <p dir="ltr">@{detailContact.username}</p>
                                    </div>
                                )}
                                <div className="p-3 rounded-md bg-muted/30">
                                    <p className="text-muted-foreground">الرسائل</p>
                                    <p className="font-bold text-lg">{detailContact.total_messages}</p>
                                </div>
                                <div className="p-3 rounded-md bg-muted/30">
                                    <p className="text-muted-foreground">الجلسات</p>
                                    <p className="font-bold text-lg">{detailContact.total_sessions}</p>
                                </div>
                                <div className="p-3 rounded-md bg-muted/30">
                                    <p className="text-muted-foreground">تاريخ الانضمام</p>
                                    <p>{formatDistanceToNow(new Date(detailContact.created_at), { addSuffix: true, locale: ar })}</p>
                                </div>
                            </div>

                            {/* Linked user info */}
                            {detailContact.linked_user_name && (
                                <div className="p-3 rounded-lg border bg-green-50/50 dark:bg-green-950/20">
                                    <p className="text-sm font-medium text-green-700 dark:text-green-400 flex items-center gap-1.5">
                                        <UserCheck className="h-4 w-4" />
                                        مستخدم مرتبط
                                    </p>
                                    <p className="mt-1">{detailContact.linked_user_name}</p>
                                    {detailContact.linked_user_email && (
                                        <p className="text-sm text-muted-foreground flex items-center gap-1 mt-0.5">
                                            <Mail className="h-3 w-3" />
                                            {detailContact.linked_user_email}
                                        </p>
                                    )}
                                </div>
                            )}

                            {/* Interests */}
                            {detailInterests.length > 0 && (
                                <div>
                                    <p className="text-sm font-medium mb-2">الاهتمامات</p>
                                    <div className="flex flex-wrap gap-2">
                                        {detailInterests.map((interest, i) => (
                                            <Badge key={i} variant="outline">
                                                {interest.reference_name as string || interest.interest_type as string}
                                            </Badge>
                                        ))}
                                    </div>
                                </div>
                            )}

                            {/* Template Message History */}
                            {(detailTemplateStats || detailTemplateHistory.length > 0) && (
                                <div className="space-y-3">
                                    <p className="text-sm font-medium flex items-center gap-1.5">
                                        <Send className="h-4 w-4" />
                                        سجل رسائل القوالب
                                    </p>
                                    
                                    {/* Stats summary */}
                                    {detailTemplateStats && detailTemplateStats.total_messages > 0 && (
                                        <div className="grid grid-cols-3 gap-2 text-xs">
                                            <div className="p-2 rounded bg-muted/50 text-center">
                                                <p className="font-bold text-lg">{detailTemplateStats.total_messages}</p>
                                                <p className="text-muted-foreground">إجمالي</p>
                                            </div>
                                            <div className="p-2 rounded bg-green-50 dark:bg-green-950/30 text-center">
                                                <p className="font-bold text-lg text-green-600">{detailTemplateStats.delivered_count}</p>
                                                <p className="text-muted-foreground">مُسلّم</p>
                                            </div>
                                            <div className="p-2 rounded bg-amber-50 dark:bg-amber-950/30 text-center">
                                                <p className="font-bold text-lg text-amber-600">{detailTemplateStats.marketing_messages}</p>
                                                <p className="text-muted-foreground">تسويقي</p>
                                            </div>
                                        </div>
                                    )}

                                    {/* Recent template messages */}
                                    {detailTemplateHistory.length > 0 && (
                                        <div className="space-y-2 max-h-40 overflow-y-auto">
                                            {detailTemplateHistory.slice(0, 5).map((msg) => (
                                                <div key={msg.id} className="flex items-center justify-between p-2 rounded bg-muted/30 text-xs">
                                                    <div className="flex-1 min-w-0">
                                                        <p className="font-medium truncate">{msg.template_name}</p>
                                                        <p className="text-muted-foreground">
                                                            {msg.message_type === 'broadcast' ? (
                                                                <span>بث: {msg.broadcast_name || 'غير محدد'}</span>
                                                            ) : msg.message_type === 'ai_chat_reopen' ? (
                                                                <span>إعادة فتح محادثة</span>
                                                            ) : (
                                                                <span>إرسال يدوي</span>
                                                            )}
                                                        </p>
                                                    </div>
                                                    <div className="text-left mr-2">
                                                        <Badge 
                                                            variant={msg.status === 'delivered' || msg.status === 'read' ? 'default' : 
                                                                     msg.status === 'sent' ? 'secondary' : 'destructive'}
                                                            className="text-[10px]"
                                                        >
                                                            {msg.status === 'delivered' ? 'مُسلّم' :
                                                             msg.status === 'read' ? 'مقروء' :
                                                             msg.status === 'sent' ? 'مُرسل' :
                                                             msg.status === 'failed' ? 'فشل' : msg.status}
                                                        </Badge>
                                                        <p className="text-muted-foreground text-[10px] mt-0.5">
                                                            {formatDistanceToNow(new Date(msg.sent_at), { addSuffix: true, locale: ar })}
                                                        </p>
                                                    </div>
                                                </div>
                                            ))}
                                        </div>
                                    )}

                                    {detailTemplateStats && detailTemplateStats.total_messages === 0 && (
                                        <p className="text-xs text-muted-foreground text-center py-2">
                                            لم يتم إرسال رسائل قالب لجهة الاتصال هذه
                                        </p>
                                    )}
                                </div>
                            )}

                            {/* Actions */}
                            <div className="flex gap-2 pt-2">
                                {!detailContact.user_id && (
                                    <Button size="sm" onClick={() => {
                                        setDetailOpen(false)
                                        openConvertDialog(detailContact)
                                    }}>
                                        <UserPlus className="h-4 w-4 ml-2" />
                                        تحويل لمستخدم
                                    </Button>
                                )}
                                <Button size="sm" variant="outline" onClick={() => {
                                    setDetailOpen(false)
                                    router.push(`/manager-ai-conversations?search=${detailContact.platform_identifier}`)
                                }}>
                                    <MessageSquare className="h-4 w-4 ml-2" />
                                    عرض المحادثات
                                </Button>
                                <Button size="sm" variant="outline" onClick={() => {
                                    setDetailOpen(false)
                                    const searchTerm = detailContact.display_name || detailContact.platform_identifier || ''
                                    router.push(`/manager-tickets?search=${encodeURIComponent(searchTerm)}`)
                                }}>
                                    <Eye className="h-4 w-4 ml-2" />
                                    عرض التذاكر
                                </Button>
                                <Button size="sm" variant="outline" onClick={() => {
                                    setDetailOpen(false)
                                    const searchTerm = detailContact.display_name || detailContact.platform_identifier || ''
                                    router.push(`/manager-customers?search=${encodeURIComponent(searchTerm)}`)
                                }}>
                                    <Users className="h-4 w-4 ml-2" />
                                    ملف العميل
                                </Button>
                            </div>
                        </div>
                    )}
                </DialogContent>
            </Dialog>
        </div>
    )
}
