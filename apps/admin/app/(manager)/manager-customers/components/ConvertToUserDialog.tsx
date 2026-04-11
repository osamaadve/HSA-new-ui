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
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { UserPlus, Loader2, Phone, MessageCircle, Instagram, Send, Music2 } from 'lucide-react'
import { useToast } from '@/components/ui/use-toast'
import { type ContactTier } from '@/components/contacts/ContactTierBadge'
import { cn } from '@/lib/utils'

const platformConfig: Record<string, {
  icon: typeof Phone
  color: string
  label: string
}> = {
  whatsapp: { icon: Phone, color: 'text-success', label: 'واتساب' },
  messenger: { icon: MessageCircle, color: 'text-primary', label: 'ماسنجر' },
  instagram: { icon: Instagram, color: 'text-primary', label: 'انستغرام' },
  telegram: { icon: Send, color: 'text-primary', label: 'تليجرام' },
  tiktok: { icon: Music2, color: 'text-muted-foreground', label: 'تيك توك' },
}

interface Customer {
  customer_id: string
  display_name: string | null
  platform: string
  platform_identifier: string | null
  contact_id: string | null
  tier: ContactTier
  user_email?: string | null
  email?: string | null
  total_messages?: number
}

interface ConvertToUserDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  customer: Customer | null
  onSuccess?: () => void
}

export function ConvertToUserDialog({
  open,
  onOpenChange,
  customer,
  onSuccess,
}: ConvertToUserDialogProps) {
  const { toast } = useToast()
  const [email, setEmail] = useState('')
  const [fullName, setFullName] = useState('')
  const [isLoading, setIsLoading] = useState(false)

  // Reset form when customer changes
  useEffect(() => {
    if (customer) {
      setEmail(customer.email || customer.user_email || '')
      setFullName(customer.display_name || '')
    }
  }, [customer])

  const handleConvert = async () => {
    if (!customer || !email.trim()) return
    setIsLoading(true)

    try {
      if (!customer.contact_id) {
        throw new Error('لا يمكن تحويل هذا العميل — لا يوجد معرّف جهة اتصال صالح')
      }

      const response = await fetch('/api/manager/social-contacts/convert', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          platform: customer.platform,
          contact_id: customer.contact_id,
          email: email.trim(),
          full_name: fullName.trim() || undefined,
        }),
      })

      const data = await response.json()
      if (!data.success) throw new Error(data.error || 'فشل في تحويل جهة الاتصال')

      toast({
        title: 'تم التحويل بنجاح',
        description: `تم إنشاء حساب مستخدم لـ ${fullName || email}`,
      })

      onOpenChange(false)
      setEmail('')
      setFullName('')
      onSuccess?.()
    } catch (err) {
      toast({
        variant: 'destructive',
        title: 'خطأ',
        description: err instanceof Error ? err.message : 'فشل في التحويل',
      })
    } finally {
      setIsLoading(false)
    }
  }

  if (!customer) return null

  const config = platformConfig[customer.platform]
  const PlatformIcon = config?.icon || Phone

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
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

        <div className="space-y-4 py-2">
          {/* Contact info */}
          <div className="flex items-center gap-3 p-3 rounded-lg bg-muted/50">
            <PlatformIcon className={cn('h-5 w-5', config?.color)} />
            <div>
              <p className="font-medium">
                {customer.display_name || customer.platform_identifier}
              </p>
              <p className="text-sm text-muted-foreground">
                {customer.platform_identifier}
                {customer.total_messages ? ` • ${customer.total_messages} رسالة` : ''}
              </p>
            </div>
          </div>

          <div className="space-y-2">
            <Label>البريد الإلكتروني *</Label>
            <Input
              type="email"
              placeholder="example@email.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              dir="ltr"
            />
          </div>

          <div className="space-y-2">
            <Label>الاسم الكامل</Label>
            <Input
              placeholder="اسم المستخدم"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
            />
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            إلغاء
          </Button>
          <Button
            onClick={handleConvert}
            disabled={isLoading || !email.includes('@')}
          >
            {isLoading && <Loader2 className="h-4 w-4 animate-spin ms-2" />}
            تحويل لمستخدم
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
