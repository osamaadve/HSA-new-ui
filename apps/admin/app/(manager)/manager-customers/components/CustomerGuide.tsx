'use client'

import { useState } from 'react'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { ChevronDown, ChevronUp, HelpCircle, User, UserCheck } from 'lucide-react'
import { ContactTierBadge } from '@/components/contacts/ContactTierBadge'

export function CustomerGuide() {
  const [isOpen, setIsOpen] = useState(false)

  return (
    <Card className="border-dashed">
      <CardContent className="p-3">
        <Button
          variant="ghost"
          className="w-full flex items-center justify-between p-0 h-auto"
          onClick={() => setIsOpen(!isOpen)}
        >
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <HelpCircle className="h-4 w-4" />
            <span>دليل مستويات العملاء</span>
          </div>
          {isOpen ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
        </Button>

        {isOpen && (
          <div className="mt-4 space-y-4 text-sm" dir="rtl">
            <p className="text-muted-foreground">
              يتم تصنيف العملاء تلقائياً إلى ثلاثة مستويات بناءً على حالة التوثيق والاعتماد:
            </p>

            <div className="space-y-3">
              {/* Layer 1 */}
              <div className="flex gap-3 p-3 rounded-lg bg-muted/30">
                <div className="shrink-0 mt-0.5">
                  <ContactTierBadge tier="anonymous" />
                </div>
                <div>
                  <p className="font-medium">المستوى 1: زائر (Anonymous)</p>
                  <p className="text-muted-foreground mt-1">
                    عميل جديد تواصل عبر أي منصة ولم يتم ربطه بحساب أو اعتماده.
                    المساعد الذكي يجمع المعلومات الأساسية ويمكنه إنشاء تذاكر ضيف.
                  </p>
                  <p className="text-xs text-muted-foreground mt-1">
                    <strong>الإجراءات:</strong> اعتماد العميل، تحويل لمستخدم
                  </p>
                </div>
              </div>

              {/* Layer 2 */}
              <div className="flex gap-3 p-3 rounded-lg bg-primary/10 dark:bg-primary/30">
                <div className="shrink-0 mt-0.5">
                  <ContactTierBadge tier="recognized" />
                </div>
                <div>
                  <p className="font-medium">المستوى 2: عميل معتمد (Recognized)</p>
                  <p className="text-muted-foreground mt-1">
                    عميل تم اعتماده من قبل المدير وإضافته لقائمة العملاء المعتمدين.
                    المساعد الذكي يتعرف عليه ويقدم خدمة محسّنة مع إمكانية الوصول لسجل التذاكر.
                  </p>
                  <p className="text-xs text-muted-foreground mt-1">
                    <strong>الإجراءات:</strong> تحويل لمستخدم، إلغاء الاعتماد
                  </p>
                </div>
              </div>

              {/* Layer 3 */}
              <div className="flex gap-3 p-3 rounded-lg bg-success/10 dark:bg-success/30">
                <div className="shrink-0 mt-0.5">
                  <ContactTierBadge tier="authenticated" />
                </div>
                <div>
                  <p className="font-medium">المستوى 3: مستخدم نظام (Authenticated)</p>
                  <p className="text-muted-foreground mt-1">
                    عميل لديه حساب مستخدم مرتبط. يحصل على أعلى مستوى من التخصيص
                    مع الوصول الكامل لسجل التذاكر والمعلومات الشخصية.
                  </p>
                  <p className="text-xs text-muted-foreground mt-1">
                    <strong>الإجراءات:</strong> عرض الملف الشخصي، إدارة التذاكر
                  </p>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-4 text-xs text-muted-foreground pt-2 border-t">
              <div className="flex items-center gap-1">
                <User className="h-3 w-3" />
                <span>زائر → معتمد: بنقرة واحدة</span>
              </div>
              <div className="flex items-center gap-1">
                <UserCheck className="h-3 w-3" />
                <span>معتمد → مستخدم: يتطلب بريد إلكتروني</span>
              </div>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  )
}
