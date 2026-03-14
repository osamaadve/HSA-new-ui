'use client'

import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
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
import { User, UserCheck, ShieldCheck, ArrowUp, ArrowDown, Loader2 } from 'lucide-react'
import { ContactTierBadge, type ContactTier } from './ContactTierBadge'
import { useContactTier } from './use-contact-tier'

interface ContactTierManagerProps {
  contact: {
    contact_id: string
    platform: string
    display_name: string | null
    platform_identifier: string | null
    phone?: string | null
    email?: string | null
    profile_pic_url?: string | null
  }
  authStatus: 'unauthenticated' | 'authenticated'
  linkedUserId: string | null
  linkedUserName?: string | null
  linkedUserEmail?: string | null
  isRecognized?: boolean
  recognizedListId?: string | null
  recognizedListName?: string | null
  recognizedTags?: string[]
  variant: 'badge' | 'card' | 'inline' | 'full'
  onTierChanged?: (newTier: ContactTier) => void
  onConvertSuccess?: (userId: string) => void
}

function computeTier(props: Pick<ContactTierManagerProps, 'linkedUserId' | 'isRecognized'>): ContactTier {
  if (props.linkedUserId) return 'authenticated'
  if (props.isRecognized) return 'recognized'
  return 'anonymous'
}

const TIER_LABELS: Record<ContactTier, string> = {
  anonymous: 'زائر',
  recognized: 'عميل معتمد',
  authenticated: 'مستخدم نظام',
}

const TIER_STEPS: { tier: ContactTier; label: string; icon: typeof User }[] = [
  { tier: 'anonymous', label: 'زائر', icon: User },
  { tier: 'recognized', label: 'معتمد', icon: UserCheck },
  { tier: 'authenticated', label: 'مستخدم', icon: ShieldCheck },
]

export function ContactTierManager(props: ContactTierManagerProps) {
  const {
    contact,
    linkedUserId,
    isRecognized,
    variant,
    onTierChanged,
  } = props

  const currentTier = computeTier({ linkedUserId, isRecognized })
  const { isLoading, recognize, unrecognize } = useContactTier(contact.contact_id, contact.platform)
  const [confirmUnrecognize, setConfirmUnrecognize] = useState(false)

  // Badge variant — just the badge, no actions
  if (variant === 'badge') {
    return <ContactTierBadge tier={currentTier} />
  }

  const handleRecognize = async () => {
    const success = await recognize()
    if (success) onTierChanged?.('recognized')
  }

  const handleUnrecognize = async () => {
    const success = await unrecognize()
    if (success) {
      onTierChanged?.('anonymous')
      setConfirmUnrecognize(false)
    }
  }

  // Inline variant — badge + action buttons in a row
  if (variant === 'inline') {
    return (
      <div className="flex items-center gap-2">
        <ContactTierBadge tier={currentTier} />
        {currentTier === 'anonymous' && (
          <Button size="sm" variant="outline" onClick={handleRecognize} disabled={isLoading}>
            {isLoading ? <Loader2 className="h-3 w-3 animate-spin" /> : <ArrowUp className="h-3 w-3" />}
            <span className="mr-1">اعتماد</span>
          </Button>
        )}
        {currentTier === 'recognized' && (
          <Button size="sm" variant="ghost" onClick={() => setConfirmUnrecognize(true)} disabled={isLoading}>
            {isLoading ? <Loader2 className="h-3 w-3 animate-spin" /> : <ArrowDown className="h-3 w-3" />}
            <span className="mr-1">إلغاء الاعتماد</span>
          </Button>
        )}

        <AlertDialog open={confirmUnrecognize} onOpenChange={setConfirmUnrecognize}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>إلغاء اعتماد العميل</AlertDialogTitle>
              <AlertDialogDescription>
                سيتم إزالة {contact.display_name || 'هذا العميل'} من قائمة العملاء المعتمدين.
                سيعود لمستوى الزائر وسيفقد مزايا الخدمة المحسّنة.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>إلغاء</AlertDialogCancel>
              <AlertDialogAction onClick={handleUnrecognize} disabled={isLoading}>
                {isLoading ? <Loader2 className="h-4 w-4 animate-spin ml-2" /> : null}
                تأكيد
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
    )
  }

  // Card variant — compact card with badge + primary action
  if (variant === 'card') {
    return (
      <Card className="w-full">
        <CardContent className="p-3 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-full bg-muted flex items-center justify-center">
              {contact.display_name?.charAt(0) || '?'}
            </div>
            <div>
              <p className="text-sm font-medium">{contact.display_name || contact.platform_identifier}</p>
              <p className="text-xs text-muted-foreground">{contact.platform}</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <ContactTierBadge tier={currentTier} />
            {currentTier === 'anonymous' && (
              <Button size="sm" variant="outline" onClick={handleRecognize} disabled={isLoading}>
                {isLoading ? <Loader2 className="h-3 w-3 animate-spin" /> : 'اعتماد'}
              </Button>
            )}
          </div>
        </CardContent>
      </Card>
    )
  }

  // Full variant — complete panel with tier progression + all actions
  const tierIndex = TIER_STEPS.findIndex(s => s.tier === currentTier)

  return (
    <div className="space-y-4">
      {/* Tier progression */}
      <div className="flex items-center gap-2 justify-center">
        {TIER_STEPS.map((step, idx) => {
          const StepIcon = step.icon
          const isActive = idx <= tierIndex
          const isCurrent = step.tier === currentTier
          return (
            <div key={step.tier} className="flex items-center gap-1">
              {idx > 0 && (
                <div className={`w-8 h-0.5 ${idx <= tierIndex ? 'bg-primary' : 'bg-muted'}`} />
              )}
              <div
                className={`flex flex-col items-center gap-1 px-2 py-1 rounded-md transition-colors ${
                  isCurrent ? 'bg-primary/10 ring-1 ring-primary' : isActive ? 'text-primary' : 'text-muted-foreground'
                }`}
              >
                <StepIcon className={`h-4 w-4 ${isCurrent ? 'text-primary' : ''}`} />
                <span className="text-xs">{step.label}</span>
              </div>
            </div>
          )
        })}
      </div>

      {/* Current tier info */}
      <div className="text-center">
        <ContactTierBadge tier={currentTier} />
        <p className="text-sm text-muted-foreground mt-1">{TIER_LABELS[currentTier]}</p>
      </div>

      {/* Stats */}
      <div className="flex justify-center gap-6 text-center text-sm">
        {props.linkedUserName && (
          <div>
            <p className="font-medium">{props.linkedUserName}</p>
            <p className="text-xs text-muted-foreground">{props.linkedUserEmail}</p>
          </div>
        )}
        {props.recognizedListName && (
          <div>
            <p className="text-xs text-muted-foreground">القائمة</p>
            <p className="font-medium text-sm">{props.recognizedListName}</p>
          </div>
        )}
      </div>

      {/* Actions */}
      <div className="flex justify-center gap-2">
        {currentTier === 'anonymous' && (
          <>
            <Button size="sm" onClick={handleRecognize} disabled={isLoading}>
              {isLoading ? <Loader2 className="h-4 w-4 animate-spin ml-2" /> : <UserCheck className="h-4 w-4 ml-2" />}
              اعتماد العميل
            </Button>
          </>
        )}
        {currentTier === 'recognized' && (
          <>
            <Button size="sm" variant="destructive" onClick={() => setConfirmUnrecognize(true)} disabled={isLoading}>
              إلغاء الاعتماد
            </Button>
          </>
        )}
        {currentTier === 'authenticated' && (
          <p className="text-sm text-muted-foreground">مستخدم نظام — لا يمكن تغيير المستوى</p>
        )}
      </div>

      <AlertDialog open={confirmUnrecognize} onOpenChange={setConfirmUnrecognize}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>إلغاء اعتماد العميل</AlertDialogTitle>
            <AlertDialogDescription>
              سيتم إزالة {contact.display_name || 'هذا العميل'} من قائمة العملاء المعتمدين.
              سيعود لمستوى الزائر وسيفقد مزايا الخدمة المحسّنة.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>إلغاء</AlertDialogCancel>
            <AlertDialogAction onClick={handleUnrecognize} disabled={isLoading}>
              {isLoading ? <Loader2 className="h-4 w-4 animate-spin ml-2" /> : null}
              تأكيد الإلغاء
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
