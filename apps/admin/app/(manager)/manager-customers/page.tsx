'use client'

import { Suspense } from 'react'
import { Users } from 'lucide-react'
import { Skeleton } from '@/components/ui/skeleton'
import { UnifiedCustomerTabs } from './components/UnifiedCustomerTabs'
import { CustomersTab } from './components/CustomersTab'
import { ContactListsTab } from './components/ContactListsTab'
import { CustomerGuide } from './components/CustomerGuide'

// =====================================================
// LOADING FALLBACK
// =====================================================

function TabsLoading() {
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {[1, 2, 3, 4].map(i => <Skeleton key={i} className="h-24" />)}
      </div>
      <Skeleton className="h-[400px] w-full" />
    </div>
  )
}

// =====================================================
// MAIN PAGE
// =====================================================

export default function ManagerCustomersPage() {
  return (
    <div className="space-y-6 p-6" dir="rtl">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold flex items-center gap-2">
          <Users className="h-6 w-6" />
          إدارة العملاء
        </h1>
        <p className="text-sm text-muted-foreground mt-1">
          عرض شامل لجميع العملاء وقوائم الاتصال وجهات اتصال السوشل ميديا
        </p>
      </div>

      {/* Tier Guide */}
      <CustomerGuide />

      {/* Unified Tabs */}
      <Suspense fallback={<TabsLoading />}>
        <UnifiedCustomerTabs>
          {{
            customers: <CustomersTab />,
            contactLists: <ContactListsTab />,
          }}
        </UnifiedCustomerTabs>
      </Suspense>
    </div>
  )
}
