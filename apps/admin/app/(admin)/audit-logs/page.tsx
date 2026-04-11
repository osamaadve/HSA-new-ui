import { Suspense } from 'react'
import AuditLogsContent from './audit-logs-content'
import AuditLogsLoading from './loading'

export const metadata = {
  title: 'سجلات التدقيق',
  description: 'عرض وتتبع جميع العمليات والتغييرات في النظام',
}

export default function AuditLogsPage() {
  return (
    <Suspense fallback={<AuditLogsLoading />}>
      <AuditLogsContent />
    </Suspense>
  )
}
