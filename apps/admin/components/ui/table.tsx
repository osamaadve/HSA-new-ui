'use client'

import * as React from "react"
import { useRef, useMemo } from "react"
import { ArrowDownUp, ChevronUp, Minus, SlidersHorizontal } from "lucide-react"

import { cn } from "@/lib/utils"
import { Pagination } from "@/components/ui/pagination"
import {
  useResizableColumns,
  type ResizableColumnConfig,
} from "@/components/ui/use-resizable-columns"

export interface TableColumn<T> {
  key: keyof T | string
  label: string
  sortable?: boolean
  width?: string
  align?: "left" | "center" | "right"
  render?: (value: T[keyof T] | undefined, row: T) => React.ReactNode
  /** Enable drag-to-resize on this column (ignored if table resizable=false) */
  resizable?: boolean
  /** Min width in px when resizable */
  minWidth?: number
  /** Max width in px when resizable */
  maxWidth?: number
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
  /** Enable resizable columns via drag handles */
  resizable?: boolean
  /** localStorage key to persist column widths across sessions */
  resizeStorageKey?: string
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
  resizable = false,
  resizeStorageKey,
}: DataTableProps<T>) {
  const tableRef = useRef<HTMLTableElement>(null)
  const scrollContainerRef = useRef<HTMLDivElement>(null)

  // Build resizable config from columns
  const resizableConfigs = useMemo<ResizableColumnConfig[]>(() => {
    if (!resizable) return []
    return columns.map((col) => ({
      key: String(col.key),
      minWidth: col.minWidth ?? 60,
      maxWidth: col.maxWidth ?? 800,
      defaultWidth: col.width ? parseInt(col.width, 10) || 150 : 150,
    }))
  }, [resizable, columns])

  const {
    widths,
    isResizing,
    resizingColumn,
    handleMouseDown: onResizeMouseDown,
    handleTouchStart: onResizeTouchStart,
    autoFitColumn,
    autoFitAll,
  } = useResizableColumns({
    columns: resizableConfigs,
    storageKey: resizeStorageKey,
    tableRef,
    containerRef: scrollContainerRef,
  })

  // Compute explicit table width so table-fixed doesn't distribute extra space
  const tableWidth = useMemo(() => {
    if (!resizable) return undefined
    const total = Object.values(widths).reduce((sum, w) => sum + w, 0)
    return total > 0 ? total : undefined
  }, [resizable, widths])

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
    <div className={cn(
      "w-full overflow-clip rounded-2xl border border-border bg-card",
      isResizing && "select-none",
    )}>
      {/* Auto-fit all button — shown only when resizable */}
      {resizable && data.length > 0 && !loading && (
        <div className="flex items-center justify-end px-4 py-1.5 border-b border-border/40 bg-muted/30">
          <button
            type="button"
            onClick={autoFitAll}
            className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-primary transition-colors px-2 py-1 rounded-md hover:bg-primary/5"
            title="ملاءمة تلقائية لجميع الأعمدة"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            <span>ملاءمة تلقائية</span>
          </button>
        </div>
      )}

      <div
        ref={scrollContainerRef}
        className={cn(
          "overflow-x-auto",
          // Non-resizable tables still use lg breakpoint for the card fallback
          !resizable && "hidden lg:block",
        )}
      >
        <table
          ref={tableRef}
          className={cn(
            "text-sm",
            resizable ? "table-fixed" : "w-full min-w-[640px]",
          )}
          style={resizable
            ? { tableLayout: 'fixed', width: tableWidth ? `${tableWidth}px` : '100%', minWidth: '100%' }
            : undefined
          }
        >
          {caption ? <caption className="sr-only">{caption}</caption> : null}
          <thead className="bg-muted/60">
            <tr>
              {selection ? (
                <th className="w-12 px-4 py-3 text-right text-muted-foreground">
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
                const colKey = String(column.key)
                const isActive = sorting?.column === column.key
                const sortState =
                  sorting && isActive
                    ? sorting.direction === "asc"
                      ? "ascending"
                      : "descending"
                    : "none"
                const isColResizable = resizable && column.resizable !== false
                const colWidth = resizable ? widths[colKey] : undefined

                return (
                  <th
                    key={colKey}
                    scope="col"
                    style={{
                      width: colWidth ? `${colWidth}px` : column.width,
                      minWidth: colWidth ? `${colWidth}px` : undefined,
                      maxWidth: colWidth ? `${colWidth}px` : undefined,
                      position: 'relative',
                    }}
                    className={cn(
                      "px-4 py-3 text-xs font-medium uppercase tracking-wide text-muted-foreground text-right",
                      column.align === "center" && "text-center",
                      column.align === "left" && "text-left",
                      resizable && "group/th",
                    )}
                    aria-sort={column.sortable ? sortState : undefined}
                  >
                    <div className={cn("flex items-center gap-1", resizable && "overflow-hidden")}>
                      <div className="flex-1 min-w-0 truncate">
                        {column.sortable ? (
                          <button
                            type="button"
                            onClick={() => handleSort(colKey)}
                            className="group inline-flex items-center gap-1"
                            aria-pressed={isActive}
                          >
                            {column.label}
                            <SortIndicator active={isActive} direction={sorting?.direction} />
                          </button>
                        ) : (
                          column.label
                        )}
                      </div>

                      {/* Auto-fit button per column */}
                      {isColResizable && (
                        <button
                          type="button"
                          onClick={(e) => { e.stopPropagation(); autoFitColumn(colKey) }}
                          className="flex-shrink-0 opacity-0 group-hover/th:opacity-100 hover:opacity-100 focus-visible:opacity-100 p-0.5 rounded transition-opacity text-muted-foreground/60 hover:text-primary"
                          title="ملاءمة تلقائية للعمود"
                          aria-label={`Auto-fit column ${column.label}`}
                        >
                          <SlidersHorizontal className="h-3 w-3" />
                        </button>
                      )}
                    </div>

                    {/* Resize drag handle */}
                    {isColResizable && (
                      <ResizeHandle
                        columnKey={colKey}
                        isActive={resizingColumn === colKey}
                        onMouseDown={onResizeMouseDown}
                        onTouchStart={onResizeTouchStart}
                      />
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
                    <div className="h-4 w-3/4 skeleton" />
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
                    {columns.map((column) => {
                      const ck = String(column.key)
                      const cw = resizable ? widths[ck] : undefined
                      return (
                        <td
                          key={`${rowId}-${ck}`}
                          style={{
                            width: cw ? `${cw}px` : undefined,
                            minWidth: cw ? `${cw}px` : undefined,
                            maxWidth: cw ? `${cw}px` : undefined,
                          }}
                          className={cn(
                            "px-4 py-3 text-sm text-foreground text-right",
                            column.align === "center" && "text-center",
                            column.align === "left" && "text-left",
                            resizable && "overflow-hidden text-ellipsis",
                          )}
                          data-title={column.label}
                        >
                          <div className={cn(resizable && "truncate")}>
                            {renderCell(row, column)}
                          </div>
                        </td>
                      )
                    })}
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

      {/* Mobile card fallback — only for non-resizable tables */}
      <div className={cn(
        "space-y-3 p-4",
        resizable ? "hidden" : "lg:hidden",
      )}>
        {loading
          ? Array.from({ length: 3 }).map((_, index) => (
            <div key={`mobile-skeleton-${index}`} className="h-24 skeleton" />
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

// ──────────────────────────────────────────────────────────
// Resize Handle (drag target between columns)
// ──────────────────────────────────────────────────────────

interface ResizeHandleProps {
  columnKey: string
  isActive: boolean
  onMouseDown: (columnKey: string, e: React.MouseEvent) => void
  onTouchStart: (columnKey: string, e: React.TouchEvent) => void
}

function ResizeHandle({ columnKey, isActive, onMouseDown, onTouchStart }: ResizeHandleProps) {
  return (
    <div
      role="separator"
      aria-orientation="vertical"
      className={cn(
        "absolute top-0 bottom-0 cursor-col-resize z-20 group/handle",
        // 12px wide, centered on the column edge for easy grabbing
        "w-3 -end-1.5",
      )}
      onMouseDown={(e) => onMouseDown(columnKey, e)}
      onTouchStart={(e) => onTouchStart(columnKey, e)}
    >
      {/* Visible line */}
      <div
        className={cn(
          "absolute top-1 bottom-1 start-1/2 -translate-x-1/2 w-px rounded-full transition-all duration-150",
          isActive
            ? "bg-primary/70 w-0.5"
            : "bg-transparent group-hover/handle:bg-primary/40",
        )}
      />
    </div>
  )
}

// ──────────────────────────────────────────────────────────
// Sort Indicator
// ──────────────────────────────────────────────────────────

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

