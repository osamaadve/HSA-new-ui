'use client'

import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Users, Contact2 } from 'lucide-react'
import { useSearchParams, useRouter } from 'next/navigation'

interface UnifiedCustomerTabsProps {
  children: {
    customers: React.ReactNode
    contactLists: React.ReactNode
  }
}

export function UnifiedCustomerTabs({ children }: UnifiedCustomerTabsProps) {
  const searchParams = useSearchParams()
  const router = useRouter()
  const currentTab = searchParams.get('tab') || 'customers'

  const handleTabChange = (value: string) => {
    const params = new URLSearchParams(searchParams.toString())
    params.set('tab', value)
    // Clear other filters when switching tabs
    params.delete('search')
    params.delete('page')
    router.push(`/manager-customers?${params.toString()}`)
  }

  return (
    <Tabs value={currentTab} onValueChange={handleTabChange} className="w-full">
      <TabsList className="grid w-full grid-cols-2 mb-6">
        <TabsTrigger value="customers" className="flex items-center gap-2">
          <Users className="h-4 w-4" />
          <span className="hidden sm:inline">العملاء</span>
        </TabsTrigger>
        <TabsTrigger value="contact-lists" className="flex items-center gap-2">
          <Contact2 className="h-4 w-4" />
          <span className="hidden sm:inline">قوائم الاتصال</span>
        </TabsTrigger>
      </TabsList>

      <TabsContent value="customers" className="mt-0">
        {children.customers}
      </TabsContent>

      <TabsContent value="contact-lists" className="mt-0">
        {children.contactLists}
      </TabsContent>
    </Tabs>
  )
}
