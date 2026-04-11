"use client"

import { useState } from "react"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import {
  Folder, FolderOpen, ChevronLeft, ChevronDown, 
  MoreHorizontal, Pencil, Trash2, FolderPlus,
} from "lucide-react"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"

export interface MediaFolder {
  id: string
  name: string
  slug: string
  parent_folder_id: string | null
  category_id: string | null
  description: string | null
  color: string | null
  file_count: number
  subfolder_count: number
  category_name: string | null
}

interface MediaFolderTreeProps {
  folders: MediaFolder[]
  loading?: boolean
  activeFolderId: string | null
  onFolderSelect: (folderId: string | null) => void
  onCreateFolder?: () => void
  onEditFolder?: (folder: MediaFolder) => void
  onDeleteFolder?: (folder: MediaFolder) => void
}

function FolderNode({
  folder,
  allFolders,
  activeFolderId,
  isActive,
  onSelect,
  onEdit,
  onDelete,
  level = 0,
}: {
  folder: MediaFolder
  allFolders: MediaFolder[]
  activeFolderId: string | null
  isActive: boolean
  onSelect: (id: string) => void
  onEdit?: (folder: MediaFolder) => void
  onDelete?: (folder: MediaFolder) => void
  level?: number
}) {
  const [expanded, setExpanded] = useState(false)
  const children = allFolders.filter((f) => f.parent_folder_id === folder.id)

  return (
    <div>
      <div
        className={cn(
          "group flex items-center gap-2 rounded-xl px-2 py-1.5 text-sm transition-colors cursor-pointer",
          isActive
            ? "bg-primary/10 text-primary font-medium"
            : "text-muted-foreground hover:bg-muted hover:text-foreground",
        )}
        style={{ paddingInlineEnd: `${8 + level * 16}px` }}
      >
        {children.length > 0 ? (
          <button
            onClick={(e) => { e.stopPropagation(); setExpanded(!expanded) }}
            className="shrink-0 rounded p-0.5 hover:bg-muted"
          >
            {expanded
              ? <ChevronDown className="h-3.5 w-3.5" />
              : <ChevronLeft className="h-3.5 w-3.5" />
            }
          </button>
        ) : (
          <span className="w-5 shrink-0" />
        )}

        <button
          onClick={() => onSelect(folder.id)}
          className="flex min-w-0 flex-1 items-center gap-2"
        >
          {isActive
            ? <FolderOpen className="h-4 w-4 shrink-0 text-primary" />
            : <Folder className="h-4 w-4 shrink-0" />
          }
          <span className="truncate">{folder.name}</span>
          {folder.file_count > 0 && (
            <span className="shrink-0 text-xs text-muted-foreground">
              {folder.file_count}
            </span>
          )}
        </button>

        {(onEdit || onDelete) && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild onClick={(e) => e.stopPropagation()}>
              <button className="shrink-0 rounded-lg p-1 opacity-0 transition-opacity hover:bg-muted group-hover:opacity-100">
                <MoreHorizontal className="h-3.5 w-3.5" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-40">
              {onEdit && (
                <DropdownMenuItem onClick={() => onEdit(folder)}>
                  <Pencil className="me-2 h-3.5 w-3.5" /> إعادة تسمية
                </DropdownMenuItem>
              )}
              {onDelete && (
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem className="text-destructive" onClick={() => onDelete(folder)}>
                    <Trash2 className="me-2 h-3.5 w-3.5" /> حذف
                  </DropdownMenuItem>
                </>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>
      {expanded && children.map((child) => (
        <FolderNode
          key={child.id}
          folder={child}
          allFolders={allFolders}
          activeFolderId={activeFolderId}
          isActive={activeFolderId === child.id}
          onSelect={onSelect}
          onEdit={onEdit}
          onDelete={onDelete}
          level={level + 1}
        />
      ))}
    </div>
  )
}

export function MediaFolderTree({
  folders,
  loading = false,
  activeFolderId,
  onFolderSelect,
  onCreateFolder,
  onEditFolder,
  onDeleteFolder,
}: MediaFolderTreeProps) {
  if (loading) {
    return (
      <div className="space-y-1.5 p-2">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-8 rounded-xl" />
        ))}
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-1">
      <div className="mb-1 flex items-center justify-between px-2">
        <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          المجلدات
        </span>
        {onCreateFolder && (
          <Button variant="ghost" size="sm" className="h-6 w-6 p-0" onClick={onCreateFolder}>
            <FolderPlus className="h-3.5 w-3.5" />
          </Button>
        )}
      </div>

      <button
        onClick={() => onFolderSelect(null)}
        className={cn(
          "flex items-center gap-2 rounded-xl px-2 py-1.5 text-sm transition-colors",
          activeFolderId === null
            ? "bg-primary/10 text-primary font-medium"
            : "text-muted-foreground hover:bg-muted hover:text-foreground",
        )}
      >
        <Folder className="h-4 w-4" />
        <span>كل الملفات</span>
      </button>

      {folders.filter((f) => !f.parent_folder_id).map((folder) => (
        <FolderNode
          key={folder.id}
          folder={folder}
          allFolders={folders}
          activeFolderId={activeFolderId}
          isActive={activeFolderId === folder.id}
          onSelect={onFolderSelect}
          onEdit={onEditFolder}
          onDelete={onDeleteFolder}
        />
      ))}

      {folders.length === 0 && (
        <p className="px-2 py-3 text-center text-xs text-muted-foreground">
          لا توجد مجلدات
        </p>
      )}
    </div>
  )
}
