"use client"

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { MediaLibrary } from "./media-library"
import { type MediaFileItem } from "./media-card"

interface MediaPickerDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  onSelect: (files: MediaFileItem[]) => void
  maxSelect?: number
  fileTypeFilter?: string
  title?: string
  apiBasePath?: string
}

export function MediaPickerDialog({
  open,
  onOpenChange,
  onSelect,
  maxSelect = 1,
  fileTypeFilter,
  title = "اختيار ملف وسائط",
  apiBasePath,
}: MediaPickerDialogProps) {
  const handleSelect = (files: MediaFileItem[]) => {
    onSelect(files)
    onOpenChange(false)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex h-[80vh] max-w-4xl flex-col overflow-hidden p-0">
        <DialogHeader className="border-b border-border px-6 py-4">
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription className="sr-only">اختيار ملف من مكتبة الوسائط</DialogDescription>
        </DialogHeader>
        <div className="flex-1 overflow-hidden">
          <MediaLibrary
            mode="picker"
            onSelect={handleSelect}
            maxSelect={maxSelect}
            fileTypeFilter={fileTypeFilter}
            apiBasePath={apiBasePath}
          />
        </div>
      </DialogContent>
    </Dialog>
  )
}
