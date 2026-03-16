'use client'

import { useState, useEffect, useCallback } from 'react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Skeleton } from '@/components/ui/skeleton'
import { Checkbox } from '@/components/ui/checkbox'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table-primitives'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet'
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
  ArrowRight,
  Phone,
  Mail,
} from 'lucide-react'
import { useToast } from '@/components/ui/use-toast'
import { useRouter } from 'next/navigation'
import { formatDistanceToNow } from 'date-fns'
import { ar } from 'date-fns/locale'

// =====================================================
// TYPES
// =====================================================

interface ContactList {
  id: string
  name: string
  description: string | null
  list_type: 'manual' | 'dynamic' | 'import'
  contact_count: number
  is_active: boolean
  created_at: string
  updated_at: string
  purpose?: string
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

const LIST_TYPE_LABELS: Record<string, string> = {
  manual: 'يدوية',
  dynamic: 'ديناميكية',
  import: 'مستوردة',
}

// =====================================================
// MAIN COMPONENT
// =====================================================

export function ContactListsTab() {
  const [lists, setLists] = useState<ContactList[]>([])
  const [loading, setLoading] = useState(true)
  const [searchQuery, setSearchQuery] = useState('')
  const [actionLoading, setActionLoading] = useState<string | null>(null)

  // Create dialog state
  const [createDialogOpen, setCreateDialogOpen] = useState(false)
  const [newListName, setNewListName] = useState('')
  const [newListDescription, setNewListDescription] = useState('')
  const [creating, setCreating] = useState(false)

  // Members panel state
  const [selectedList, setSelectedList] = useState<ContactList | null>(null)
  const [membersOpen, setMembersOpen] = useState(false)
  const [members, setMembers] = useState<Member[]>([])
  const [membersLoading, setMembersLoading] = useState(false)
  const [memberSearch, setMemberSearch] = useState('')
  const [selectedMembers, setSelectedMembers] = useState<Set<string>>(new Set())
  const [deletingMembers, setDeletingMembers] = useState(false)

  // Add member dialog
  const [addMemberOpen, setAddMemberOpen] = useState(false)
  const [newMemberPhone, setNewMemberPhone] = useState('')
  const [newMemberEmail, setNewMemberEmail] = useState('')
  const [newMemberName, setNewMemberName] = useState('')
  const [addingMember, setAddingMember] = useState(false)

  const { toast } = useToast()
  const router = useRouter()

  // =====================================================
  // FETCH LISTS
  // =====================================================

  const fetchLists = useCallback(async () => {
    try {
      const response = await fetch('/api/contact-lists')
      if (!response.ok) throw new Error('Failed to fetch lists')
      const data = await response.json()
      // Filter out ai_recognized system lists - they are managed via tier actions
      const filtered = (data.lists || []).filter((l: ContactList) => l.purpose !== 'ai_recognized')
      setLists(filtered)
    } catch (err) {
      console.error('Error fetching lists:', err)
      toast({
        variant: 'destructive',
        title: 'خطأ',
        description: 'فشل في تحميل القوائم',
      })
    } finally {
      setLoading(false)
    }
  }, [toast])

  useEffect(() => {
    fetchLists()
  }, [fetchLists])

  // =====================================================
  // CREATE LIST
  // =====================================================

  const handleCreate = async () => {
    if (!newListName.trim()) return
    setCreating(true)

    try {
      const response = await fetch('/api/contact-lists', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: newListName,
          description: newListDescription || null,
          list_type: 'manual',
        }),
      })

      const data = await response.json()
      if (!response.ok) throw new Error(data.error)

      toast({ title: 'تم الإنشاء', description: 'تم إنشاء القائمة بنجاح' })
      setCreateDialogOpen(false)
      setNewListName('')
      setNewListDescription('')
      fetchLists()
    } catch (err) {
      toast({
        variant: 'destructive',
        title: 'خطأ',
        description: err instanceof Error ? err.message : 'فشل في إنشاء القائمة',
      })
    } finally {
      setCreating(false)
    }
  }

  // =====================================================
  // DELETE LIST
  // =====================================================

  const handleDelete = async (listId: string) => {
    setActionLoading(listId)

    try {
      const response = await fetch(`/api/contact-lists/${listId}`, {
        method: 'DELETE',
      })

      if (!response.ok) {
        const data = await response.json()
        throw new Error(data.error)
      }

      toast({ title: 'تم الحذف', description: 'تم حذف القائمة' })
      fetchLists()
    } catch (err) {
      toast({
        variant: 'destructive',
        title: 'خطأ',
        description: err instanceof Error ? err.message : 'فشل في حذف القائمة',
      })
    } finally {
      setActionLoading(null)
    }
  }

  // =====================================================
  // FETCH MEMBERS
  // =====================================================

  const fetchMembers = useCallback(async (listId: string) => {
    setMembersLoading(true)
    try {
      const response = await fetch(`/api/contact-lists/${listId}/members?limit=200`)
      if (response.ok) {
        const data = await response.json()
        setMembers(data.members || [])
      }
    } catch (err) {
      console.error('Error fetching members:', err)
    } finally {
      setMembersLoading(false)
    }
  }, [])

  const openMembersPanel = (list: ContactList) => {
    setSelectedList(list)
    setMembersOpen(true)
    setMembers([])
    setSelectedMembers(new Set())
    setMemberSearch('')
    fetchMembers(list.id)
  }

  // =====================================================
  // ADD MEMBER
  // =====================================================

  const handleAddMember = async () => {
    if (!selectedList || (!newMemberPhone && !newMemberEmail)) {
      toast({
        variant: 'destructive',
        title: 'خطأ',
        description: 'يرجى إدخال رقم الهاتف أو البريد الإلكتروني',
      })
      return
    }

    setAddingMember(true)

    try {
      const response = await fetch(`/api/contact-lists/${selectedList.id}/members`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          members: [{
            phone_number: newMemberPhone || undefined,
            email: newMemberEmail || undefined,
            display_name: newMemberName || undefined,
          }],
        }),
      })

      const data = await response.json()
      if (!response.ok) throw new Error(data.error)

      toast({ title: 'تمت الإضافة', description: `تمت إضافة ${data.added_count} جهة اتصال` })
      setAddMemberOpen(false)
      setNewMemberPhone('')
      setNewMemberEmail('')
      setNewMemberName('')
      fetchMembers(selectedList.id)
      fetchLists() // Refresh count
    } catch (err) {
      toast({
        variant: 'destructive',
        title: 'خطأ',
        description: err instanceof Error ? err.message : 'فشل في إضافة جهة الاتصال',
      })
    } finally {
      setAddingMember(false)
    }
  }

  // =====================================================
  // DELETE MEMBERS
  // =====================================================

  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false)

  const handleDeleteMembers = async () => {
    if (!selectedList || selectedMembers.size === 0) return
    setConfirmDeleteOpen(false)
    setDeletingMembers(true)

    try {
      const response = await fetch(`/api/contact-lists/${selectedList.id}/members`, {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          member_ids: Array.from(selectedMembers),
        }),
      })

      const data = await response.json()
      if (!response.ok) throw new Error(data.error)

      toast({ title: 'تم الحذف', description: `تم حذف ${data.removed_count} جهة اتصال` })
      setSelectedMembers(new Set())
      fetchMembers(selectedList.id)
      fetchLists() // Refresh count
    } catch (err) {
      toast({
        variant: 'destructive',
        title: 'خطأ',
        description: err instanceof Error ? err.message : 'فشل في حذف جهات الاتصال',
      })
    } finally {
      setDeletingMembers(false)
    }
  }

  // =====================================================
  // SELECTION
  // =====================================================

  const filteredMembers = members.filter(m => {
    const query = memberSearch.toLowerCase()
    return (
      (m.display_name && m.display_name.toLowerCase().includes(query)) ||
      (m.phone_number && m.phone_number.includes(query)) ||
      (m.email && m.email.toLowerCase().includes(query))
    )
  })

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
  // FILTER LISTS
  // =====================================================

  const filteredLists = lists.filter(l =>
    l.name.toLowerCase().includes(searchQuery.toLowerCase())
  )

  // =====================================================
  // RENDER
  // =====================================================

  if (loading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-10 w-64" />
        <Skeleton className="h-[400px] w-full" />
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {/* Header Actions */}
      <div className="flex items-center justify-between">
        <div className="flex-1 max-w-sm">
          <div className="relative">
            <Search className="absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="بحث في القوائم..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pr-10"
            />
          </div>
        </div>

        <div className="flex gap-2">
          <Button variant="outline" onClick={() => router.push('/manager-contact-lists/import')}>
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
                  <TableRow 
                    key={list.id} 
                    className="cursor-pointer hover:bg-muted/50"
                    onClick={() => openMembersPanel(list)}
                  >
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
                      <Badge variant={list.is_active ? 'default' : 'secondary'}>
                        {list.is_active ? 'نشطة' : 'غير نشطة'}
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
                    <TableCell onClick={(e) => e.stopPropagation()}>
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
                          <DropdownMenuItem onClick={() => openMembersPanel(list)}>
                            <Eye className="h-4 w-4 ml-2" />
                            عرض الأعضاء
                          </DropdownMenuItem>
                          <DropdownMenuItem onClick={() => openMembersPanel(list)}>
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

      {/* Members Panel */}
      <Sheet open={membersOpen} onOpenChange={setMembersOpen}>
        <SheetContent side="left" className="w-[500px] sm:w-[600px] overflow-y-auto" dir="rtl">
          <SheetHeader>
            <div className="flex items-center gap-2">
              <Button variant="ghost" size="icon" onClick={() => setMembersOpen(false)}>
                <ArrowRight className="h-5 w-5" />
              </Button>
              <SheetTitle>{selectedList?.name}</SheetTitle>
            </div>
          </SheetHeader>

          <div className="space-y-4 mt-6">
            {/* Stats */}
            <div className="grid grid-cols-2 gap-3">
              <Card>
                <CardContent className="p-3 text-center">
                  <p className="text-2xl font-bold">{selectedList?.contact_count || 0}</p>
                  <p className="text-xs text-muted-foreground">إجمالي الأعضاء</p>
                </CardContent>
              </Card>
              <Card>
                <CardContent className="p-3 text-center">
                  <p className="text-2xl font-bold">{members.filter(m => m.is_subscribed).length}</p>
                  <p className="text-xs text-muted-foreground">مشتركين</p>
                </CardContent>
              </Card>
            </div>

            {/* Actions */}
            <div className="flex items-center gap-2">
              <div className="flex-1">
                <div className="relative">
                  <Search className="absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <Input
                    placeholder="بحث في الأعضاء..."
                    value={memberSearch}
                    onChange={(e) => setMemberSearch(e.target.value)}
                    className="pr-10"
                  />
                </div>
              </div>

              {selectedMembers.size > 0 && (
                <Button variant="destructive" size="sm" onClick={() => setConfirmDeleteOpen(true)} disabled={deletingMembers}>
                  {deletingMembers && <Loader2 className="h-4 w-4 animate-spin ml-2" />}
                  <Trash2 className="h-4 w-4 ml-1" />
                  حذف ({selectedMembers.size})
                </Button>
              )}

              {/* G46: Delete confirmation dialog */}
              <AlertDialog open={confirmDeleteOpen} onOpenChange={setConfirmDeleteOpen}>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>حذف الأعضاء المحددين</AlertDialogTitle>
                    <AlertDialogDescription>
                      سيتم حذف {selectedMembers.size} عضو من القائمة. هذا الإجراء لا يمكن التراجع عنه.
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>إلغاء</AlertDialogCancel>
                    <AlertDialogAction onClick={handleDeleteMembers}>تأكيد الحذف</AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>

              <Dialog open={addMemberOpen} onOpenChange={setAddMemberOpen}>
                <DialogTrigger asChild>
                  <Button size="sm">
                    <UserPlus className="h-4 w-4 ml-1" />
                    إضافة
                  </Button>
                </DialogTrigger>
                <DialogContent>
                  <DialogHeader>
                    <DialogTitle>إضافة جهة اتصال</DialogTitle>
                    <DialogDescription>أضف جهة اتصال جديدة إلى القائمة</DialogDescription>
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
                    <Button variant="outline" onClick={() => setAddMemberOpen(false)}>إلغاء</Button>
                    <Button
                      onClick={handleAddMember}
                      disabled={addingMember || (!newMemberPhone && !newMemberEmail)}
                    >
                      {addingMember && <Loader2 className="h-4 w-4 animate-spin ml-2" />}
                      إضافة
                    </Button>
                  </DialogFooter>
                </DialogContent>
              </Dialog>
            </div>

            {/* Members Table */}
            {membersLoading ? (
              <div className="space-y-2">
                {[1, 2, 3].map(i => <Skeleton key={i} className="h-12 w-full" />)}
              </div>
            ) : filteredMembers.length === 0 ? (
              <div className="text-center py-8 text-muted-foreground">
                <Users className="h-10 w-10 mx-auto mb-3 opacity-50" />
                <p>لا يوجد أعضاء</p>
              </div>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-[40px]">
                      <Checkbox
                        checked={filteredMembers.length > 0 && selectedMembers.size === filteredMembers.length}
                        onCheckedChange={toggleSelectAll}
                      />
                    </TableHead>
                    <TableHead>الاسم</TableHead>
                    <TableHead>الاتصال</TableHead>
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
                        <p className="font-medium">{member.display_name || '—'}</p>
                      </TableCell>
                      <TableCell>
                        <div className="space-y-1">
                          {member.phone_number && (
                            <div className="flex items-center gap-1.5 text-xs">
                              <Phone className="h-3 w-3 text-muted-foreground" />
                              <span dir="ltr">{member.phone_number}</span>
                            </div>
                          )}
                          {member.email && (
                            <div className="flex items-center gap-1.5 text-xs">
                              <Mail className="h-3 w-3 text-muted-foreground" />
                              <span dir="ltr">{member.email}</span>
                            </div>
                          )}
                        </div>
                      </TableCell>
                      <TableCell>
                        <Badge variant={member.is_subscribed ? 'default' : 'secondary'} className="text-xs">
                          {member.is_subscribed ? 'مشترك' : 'غير مشترك'}
                        </Badge>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </div>
        </SheetContent>
      </Sheet>
    </div>
  )
}
