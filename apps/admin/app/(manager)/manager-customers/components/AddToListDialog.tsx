'use client'

import { useState, useEffect } from 'react'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { ListPlus, Loader2 } from 'lucide-react'
import { useToast } from '@/components/ui/use-toast'
import { type ContactTier } from '@/components/contacts/ContactTierBadge'

interface ContactList {
  id: string
  name: string
  contact_count: number
  purpose?: string
}

interface Customer {
  customer_id: string
  display_name: string | null
  platform: string
  platform_identifier: string | null
  contact_id: string | null
  tier: ContactTier
  phone?: string | null
  email?: string | null
}

interface AddToListDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  selectedCustomers: Customer[]
  onSuccess?: () => void
}

export function AddToListDialog({
  open,
  onOpenChange,
  selectedCustomers,
  onSuccess,
}: AddToListDialogProps) {
  const { toast } = useToast()
  const [availableLists, setAvailableLists] = useState<ContactList[]>([])
  const [selectedListId, setSelectedListId] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [isLoadingLists, setIsLoadingLists] = useState(false)

  // Fetch available lists when dialog opens
  useEffect(() => {
    if (open) {
      setIsLoadingLists(true)
      fetch('/api/contact-lists')
        .then(res => res.json())
        .then(data => {
          // Filter out ai_recognized system lists
          const lists = (data.lists || []).filter((l: ContactList) => l.purpose !== 'ai_recognized')
          setAvailableLists(lists)
        })
        .catch(() => {
          toast({
            variant: 'destructive',
            title: 'خطأ',
            description: 'فشل في تحميل القوائم',
          })
        })
        .finally(() => setIsLoadingLists(false))
    }
  }, [open, toast])

  const handleAddToList = async () => {
    if (!selectedListId || selectedCustomers.length === 0) return
    setIsLoading(true)

    try {
      // Filter out portal-only users (no contact_id) — they can't be imported via social import
      const importable = selectedCustomers.filter(c => c.contact_id && c.platform !== 'portal')

      if (importable.length === 0) {
        toast({
          title: 'تنبيه',
          description: 'العملاء المحددون من البوابة فقط ولا يمكن إضافتهم لقائمة اتصال اجتماعية',
        })
        setIsLoading(false)
        return
      }

      // Prepare contacts for import
      const contacts = importable.map(c => ({
        platform: c.platform,
        contact_id: c.contact_id,
        phone_number: c.phone || c.platform_identifier,
        display_name: c.display_name,
        email: c.email,
      }))

      const response = await fetch(`/api/contact-lists/${selectedListId}/import-social`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ contacts }),
      })

      const data = await response.json()
      if (!data.success) throw new Error(data.error)

      toast({
        title: 'تم الاستيراد',
        description: data.message || `تمت إضافة ${data.added_count} جهة اتصال`,
      })

      onOpenChange(false)
      setSelectedListId('')
      onSuccess?.()
    } catch (err) {
      toast({
        variant: 'destructive',
        title: 'خطأ',
        description: err instanceof Error ? err.message : 'فشل في الإضافة',
      })
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <ListPlus className="h-5 w-5" />
            إضافة إلى قائمة اتصال
          </DialogTitle>
          <DialogDescription>
            {selectedCustomers.length === 1
              ? `إضافة ${selectedCustomers[0].display_name || 'العميل'} إلى قائمة اتصال`
              : `إضافة ${selectedCustomers.length} عميل إلى قائمة اتصال`}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-4">
          <div className="space-y-2">
            <Label>اختر القائمة</Label>
            {isLoadingLists ? (
              <div className="flex items-center justify-center p-4">
                <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
              </div>
            ) : (
              <Select value={selectedListId} onValueChange={setSelectedListId}>
                <SelectTrigger>
                  <SelectValue placeholder="اختر قائمة..." />
                </SelectTrigger>
                <SelectContent>
                  {availableLists.length === 0 ? (
                    <div className="p-2 text-sm text-muted-foreground text-center">
                      لا توجد قوائم متاحة
                    </div>
                  ) : (
                    availableLists.map(list => (
                      <SelectItem key={list.id} value={list.id}>
                        {list.name} ({list.contact_count} عضو)
                      </SelectItem>
                    ))
                  )}
                </SelectContent>
              </Select>
            )}
          </div>

          {selectedCustomers.length > 1 && (
            <p className="text-sm text-muted-foreground">
              سيتم إضافة <strong>{selectedCustomers.length}</strong> عميل إلى القائمة المختارة
            </p>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            إلغاء
          </Button>
          <Button
            onClick={handleAddToList}
            disabled={isLoading || !selectedListId || availableLists.length === 0}
          >
            {isLoading && <Loader2 className="h-4 w-4 animate-spin ml-2" />}
            إضافة
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
