"use client"

import { MediaLibrary } from "@/components/media"

export default function ManagerMediaPage() {
  return (
    <div className="flex h-[calc(100vh-4rem)] flex-col bg-background page-enter">
      <div className="flex items-center justify-between border-b border-border px-6 py-4">
        <div>
          <h1 className="text-xl font-heading font-semibold">مكتبة الوسائط</h1>
          <p className="text-sm text-muted-foreground">إدارة الصور والفيديوهات والمستندات</p>
        </div>
      </div>
      <div className="flex-1 overflow-hidden">
        <MediaLibrary />
      </div>
    </div>
  )
}
