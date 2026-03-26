import * as React from "react"
import { ArrowDownUp, ChevronUp, Minus } from "lucide-react"

import { cn } from "@/lib/utils"
import { Pagination } from "@/components/ui/pagination"

export interface TableColumn<T> {
  key: keyof T | string
  label: string
  sortable?: boolean
  width?: string
  align?: "left" | "center" | "right"
  render?: (value: T[keyof T] | undefined, row: T) => React.ReactNode
}

export interface TableSorting {
  column: string | null
  direction: "asc" | "desc"
  onSort?: (column: string) => void
}

export interface TablePagination {
  page: number
  limit: number
  total: number
  onPageChange: (page: number) => void
  onLimitChange?: (limit: number) => void
}

export interface TableSelection<T> {
  selectedIds: string[]
  onSelect: (ids: string[]) => void
  getRowId?: (row: T) => string
}

interface DataTableProps<T extends Record<string, unknown>> {
  columns: TableColumn<T>[]
  data: T[]
  sorting?: TableSorting
  pagination?: TablePagination
  selection?: TableSelection<T>
  loading?: boolean
  emptyState?: React.ReactNode
  caption?: string
  onRowClick?: (row: T) => void
}

export function DataTable<T extends Record<string, unknown>>({
  columns,
  data,
  sorting,
  pagination,
  selection,
  loading,
  emptyState,
  caption,
  onRowClick,
}: DataTableProps<T>) {
  const getRowId =
    selection?.getRowId ??
    ((row: T, index: number) => (row.id as string | undefined) ?? `row-${index}`)

  const toggleRow = (row: T) => {
    if (!selection) return
    const id = getRowId(row, 0)
    const exists = selection.selectedIds.includes(id)
    selection.onSelect(
      exists
        ? selection.selectedIds.filter((storedId) => storedId !== id)
        : [...selection.selectedIds, id],
    )
  }

  const toggleAll = () => {
    if (!selection) return
    const allIds = data.map((row, index) => getRowId(row, index))
    const allSelected = allIds.every((id) => selection.selectedIds.includes(id))
    selection.onSelect(allSelected ? [] : allIds)
  }

  const allSelected =
    selection &&
    data.length > 0 &&
    data.every((row, index) => selection.selectedIds.includes(getRowId(row, index)))

  const handleSort = (columnKey: string) => {
    if (!sorting || !sorting.onSort) return
    sorting.onSort(columnKey)
  }

  const renderCell = (row: T, column: TableColumn<T>) => {
    const key = column.key as string
    const value = (key in row ? (row as Record<string, unknown>)[key] : undefined) as
      | T[keyof T]
      | undefined
    return column.render ? column.render(value, row) : (value as React.ReactNode)
  }

  const isEmpty = !loading && data.length === 0

  return (
    <div className="w-full overflow-hidden rounded-2xl border border-border bg-card">
      <div className="hidden overflow-auto lg:block">
        <table className="w-full min-w-[720px] text-sm">
          {caption ? <caption className="sr-only">{caption}</caption> : null}
          <thead className="bg-muted/60">
            <tr>
              {selection ? (
                <th className="w-12 px-4 py-3 text-left text-muted-foreground">
                  <input
                    type="checkbox"
                    className="h-4 w-4 accent-primary"
                    checked={Boolean(allSelected)}
                    aria-label="Select all rows"
                    onChange={toggleAll}
                  />
                </th>
              ) : null}
              {columns.map((column) => {
                const isActive = sorting?.column === column.key
                const sortState =
                  sorting && isActive
                    ? sorting.direction === "asc"
                      ? "ascending"
                      : "descending"
                    : "none"
                return (
                  <th
                    key={String(column.key)}
                    scope="col"
                    style={{ width: column.width }}
                    className={cn(
                      "px-4 py-3 text-right text-xs font-medium uppercase tracking-wide text-muted-foreground",
                      column.align === "center" && "text-center",
                      column.align === "left" && "text-left",
                    )}
                    aria-sort={column.sortable ? sortState : undefined}
                  >
                    {column.sortable ? (
                      <button
                        type="button"
                        onClick={() => handleSort(String(column.key))}
                        className="group inline-flex items-center gap-1"
                        aria-pressed={isActive}
                      >
                        {column.label}
                        <SortIndicator active={isActive} direction={sorting?.direction} />
                      </button>
                    ) : (
                      column.label
                    )}
                  </th>
                )
              })}
            </tr>
          </thead>
          <tbody>
            {loading
              ? Array.from({ length: 5 }).map((_, index) => (
                  <tr key={`skeleton-${index}`} className="border-b border-border/70">
                    <td colSpan={columns.length + (selection ? 1 : 0)} className="px-4 py-6">
                      <div className="h-4 w-3/4 animate-pulse rounded bg-muted" />
                    </td>
                  </tr>
                ))
              : data.map((row, rowIndex) => {
                  const rowId = getRowId(row, rowIndex)
                  return (
                    <tr
                      key={rowId}
                      onClick={() => onRowClick?.(row)}
                      className={cn(
                        "border-b border-border/70 transition hover:bg-muted/40",
                        onRowClick && "cursor-pointer"
                      )}
                    >
                      {selection ? (
                        <td className="px-4 py-3">
                          <input
                            type="checkbox"
                            className="h-4 w-4 accent-primary"
                            checked={selection.selectedIds.includes(rowId)}
                            onChange={() => toggleRow(row)}
                            aria-label={`Select row ${rowIndex + 1}`}
                          />
                        </td>
                      ) : null}
                      {columns.map((column) => (
                        <td
                          key={`${rowId}-${String(column.key)}`}
                          className={cn(
                            "px-4 py-3 text-sm text-foreground",
                            column.align === "center" && "text-center",
                            column.align === "left" && "text-left",
                            column.align === "center" && "text-center",
                            column.align === "left" && "text-left",
                          )}
                          data-title={column.label}
                        >
                          {renderCell(row, column)}
                        </td>
                      ))}
                    </tr>
                  )
                })}
          </tbody>
        </table>
        {isEmpty ? (
          <div className="flex flex-col items-center justify-center gap-3 px-6 py-10 text-center text-muted-foreground">
            {emptyState ?? (
              <>
                <Minus className="h-6 w-6" />
                <p>No data available yet.</p>
              </>
            )}
          </div>
        ) : null}
      </div>

      <div className="space-y-3 p-4 lg:hidden">
        {loading
          ? Array.from({ length: 3 }).map((_, index) => (
              <div key={`mobile-skeleton-${index}`} className="h-24 animate-pulse rounded-xl bg-muted" />
            ))
          : data.map((row, rowIndex) => {
              const rowId = getRowId(row, rowIndex)
              return (
                <div
                  key={rowId}
                  onClick={() => onRowClick?.(row)}
                  className={cn(
                    "rounded-xl border border-border/60 p-4 shadow-sm",
                    onRowClick && "cursor-pointer active:bg-muted/40"
                  )}
                  role="group"
                  aria-label={`Row ${rowIndex + 1}`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="space-y-2">
                      {columns.slice(0, 2).map((column) => (
                        <div key={`${rowId}-${String(column.key)}-mobile`}>
                          <p className="text-xs uppercase text-muted-foreground">{column.label}</p>
                          <div className="text-sm font-medium">
                            {renderCell(row, column)}
                          </div>
                        </div>
                      ))}
                    </div>
                    {selection ? (
                      <input
                        type="checkbox"
                        className="h-4 w-4 accent-primary"
                        checked={selection.selectedIds.includes(rowId)}
                        onChange={() => toggleRow(row)}
                        aria-label={`Select row ${rowIndex + 1}`}
                      />
                    ) : null}
                  </div>
                  <dl className="mt-4 grid grid-cols-2 gap-3 text-xs text-muted-foreground">
                    {columns.slice(2).map((column) => (
                      <div key={`${rowId}-${String(column.key)}-meta`}>
                        <dt className="font-medium">{column.label}</dt>
                        <dd className="text-foreground">{renderCell(row, column)}</dd>
                      </div>
                    ))}
                  </dl>
                </div>
              )
            })}
        {isEmpty ? (
          <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-border/80 p-6 text-center text-sm text-muted-foreground">
            {emptyState ?? "No records match the current filters."}
          </div>
        ) : null}
      </div>

      {pagination ? (
        <div className="border-t border-border/70 p-4">
          <Pagination
            page={pagination.page}
            total={pagination.total}
            pageSize={pagination.limit}
            onPageChange={pagination.onPageChange}
            onPageSizeChange={pagination.onLimitChange}
          />
        </div>
      ) : null}
    </div>
  )
}

const SortIndicator = ({
  active,
  direction,
}: {
  active?: boolean
  direction?: "asc" | "desc"
}) => {
  if (!active) {
    return <ArrowDownUp className="h-3 w-3 text-muted-foreground" aria-hidden />
  }
  return (
    <ChevronUp
      className={cn(
        "h-3 w-3 transition-transform",
        direction === "desc" ? "rotate-180" : "",
      )}
      aria-hidden
    />
  )
}

