'use client'

import { useState, useRef, useCallback, useEffect, useMemo } from 'react'

// ──────────────────────────────────────────────────────────
// Types
// ──────────────────────────────────────────────────────────

export interface ResizableColumnConfig {
  key: string
  minWidth?: number
  maxWidth?: number
  defaultWidth?: number
}

export interface UseResizableColumnsOptions {
  columns: ResizableColumnConfig[]
  storageKey?: string
  tableRef: React.RefObject<HTMLTableElement | null>
  /** Scrollable container ref — used to cap auto-fit within visible width */
  containerRef?: React.RefObject<HTMLElement | null>
}

export interface ColumnWidthState {
  [key: string]: number
}

export interface UseResizableColumnsReturn {
  widths: ColumnWidthState
  isResizing: boolean
  resizingColumn: string | null
  handleMouseDown: (columnKey: string, e: React.MouseEvent) => void
  handleTouchStart: (columnKey: string, e: React.TouchEvent) => void
  autoFitColumn: (columnKey: string) => void
  autoFitAll: () => void
  resetWidths: () => void
}

// ──────────────────────────────────────────────────────────
// Constants
// ──────────────────────────────────────────────────────────

const DEFAULT_MIN_WIDTH = 60
const DEFAULT_MAX_WIDTH = 800
const DEFAULT_COL_WIDTH = 150

// ──────────────────────────────────────────────────────────
// Persistence
// ──────────────────────────────────────────────────────────

function persist(key: string, widths: ColumnWidthState) {
  try {
    localStorage.setItem(key, JSON.stringify(widths))
  } catch { /* noop */ }
}

function restore(key: string): ColumnWidthState | null {
  try {
    const raw = localStorage.getItem(key)
    if (raw) return JSON.parse(raw)
  } catch { /* noop */ }
  return null
}

// ──────────────────────────────────────────────────────────
// RTL detection
// ──────────────────────────────────────────────────────────

function isRTL(el: HTMLElement): boolean {
  return getComputedStyle(el).direction === 'rtl'
}

// ──────────────────────────────────────────────────────────
// Hook
// ──────────────────────────────────────────────────────────

export function useResizableColumns({
  columns,
  storageKey,
  tableRef,
  containerRef,
}: UseResizableColumnsOptions): UseResizableColumnsReturn {

  const defaultWidths = useMemo(() => {
    const w: ColumnWidthState = {}
    columns.forEach(c => { w[c.key] = c.defaultWidth ?? DEFAULT_COL_WIDTH })
    return w
  }, [columns])

  const [widths, setWidths] = useState<ColumnWidthState>(() => {
    if (storageKey) {
      const saved = restore(storageKey)
      if (saved) {
        // merge saved with defaults for any new columns
        const merged = { ...defaultWidths }
        Object.keys(saved).forEach(k => {
          if (k in merged) merged[k] = saved[k]
        })
        return merged
      }
    }
    return defaultWidths
  })

  const [isResizing, setIsResizing] = useState(false)
  const [resizingColumn, setResizingColumn] = useState<string | null>(null)
  const dragging = useRef(false)
  const startX = useRef(0)
  const startWidth = useRef(0)
  const activeCol = useRef<string | null>(null)
  const rtlRef = useRef(false)

  // find config for column
  const configFor = useCallback((key: string) =>
    columns.find(c => c.key === key), [columns])

  // clamp width
  const clamp = useCallback((key: string, w: number) => {
    const cfg = configFor(key)
    const min = cfg?.minWidth ?? DEFAULT_MIN_WIDTH
    const max = cfg?.maxWidth ?? DEFAULT_MAX_WIDTH
    return Math.min(max, Math.max(min, Math.round(w)))
  }, [configFor])

  // ── Mouse drag ──────────────────────────────────────────
  const handleMouseDown = useCallback((columnKey: string, e: React.MouseEvent) => {
    e.preventDefault()
    e.stopPropagation()
    dragging.current = true
    activeCol.current = columnKey
    startX.current = e.clientX
    startWidth.current = widths[columnKey] ?? DEFAULT_COL_WIDTH
    rtlRef.current = tableRef.current ? isRTL(tableRef.current) : false
    setIsResizing(true)
    setResizingColumn(columnKey)
    document.body.style.cursor = 'col-resize'
    document.body.style.userSelect = 'none'
  }, [widths, tableRef])

  useEffect(() => {
    const onMove = (e: MouseEvent) => {
      if (!dragging.current || !activeCol.current) return
      const diff = rtlRef.current
        ? startX.current - e.clientX
        : e.clientX - startX.current
      const newW = clamp(activeCol.current, startWidth.current + diff)
      setWidths(prev => ({ ...prev, [activeCol.current!]: newW }))
    }
    const onUp = () => {
      if (!dragging.current) return
      dragging.current = false
      setIsResizing(false)
      setResizingColumn(null)
      document.body.style.cursor = ''
      document.body.style.userSelect = ''
      // persist
      if (storageKey) {
        setWidths(current => { persist(storageKey, current); return current })
      }
    }
    window.addEventListener('mousemove', onMove)
    window.addEventListener('mouseup', onUp)
    return () => {
      window.removeEventListener('mousemove', onMove)
      window.removeEventListener('mouseup', onUp)
    }
  }, [clamp, storageKey])

  // ── Touch drag ──────────────────────────────────────────
  const handleTouchStart = useCallback((columnKey: string, e: React.TouchEvent) => {
    dragging.current = true
    activeCol.current = columnKey
    startX.current = e.touches[0].clientX
    startWidth.current = widths[columnKey] ?? DEFAULT_COL_WIDTH
    rtlRef.current = tableRef.current ? isRTL(tableRef.current) : false
    setIsResizing(true)
    setResizingColumn(columnKey)
  }, [widths, tableRef])

  useEffect(() => {
    const onMove = (e: TouchEvent) => {
      if (!dragging.current || !activeCol.current) return
      e.preventDefault()
      const diff = rtlRef.current
        ? startX.current - e.touches[0].clientX
        : e.touches[0].clientX - startX.current
      const newW = clamp(activeCol.current, startWidth.current + diff)
      setWidths(prev => ({ ...prev, [activeCol.current!]: newW }))
    }
    const onEnd = () => {
      if (!dragging.current) return
      dragging.current = false
      setIsResizing(false)
      setResizingColumn(null)
      if (storageKey) {
        setWidths(current => { persist(storageKey, current); return current })
      }
    }
    window.addEventListener('touchmove', onMove, { passive: false })
    window.addEventListener('touchend', onEnd)
    return () => {
      window.removeEventListener('touchmove', onMove)
      window.removeEventListener('touchend', onEnd)
    }
  }, [clamp, storageKey])

  // ── Measure natural width of a single column ───────────
  const measureColumn = useCallback((columnKey: string): number => {
    const table = tableRef.current
    if (!table) return 0

    const colIndex = columns.findIndex(c => c.key === columnKey)
    if (colIndex === -1) return 0

    let maxContent = 0
    const rows = table.querySelectorAll('tr')
    rows.forEach(row => {
      const cells = row.querySelectorAll('th, td')
      const cell = cells[colIndex] as HTMLElement | undefined
      if (!cell) return
      // temporarily remove width constraint to measure natural content
      const oldW = cell.style.width
      const oldMinW = cell.style.minWidth
      const oldMaxW = cell.style.maxWidth
      cell.style.width = 'auto'
      cell.style.minWidth = 'auto'
      cell.style.maxWidth = 'none'
      const natural = cell.scrollWidth + 2 // +2 for sub-pixel safety
      cell.style.width = oldW
      cell.style.minWidth = oldMinW
      cell.style.maxWidth = oldMaxW
      if (natural > maxContent) maxContent = natural
    })

    return maxContent
  }, [columns, tableRef])

  // ── Auto-fit single column ──────────────────────────────
  const autoFitColumn = useCallback((columnKey: string) => {
    const natural = measureColumn(columnKey)
    if (natural > 0) {
      const clamped = clamp(columnKey, natural)
      setWidths(prev => {
        const next = { ...prev, [columnKey]: clamped }
        if (storageKey) persist(storageKey, next)
        return next
      })
    }
  }, [measureColumn, clamp, storageKey])

  // ── Auto-fit all columns (container-aware) ──────────────
  const autoFitAll = useCallback(() => {
    // 1. Measure the natural width each column wants
    const measured: Record<string, number> = {}
    columns.forEach(c => {
      const natural = measureColumn(c.key)
      measured[c.key] = natural > 0 ? natural : (c.defaultWidth ?? DEFAULT_COL_WIDTH)
    })

    // 2. Clamp each column individually first
    const clamped: Record<string, number> = {}
    columns.forEach(c => {
      clamped[c.key] = clamp(c.key, measured[c.key])
    })

    // 3. Get available container width
    const container = containerRef?.current ?? tableRef.current?.parentElement
    const availableWidth = container ? container.clientWidth : 0

    if (availableWidth > 0) {
      const totalClamped = Object.values(clamped).reduce((s, w) => s + w, 0)

      if (totalClamped > availableWidth) {
        // Scale down proportionally so columns fit within the container
        const scale = availableWidth / totalClamped
        columns.forEach(c => {
          const cfg = configFor(c.key)
          const min = cfg?.minWidth ?? DEFAULT_MIN_WIDTH
          clamped[c.key] = Math.max(min, Math.round(clamped[c.key] * scale))
        })
      }
    }

    setWidths(clamped)
    if (storageKey) persist(storageKey, clamped)
  }, [columns, measureColumn, clamp, configFor, containerRef, tableRef, storageKey])

  // ── Reset to defaults ───────────────────────────────────
  const resetWidths = useCallback(() => {
    setWidths(defaultWidths)
    if (storageKey) {
      try { localStorage.removeItem(storageKey) } catch { /* noop */ }
    }
  }, [defaultWidths, storageKey])

  return {
    widths,
    isResizing,
    resizingColumn,
    handleMouseDown,
    handleTouchStart,
    autoFitColumn,
    autoFitAll,
    resetWidths,
  }
}
