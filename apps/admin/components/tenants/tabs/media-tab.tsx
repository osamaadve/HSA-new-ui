"use client"

import { Tenant } from "@/lib/types/tenant"
import { MediaLibrary } from "@/components/media/media-library"

interface MediaTabProps {
    tenant: Tenant
}

export function MediaTab({ tenant }: MediaTabProps) {
    const apiBasePath = `/api/admin/tenants/${tenant.id}/media`

    return (
        <div className="flex h-[calc(100vh-220px)] flex-col">
            <div className="mb-4">
                <h2 className="text-lg font-semibold">مكتبة الوسائط</h2>
                <p className="text-sm text-muted-foreground">
                    إدارة ملفات الوسائط للمستأجر {tenant.name || tenant.subdomain}
                </p>
            </div>
            <div className="flex-1 overflow-hidden rounded-xl border border-border">
                <MediaLibrary apiBasePath={apiBasePath} />
            </div>
        </div>
    )
}
