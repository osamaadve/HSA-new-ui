import { ChevronLeft, ChevronRight, MoreHorizontal } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"

interface PaginationProps {
  page: number
  total: number
  pageSize: number
  onPageChange: (page: number) => void
  onPageSizeChange?: (size: number) => void
  pageSizeOptions?: number[]
  siblingCount?: number
}

export const Pagination = ({
  page,
  total,
  pageSize,
  onPageChange,
  onPageSizeChange,
  pageSizeOptions = [10, 20, 50],
  siblingCount = 1,
}: PaginationProps) => {
  const totalPages = Math.max(1, Math.ceil(total / pageSize))
  const currentPage = Math.min(page, totalPages)

  const goToPage = (next: number) => {
    const target = Math.min(Math.max(1, next), totalPages)
    onPageChange(target)
  }

  const createRange = () => {
    const pages: (number | string)[] = []
    const leftSibling = Math.max(currentPage - siblingCount, 1)
    const rightSibling = Math.min(currentPage + siblingCount, totalPages)

    if (leftSibling > 2) {
      pages.push(1, "left-ellipsis")
    } else {
      for (let i = 1; i < leftSibling; i++) pages.push(i)
    }

    for (let i = leftSibling; i <= rightSibling; i++) {
      pages.push(i)
    }

    if (rightSibling < totalPages - 1) {
      pages.push("right-ellipsis", totalPages)
    } else {
      for (let i = rightSibling + 1; i <= totalPages; i++) pages.push(i)
    }

    return Array.from(new Set(pages))
  }

  return (
    <div className="flex w-full flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
      <div className="flex items-center gap-2 text-sm text-muted-foreground">
        <span>Rows per page:</span>
        <Select
          value={String(pageSize)}
          onValueChange={(value) => onPageSizeChange?.(Number(value))}
        >
          <SelectTrigger className="h-9 w-24">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {pageSizeOptions.map((option) => (
              <SelectItem key={option} value={String(option)}>
                {option}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <span className="hidden lg:inline">
          Showing {(currentPage - 1) * pageSize + 1}-
          {Math.min(currentPage * pageSize, total)} of {total}
        </span>
      </div>

      <div className="flex items-center gap-2">
        <Button
          variant="ghost"
          size="icon"
          aria-label="Previous page"
          onClick={() => goToPage(currentPage - 1)}
          disabled={currentPage === 1}
        >
          <ChevronLeft className="h-4 w-4" />
        </Button>
        <nav aria-label="Pagination" className="flex items-center gap-1">
          {createRange().map((item) =>
            typeof item === "number" ? (
              <button
                key={item}
                type="button"
                onClick={() => goToPage(item)}
                className={`min-w-9 rounded-lg px-3 py-1.5 text-sm font-medium ${
                  item === currentPage
                    ? "bg-primary text-primary-foreground"
                    : "text-foreground hover:bg-muted"
                }`}
                aria-current={item === currentPage ? "page" : undefined}
              >
                {item}
              </button>
            ) : (
              <span key={item} aria-hidden className="px-2">
                <MoreHorizontal className="h-4 w-4 text-muted-foreground" />
              </span>
            ),
          )}
        </nav>
        <Button
          variant="ghost"
          size="icon"
          aria-label="Next page"
          onClick={() => goToPage(currentPage + 1)}
          disabled={currentPage === totalPages}
        >
          <ChevronRight className="h-4 w-4" />
        </Button>
      </div>
    </div>
  )
}

export const PaginationSummary = ({
  page,
  pageSize,
  total,
}: {
  page: number
  pageSize: number
  total: number
}) => {
  const start = total === 0 ? 0 : (page - 1) * pageSize + 1
  const end = Math.min(page * pageSize, total)
  return (
    <p className="text-sm text-muted-foreground">
      Showing {start}-{end} of {total} results
    </p>
  )
}

