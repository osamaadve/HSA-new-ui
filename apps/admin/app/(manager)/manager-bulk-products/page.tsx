"use client"

import { useState, useEffect, useCallback, useRef, useMemo } from "react"
import {
    Plus, Trash2, Send, Package, FileSpreadsheet,
    Loader2, CheckCircle2, XCircle, AlertTriangle,
    RotateCcw, ClipboardPaste, ChevronDown, X, Copy
} from "lucide-react"

import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { useToast } from "@/components/ui/use-toast"
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import {
    Tooltip,
    TooltipContent,
    TooltipProvider,
    TooltipTrigger,
} from "@/components/ui/tooltip"

// ─── Types ──────────────────────────────────────────────────────

interface ProductCategory {
    id: string
    name_ar: string
    name_en?: string | null
    is_active: boolean
}

interface ProductRow {
    id: string // client-side unique ID
    name_ar: string
    name_en: string
    category_id: string | null
    price: string
    sale_price: string
    currency: string
    sku: string
    stock_quantity: string
    is_active: boolean
    is_featured: boolean
    status: "pending" | "sending" | "success" | "error"
    error?: string
}

type EditableField = keyof Pick<
    ProductRow,
    "name_ar" | "name_en" | "price" | "sale_price" | "sku" | "stock_quantity"
>

// ─── Column Definitions ─────────────────────────────────────────

const COLUMNS = [
    { key: "name_ar", label: "اسم المنتج (عربي)", letter: "A", width: "min-w-[200px]", type: "text" as const, required: true },
    { key: "name_en", label: "اسم المنتج (إنجليزي)", letter: "B", width: "min-w-[180px]", type: "text" as const },
    { key: "category_id", label: "الفئة", letter: "C", width: "min-w-[160px]", type: "select" as const },
    { key: "price", label: "السعر", letter: "D", width: "min-w-[110px]", type: "number" as const },
    { key: "sale_price", label: "سعر التخفيض", letter: "E", width: "min-w-[110px]", type: "number" as const },
    { key: "currency", label: "العملة", letter: "F", width: "min-w-[100px]", type: "currency" as const },
    { key: "sku", label: "SKU", letter: "G", width: "min-w-[110px]", type: "text" as const },
    { key: "stock_quantity", label: "الكمية", letter: "H", width: "min-w-[90px]", type: "number" as const },
    { key: "is_active", label: "نشط", letter: "I", width: "min-w-[70px]", type: "boolean" as const },
    { key: "is_featured", label: "مميز", letter: "J", width: "min-w-[70px]", type: "boolean" as const },
] as const

const CURRENCIES = [
    { value: "YER", label: "ر.ي", nameAr: "ريال يمني", index: 1 },
    { value: "SAR", label: "ر.س", nameAr: "ريال سعودي", index: 2 },
    { value: "USD", label: "$", nameAr: "دولار امريكي", index: 3 },
]

/**
 * Resolve currency from pasted value: accepts index number, code, or Arabic name
 */
function resolveCurrency(input: string): string {
    const trimmed = input.trim()
    // Match by index number
    const byIndex = CURRENCIES.find(c => String(c.index) === trimmed)
    if (byIndex) return byIndex.value
    // Match by currency code (case-insensitive)
    const byCode = CURRENCIES.find(c => c.value.toLowerCase() === trimmed.toLowerCase())
    if (byCode) return byCode.value
    // Match by Arabic name
    const byName = CURRENCIES.find(c => c.nameAr === trimmed)
    if (byName) return byName.value
    // Match by label (ر.س, ر.ي, $)
    const byLabel = CURRENCIES.find(c => c.label === trimmed)
    if (byLabel) return byLabel.value
    // Default
    return "SAR"
}

/**
 * Resolve category from pasted value: accepts index number, id, or Arabic/English name
 */
function resolveCategory(input: string, categories: ProductCategory[]): string | null {
    const trimmed = input.trim()
    if (!trimmed) return null
    const activeCategories = categories.filter(c => c.is_active)
    // Match by index number (1-based)
    const indexNum = parseInt(trimmed, 10)
    if (!isNaN(indexNum) && indexNum >= 1 && indexNum <= activeCategories.length) {
        return activeCategories[indexNum - 1]?.id || null
    }
    // Match by category id
    const byId = categories.find(c => c.id === trimmed)
    if (byId) return byId.id
    // Match by Arabic name
    const byNameAr = categories.find(c => c.name_ar === trimmed)
    if (byNameAr) return byNameAr.id
    // Match by English name
    const byNameEn = categories.find(c => c.name_en === trimmed)
    if (byNameEn) return byNameEn.id
    return null
}

// ─── Helpers ────────────────────────────────────────────────────

function generateId(): string {
    return `row_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`
}

function createEmptyRow(): ProductRow {
    return {
        id: generateId(),
        name_ar: "",
        name_en: "",
        category_id: null,
        price: "",
        sale_price: "",
        currency: "SAR",
        sku: "",
        stock_quantity: "0",
        is_active: true,
        is_featured: false,
        status: "pending",
    }
}

function isRowValid(row: ProductRow): boolean {
    return row.name_ar.trim().length >= 2
}

function isRowEmpty(row: ProductRow): boolean {
    return (
        !row.name_ar.trim() &&
        !row.name_en.trim() &&
        !row.price &&
        !row.sale_price &&
        !row.sku
    )
}

// ─── Component ──────────────────────────────────────────────────

export default function ManagerBulkProductsPage() {
    const { toast } = useToast()

    // State
    const [categories, setCategories] = useState<ProductCategory[]>([])
    const [existingProducts, setExistingProducts] = useState<{ name_ar: string; sku?: string }[]>([])
    const [loadingCategories, setLoadingCategories] = useState(true)
    const [rows, setRows] = useState<ProductRow[]>(() =>
        Array.from({ length: 5 }, () => createEmptyRow())
    )
    const [activeCell, setActiveCell] = useState<{ rowIndex: number; colKey: string } | null>(null)
    const [isSending, setIsSending] = useState(false)
    const [sendProgress, setSendProgress] = useState({ current: 0, total: 0, success: 0, failed: 0 })
    const [showClearDialog, setShowClearDialog] = useState(false)
    const [showResultSummary, setShowResultSummary] = useState(false)

    // Refs
    const tableRef = useRef<HTMLDivElement>(null)
    const inputRefs = useRef<Map<string, HTMLInputElement | HTMLSelectElement>>(new Map())

    // ─── Unsaved Changes Warning ──────────────────────────────

    const hasUnsavedData = useMemo(() => {
        return rows.some(r => !isRowEmpty(r) && r.status !== "success")
    }, [rows])

    useEffect(() => {
        const handleBeforeUnload = (e: BeforeUnloadEvent) => {
            if (hasUnsavedData) {
                e.preventDefault()
                e.returnValue = "لديك بيانات لم يتم إرسالها. هل أنت متأكد من مغادرة الصفحة؟"
                return e.returnValue
            }
        }
        window.addEventListener("beforeunload", handleBeforeUnload)
        return () => window.removeEventListener("beforeunload", handleBeforeUnload)
    }, [hasUnsavedData])

    // ─── Duplicate Detection ──────────────────────────────────

    const duplicateMap = useMemo(() => {
        const map = new Map<number, { type: "table" | "existing"; matchField: string }>()
        const filledRows = rows.map((r, i) => ({ row: r, index: i })).filter(({ row }) => !isRowEmpty(row))

        for (let i = 0; i < filledRows.length; i++) {
            const { row, index } = filledRows[i]
            const nameAr = row.name_ar.trim().toLowerCase()
            const sku = row.sku.trim().toLowerCase()

            // Check against existing products in database
            if (nameAr) {
                const existingMatch = existingProducts.find(
                    p => p.name_ar.trim().toLowerCase() === nameAr
                )
                if (existingMatch) {
                    map.set(index, { type: "existing", matchField: "name_ar" })
                    continue
                }
            }
            if (sku) {
                const existingSkuMatch = existingProducts.find(
                    p => p.sku && p.sku.trim().toLowerCase() === sku
                )
                if (existingSkuMatch) {
                    map.set(index, { type: "existing", matchField: "sku" })
                    continue
                }
            }

            // Check against other rows in the same table
            for (let j = 0; j < i; j++) {
                const other = filledRows[j]
                if (nameAr && other.row.name_ar.trim().toLowerCase() === nameAr) {
                    map.set(index, { type: "table", matchField: "name_ar" })
                    break
                }
                if (sku && other.row.sku.trim().toLowerCase() === sku) {
                    map.set(index, { type: "table", matchField: "sku" })
                    break
                }
            }
        }
        return map
    }, [rows, existingProducts])

    const duplicateCount = duplicateMap.size

    // ─── Data Fetching ────────────────────────────────────────

    useEffect(() => {
        fetchCategories()
        fetchExistingProducts()
    }, [])

    const fetchCategories = async () => {
        try {
            setLoadingCategories(true)
            const response = await fetch("/api/manager/product-categories?include_inactive=true")
            if (!response.ok) throw new Error("Failed to fetch categories")
            const data = await response.json()
            if (data.success) {
                setCategories(data.data || [])
            }
        } catch (error) {
            console.error("Error fetching categories:", error)
            toast({
                title: "خطأ",
                description: "فشل في تحميل الفئات",
                variant: "destructive",
            })
        } finally {
            setLoadingCategories(false)
        }
    }

    const fetchExistingProducts = async () => {
        try {
            const response = await fetch("/api/manager/products?limit=500")
            if (!response.ok) return
            const data = await response.json()
            if (data.success && data.data) {
                setExistingProducts(
                    data.data.map((p: { name_ar: string; sku?: string }) => ({
                        name_ar: p.name_ar,
                        sku: p.sku,
                    }))
                )
            }
        } catch (error) {
            console.error("Error fetching existing products:", error)
        }
    }

    // ─── Row Management ───────────────────────────────────────

    const addRow = useCallback(() => {
        setRows((prev) => [...prev, createEmptyRow()])
    }, [])

    const addMultipleRows = useCallback((count: number) => {
        setRows((prev) => [...prev, ...Array.from({ length: count }, () => createEmptyRow())])
    }, [])

    const removeRow = useCallback((index: number) => {
        setRows((prev) => {
            if (prev.length <= 1) {
                // Keep at least one row, just reset it
                return [createEmptyRow()]
            }
            return prev.filter((_, i) => i !== index)
        })
    }, [])

    const clearAll = useCallback(() => {
        setRows(Array.from({ length: 5 }, () => createEmptyRow()))
        setSendProgress({ current: 0, total: 0, success: 0, failed: 0 })
        setShowResultSummary(false)
        setShowClearDialog(false)
    }, [])

    const updateRow = useCallback((index: number, field: string, value: string | boolean | null) => {
        setRows((prev) => {
            const updated = [...prev]
            updated[index] = { ...updated[index], [field]: value, status: "pending", error: undefined }
            return updated
        })
    }, [])

    // ─── Excel Paste Handler ──────────────────────────────────

    const handlePaste = useCallback(
        (e: React.ClipboardEvent) => {
            const clipboardData = e.clipboardData.getData("text/plain")
            if (!clipboardData) return

            // Parse TSV data (Excel copies as tab-separated)
            const pastedRows = clipboardData
                .split("\n")
                .map((line) => line.split("\t").map((cell) => cell.trim()))
                .filter((row) => row.some((cell) => cell.length > 0))

            if (pastedRows.length === 0) return

            e.preventDefault()

            const startRowIndex = activeCell?.rowIndex ?? rows.length
            const startColIndex = activeCell
                ? COLUMNS.findIndex((c) => c.key === activeCell.colKey)
                : 0

            setRows((prev) => {
                const updated = [...prev]

                // Ensure we have enough rows
                while (updated.length < startRowIndex + pastedRows.length) {
                    updated.push(createEmptyRow())
                }

                pastedRows.forEach((pastedCells, rowOffset) => {
                    const targetRowIndex = startRowIndex + rowOffset

                    pastedCells.forEach((cellValue, colOffset) => {
                        const targetColIndex = startColIndex + colOffset
                        if (targetColIndex >= COLUMNS.length) return

                        const col = COLUMNS[targetColIndex]
                        if (!col) return

                        if (col.type === "boolean") {
                            const boolVal =
                                cellValue === "1" ||
                                cellValue.toLowerCase() === "true" ||
                                cellValue === "نعم" ||
                                cellValue === "✓"
                            updated[targetRowIndex] = {
                                ...updated[targetRowIndex],
                                [col.key]: boolVal,
                                status: "pending",
                                error: undefined,
                            }
                        } else if (col.key === "category_id") {
                            // Resolve category by index, id, or name
                            const resolvedCatId = resolveCategory(cellValue, categories)
                            updated[targetRowIndex] = {
                                ...updated[targetRowIndex],
                                category_id: resolvedCatId,
                                status: "pending",
                                error: undefined,
                            }
                        } else if (col.key === "currency") {
                            // Resolve currency by index, code, or Arabic name
                            const resolvedCurrency = resolveCurrency(cellValue)
                            updated[targetRowIndex] = {
                                ...updated[targetRowIndex],
                                currency: resolvedCurrency,
                                status: "pending",
                                error: undefined,
                            }
                        } else {
                            updated[targetRowIndex] = {
                                ...updated[targetRowIndex],
                                [col.key]: cellValue,
                                status: "pending",
                                error: undefined,
                            }
                        }
                    })
                })

                return updated
            })

            toast({
                title: "تم اللصق",
                description: `تم لصق ${pastedRows.length} صف بنجاح`,
            })
        },
        [activeCell, rows.length, categories, toast]
    )

    // ─── Keyboard Navigation ──────────────────────────────────

    const handleKeyDown = useCallback(
        (e: React.KeyboardEvent, rowIndex: number, colKey: string) => {
            const colIndex = COLUMNS.findIndex((c) => c.key === colKey)
            const editableColumns = COLUMNS.filter(
                (c) => c.type === "text" || c.type === "number"
            )

            if (e.key === "Tab") {
                e.preventDefault()
                const currentEditableIndex = editableColumns.findIndex((c) => c.key === colKey)

                if (e.shiftKey) {
                    // Move backwards
                    if (currentEditableIndex > 0) {
                        const prevCol = editableColumns[currentEditableIndex - 1]
                        setActiveCell({ rowIndex, colKey: prevCol.key })
                        const ref = inputRefs.current.get(`${rowIndex}-${prevCol.key}`)
                        ref?.focus()
                    } else if (rowIndex > 0) {
                        const lastCol = editableColumns[editableColumns.length - 1]
                        setActiveCell({ rowIndex: rowIndex - 1, colKey: lastCol.key })
                        const ref = inputRefs.current.get(`${rowIndex - 1}-${lastCol.key}`)
                        ref?.focus()
                    }
                } else {
                    // Move forward
                    if (currentEditableIndex < editableColumns.length - 1) {
                        const nextCol = editableColumns[currentEditableIndex + 1]
                        setActiveCell({ rowIndex, colKey: nextCol.key })
                        const ref = inputRefs.current.get(`${rowIndex}-${nextCol.key}`)
                        ref?.focus()
                    } else if (rowIndex < rows.length - 1) {
                        const firstCol = editableColumns[0]
                        setActiveCell({ rowIndex: rowIndex + 1, colKey: firstCol.key })
                        const ref = inputRefs.current.get(`${rowIndex + 1}-${firstCol.key}`)
                        ref?.focus()
                    } else {
                        // Add a new row and move to it
                        addRow()
                        setTimeout(() => {
                            const firstCol = editableColumns[0]
                            setActiveCell({ rowIndex: rowIndex + 1, colKey: firstCol.key })
                            const ref = inputRefs.current.get(`${rowIndex + 1}-${firstCol.key}`)
                            ref?.focus()
                        }, 50)
                    }
                }
            } else if (e.key === "Enter") {
                e.preventDefault()
                if (rowIndex < rows.length - 1) {
                    setActiveCell({ rowIndex: rowIndex + 1, colKey: colKey })
                    const ref = inputRefs.current.get(`${rowIndex + 1}-${colKey}`)
                    ref?.focus()
                } else {
                    addRow()
                    setTimeout(() => {
                        setActiveCell({ rowIndex: rowIndex + 1, colKey: colKey })
                        const ref = inputRefs.current.get(`${rowIndex + 1}-${colKey}`)
                        ref?.focus()
                    }, 50)
                }
            } else if (e.key === "ArrowDown" && e.altKey) {
                e.preventDefault()
                if (rowIndex < rows.length - 1) {
                    setActiveCell({ rowIndex: rowIndex + 1, colKey })
                    const ref = inputRefs.current.get(`${rowIndex + 1}-${colKey}`)
                    ref?.focus()
                }
            } else if (e.key === "ArrowUp" && e.altKey) {
                e.preventDefault()
                if (rowIndex > 0) {
                    setActiveCell({ rowIndex: rowIndex - 1, colKey })
                    const ref = inputRefs.current.get(`${rowIndex - 1}-${colKey}`)
                    ref?.focus()
                }
            }
        },
        [rows.length, addRow]
    )

    // ─── Bulk Submit ──────────────────────────────────────────

    const handleBulkSubmit = async () => {
        const validRows = rows.filter((r) => !isRowEmpty(r))
        const invalidRows = validRows.filter((r) => !isRowValid(r))

        if (validRows.length === 0) {
            toast({
                title: "لا توجد بيانات",
                description: "الرجاء إدخال بيانات المنتجات أولاً",
                variant: "destructive",
            })
            return
        }

        if (invalidRows.length > 0) {
            toast({
                title: "بيانات غير مكتملة",
                description: `${invalidRows.length} منتج يحتاج اسم عربي (حرفين على الأقل)`,
                variant: "destructive",
            })
            return
        }

        if (duplicateCount > 0) {
            toast({
                title: "توجد منتجات مكررة",
                description: `${duplicateCount} منتج مكرر — قم بمراجعة الصفوف المميزة باللون البرتقالي وأزل التكرار قبل الإرسال`,
                variant: "destructive",
            })
            return
        }

        setIsSending(true)
        setSendProgress({ current: 0, total: validRows.length, success: 0, failed: 0 })
        setShowResultSummary(false)

        let successCount = 0
        let failedCount = 0

        for (let i = 0; i < rows.length; i++) {
            const row = rows[i]
            if (isRowEmpty(row)) continue

            // Mark as sending
            setRows((prev) => {
                const updated = [...prev]
                updated[i] = { ...updated[i], status: "sending" }
                return updated
            })

            try {
                const payload = {
                    name_ar: row.name_ar.trim(),
                    name_en: row.name_en.trim() || null,
                    category_id: row.category_id || null,
                    price: row.price ? Number(row.price) : null,
                    sale_price: row.sale_price ? Number(row.sale_price) : null,
                    currency: row.currency || "SAR",
                    sku: row.sku.trim() || null,
                    stock_quantity: row.stock_quantity ? Number(row.stock_quantity) : 0,
                    is_active: row.is_active,
                    is_featured: row.is_featured,
                    tags: [],
                    specifications: [],
                    images: [],
                    thumbnail_url: null,
                    video_url: null,
                    track_inventory: false,
                    low_stock_threshold: 5,
                }

                const response = await fetch("/api/manager/products", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify(payload),
                })

                const data = await response.json()

                if (!response.ok || !data.success) {
                    throw new Error(data.error || "فشل في إنشاء المنتج")
                }

                // Mark as success
                setRows((prev) => {
                    const updated = [...prev]
                    updated[i] = { ...updated[i], status: "success" }
                    return updated
                })
                successCount++
            } catch (error: unknown) {
                // Mark as error
                setRows((prev) => {
                    const updated = [...prev]
                    updated[i] = {
                        ...updated[i],
                        status: "error",
                        error: error instanceof Error ? error.message : "خطأ غير معروف",
                    }
                    return updated
                })
                failedCount++
            }

            setSendProgress({
                current: successCount + failedCount,
                total: validRows.length,
                success: successCount,
                failed: failedCount,
            })
        }

        setIsSending(false)
        setShowResultSummary(true)

        toast({
            title: "اكتمل الإرسال",
            description: `نجح: ${successCount} | فشل: ${failedCount}`,
            variant: failedCount > 0 ? "destructive" : "default",
        })
    }

    // ─── Computed Values ──────────────────────────────────────

    const filledRows = rows.filter((r) => !isRowEmpty(r))
    const validFilledRows = filledRows.filter(isRowValid)
    const successRows = rows.filter((r) => r.status === "success")
    const errorRows = rows.filter((r) => r.status === "error")
    const progressPercent =
        sendProgress.total > 0
            ? Math.round((sendProgress.current / sendProgress.total) * 100)
            : 0

    // ─── Open Dropdown State (for category/currency) ────────

    const [openDropdown, setOpenDropdown] = useState<string | null>(null)
    const [dropdownPos, setDropdownPos] = useState<{ top: number; left: number; width: number; openUp: boolean } | null>(null)

    const openDropdownAt = useCallback((cellKey: string, buttonEl: HTMLButtonElement) => {
        if (openDropdown === cellKey) {
            setOpenDropdown(null)
            setDropdownPos(null)
            return
        }
        const rect = buttonEl.getBoundingClientRect()
        const spaceBelow = window.innerHeight - rect.bottom
        const openUp = spaceBelow < 220 // dropdown max-height is ~200px + margin
        setDropdownPos({
            top: openUp ? rect.top : rect.bottom,
            left: rect.left,
            width: Math.max(rect.width, 200),
            openUp,
        })
        setOpenDropdown(cellKey)
    }, [openDropdown])

    const closeDropdown = useCallback(() => {
        setOpenDropdown(null)
        setDropdownPos(null)
    }, [])

    // ─── Render ───────────────────────────────────────────────

    return (
        <TooltipProvider>
            <div className="container mx-auto py-6 space-y-6 max-w-full" dir="rtl">
                {/* ── Header ────────────────────────────────── */}
                <div className="flex items-center justify-between flex-wrap gap-4">
                    <div className="flex items-center gap-3">
                        <div className="flex items-center justify-center h-12 w-12 rounded-xl bg-gradient-to-br from-emerald-500 to-teal-600 shadow-lg shadow-emerald-500/20">
                            <FileSpreadsheet className="h-6 w-6 text-white" />
                        </div>
                        <div>
                            <h1 className="text-2xl font-bold flex items-center gap-2">
                                إدخال منتجات جماعي
                            </h1>
                            <p className="text-muted-foreground text-sm">
                                أدخل المنتجات بسرعة عبر جدول شبيه بـ Excel أو الصق مباشرة من Excel
                            </p>
                        </div>
                    </div>

                    <div className="flex items-center gap-2">
                        <Badge variant="outline" className="text-sm px-3 py-1.5 gap-1.5">
                            <Package className="h-3.5 w-3.5" />
                            {filledRows.length} منتج
                        </Badge>
                        {filledRows.length > 0 && filledRows.length !== validFilledRows.length && (
                            <Badge variant="destructive" className="text-sm px-3 py-1.5 gap-1.5">
                                <AlertTriangle className="h-3.5 w-3.5" />
                                {filledRows.length - validFilledRows.length} غير مكتمل
                            </Badge>
                        )}
                        {duplicateCount > 0 && (
                            <Badge variant="destructive" className="bg-amber-500 hover:bg-amber-600 text-sm px-3 py-1.5 gap-1.5 text-white border-transparent">
                                <Copy className="h-3.5 w-3.5" />
                                {duplicateCount} مكرر
                            </Badge>
                        )}
                    </div>
                </div>

                {/* ── Toolbar ───────────────────────────────── */}
                <Card className="border-border/60">
                    <CardContent className="py-3 px-4">
                        <div className="flex items-center justify-between flex-wrap gap-3">
                            <div className="flex items-center gap-2">
                                <Tooltip>
                                    <TooltipTrigger asChild>
                                        <Button
                                            variant="outline"
                                            size="sm"
                                            onClick={addRow}
                                            disabled={isSending}
                                            className="gap-1.5"
                                        >
                                            <Plus className="h-4 w-4" />
                                            إضافة صف
                                        </Button>
                                    </TooltipTrigger>
                                    <TooltipContent>إضافة صف فارغ جديد</TooltipContent>
                                </Tooltip>

                                <Tooltip>
                                    <TooltipTrigger asChild>
                                        <Button
                                            variant="outline"
                                            size="sm"
                                            onClick={() => addMultipleRows(10)}
                                            disabled={isSending}
                                            className="gap-1.5"
                                        >
                                            <Plus className="h-4 w-4" />
                                            +10 صفوف
                                        </Button>
                                    </TooltipTrigger>
                                    <TooltipContent>إضافة 10 صفوف فارغة</TooltipContent>
                                </Tooltip>

                                <div className="h-5 w-px bg-border mx-1" />

                                <Tooltip>
                                    <TooltipTrigger asChild>
                                        <Button
                                            variant="outline"
                                            size="sm"
                                            onClick={() => setShowClearDialog(true)}
                                            disabled={isSending}
                                            className="gap-1.5 text-destructive hover:text-destructive"
                                        >
                                            <RotateCcw className="h-4 w-4" />
                                            مسح الكل
                                        </Button>
                                    </TooltipTrigger>
                                    <TooltipContent>حذف جميع البيانات والبدء من جديد</TooltipContent>
                                </Tooltip>
                            </div>

                            <div className="flex items-center gap-2">
                                <div className="flex items-center gap-1.5 text-xs text-muted-foreground bg-muted/50 rounded-lg px-3 py-1.5">
                                    <ClipboardPaste className="h-3.5 w-3.5" />
                                    <span>يمكنك اللصق من Excel مباشرة (Ctrl+V)</span>
                                </div>

                                <Button
                                    onClick={handleBulkSubmit}
                                    disabled={isSending || validFilledRows.length === 0}
                                    className="gap-1.5 bg-gradient-to-l from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 shadow-lg shadow-emerald-600/20"
                                >
                                    {isSending ? (
                                        <>
                                            <Loader2 className="h-4 w-4 animate-spin" />
                                            جاري الإرسال...
                                        </>
                                    ) : (
                                        <>
                                            <Send className="h-4 w-4" />
                                            إرسال {validFilledRows.length > 0 ? `(${validFilledRows.length})` : ""}
                                        </>
                                    )}
                                </Button>
                            </div>
                        </div>
                    </CardContent>
                </Card>

                {/* ── Progress Bar ──────────────────────────── */}
                {isSending && (
                    <Card className="border-emerald-200 dark:border-emerald-800 bg-emerald-50/50 dark:bg-emerald-950/20">
                        <CardContent className="py-4 px-4">
                            <div className="space-y-2">
                                <div className="flex items-center justify-between text-sm">
                                    <span className="font-medium">
                                        جاري إرسال المنتجات... ({sendProgress.current}/{sendProgress.total})
                                    </span>
                                    <span className="text-muted-foreground">{progressPercent}%</span>
                                </div>
                                <div className="h-2 bg-muted rounded-full overflow-hidden">
                                    <div
                                        className="h-full bg-gradient-to-l from-emerald-500 to-teal-500 rounded-full transition-all duration-300 ease-out"
                                        style={{ width: `${progressPercent}%` }}
                                    />
                                </div>
                                <div className="flex items-center gap-4 text-xs text-muted-foreground">
                                    <span className="flex items-center gap-1">
                                        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
                                        نجح: {sendProgress.success}
                                    </span>
                                    <span className="flex items-center gap-1">
                                        <XCircle className="h-3.5 w-3.5 text-destructive" />
                                        فشل: {sendProgress.failed}
                                    </span>
                                </div>
                            </div>
                        </CardContent>
                    </Card>
                )}

                {/* ── Result Summary ───────────────────────── */}
                {showResultSummary && !isSending && (
                    <Card
                        className={
                            errorRows.length > 0
                                ? "border-amber-200 dark:border-amber-800 bg-amber-50/50 dark:bg-amber-950/20"
                                : "border-emerald-200 dark:border-emerald-800 bg-emerald-50/50 dark:bg-emerald-950/20"
                        }
                    >
                        <CardContent className="py-4 px-4">
                            <div className="flex items-center justify-between">
                                <div className="flex items-center gap-4">
                                    {errorRows.length === 0 ? (
                                        <div className="flex items-center gap-2 text-emerald-600 dark:text-emerald-400">
                                            <CheckCircle2 className="h-5 w-5" />
                                            <span className="font-medium">
                                                تم إنشاء جميع المنتجات بنجاح ({successRows.length})
                                            </span>
                                        </div>
                                    ) : (
                                        <div className="flex items-center gap-4">
                                            <span className="flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400">
                                                <CheckCircle2 className="h-4 w-4" />
                                                نجح: {successRows.length}
                                            </span>
                                            <span className="flex items-center gap-1.5 text-destructive">
                                                <XCircle className="h-4 w-4" />
                                                فشل: {errorRows.length}
                                            </span>
                                        </div>
                                    )}
                                </div>
                                <Button
                                    variant="ghost"
                                    size="sm"
                                    onClick={() => setShowResultSummary(false)}
                                >
                                    <X className="h-4 w-4" />
                                </Button>
                            </div>
                        </CardContent>
                    </Card>
                )}

                {/* ── Spreadsheet Table ─────────────────────── */}
                <Card className="border-border/60 overflow-hidden">
                    <div
                        ref={tableRef}
                        className="overflow-x-auto"
                        onPaste={handlePaste}
                    >
                        <table className="w-full border-collapse" style={{ minWidth: "1200px" }}>
                            {/* Column Letters Row */}
                            <thead>
                                <tr className="bg-muted/30">
                                    <th className="w-10 border-b border-l border-border/60 bg-muted/50 px-1 py-1 text-center text-[10px] font-medium text-muted-foreground">
                                        #
                                    </th>
                                    <th className="w-10 border-b border-l border-border/60 bg-muted/50 px-1 py-1 text-center text-[10px] font-medium text-muted-foreground">
                                        
                                    </th>
                                    {COLUMNS.map((col) => (
                                        <th
                                            key={col.key}
                                            className={`border-b border-l border-border/60 bg-muted/50 px-2 py-1 text-center text-[10px] font-bold text-muted-foreground/60 ${col.width}`}
                                        >
                                            {col.letter}
                                        </th>
                                    ))}
                                </tr>

                                {/* Column Names Row */}
                                <tr className="bg-muted/80 dark:bg-muted/40">
                                    <th className="w-10 border-b border-l border-border/60 px-1 py-2 text-center text-xs font-medium text-muted-foreground sticky right-0 bg-muted/80 dark:bg-muted/40 z-10">
                                        
                                    </th>
                                    <th className="w-10 border-b border-l border-border/60 px-1 py-2 text-center text-xs font-medium text-muted-foreground">
                                        الحالة
                                    </th>
                                    {COLUMNS.map((col) => (
                                        <th
                                            key={col.key}
                                            className={`border-b border-l border-border/60 px-2 py-2 text-center text-xs font-semibold text-foreground ${col.width}`}
                                        >
                                            <span className="flex items-center justify-center gap-1">
                                                {col.label}
                                                {'required' in col && col.required && (
                                                    <span className="text-destructive">*</span>
                                                )}
                                            </span>
                                        </th>
                                    ))}
                                </tr>
                            </thead>

                            <tbody>
                                {rows.map((row, rowIndex) => {
                                    const dupInfo = duplicateMap.get(rowIndex)
                                    return (
                                    <tr
                                        key={row.id}
                                        className={`
                                            group transition-colors duration-100
                                            ${row.status === "success" ? "bg-emerald-50/50 dark:bg-emerald-950/10" : ""}
                                            ${row.status === "error" ? "bg-red-50/50 dark:bg-red-950/10" : ""}
                                            ${row.status === "sending" ? "bg-blue-50/50 dark:bg-blue-950/10" : ""}
                                            ${dupInfo ? "bg-amber-50/60 dark:bg-amber-950/15" : ""}
                                            ${row.status === "pending" && !dupInfo ? "hover:bg-muted/20" : ""}
                                        `}
                                    >
                                        {/* Row Number */}
                                        <td className="border-b border-l border-border/40 bg-muted/30 px-1 py-0 text-center text-xs font-medium text-muted-foreground select-none sticky right-0 z-10 w-10">
                                            <div className="flex items-center justify-center h-full">
                                                <span className="group-hover:hidden">{rowIndex + 1}</span>
                                                <button
                                                    className="hidden group-hover:flex items-center justify-center h-full w-full text-destructive/60 hover:text-destructive transition-colors"
                                                    onClick={() => removeRow(rowIndex)}
                                                    title="حذف الصف"
                                                    disabled={isSending}
                                                >
                                                    <Trash2 className="h-3.5 w-3.5" />
                                                </button>
                                            </div>
                                        </td>

                                        {/* Status Cell */}
                                        <td className="border-b border-l border-border/40 px-1 py-0 text-center w-10">
                                            {dupInfo && row.status === "pending" ? (
                                                <Tooltip>
                                                    <TooltipTrigger>
                                                        <Copy className="h-3.5 w-3.5 text-amber-500 mx-auto" />
                                                    </TooltipTrigger>
                                                    <TooltipContent side="left" className="max-w-[300px]">
                                                        {dupInfo.type === "existing"
                                                            ? `منتج مكرر — ${dupInfo.matchField === "sku" ? "رمز SKU" : "الاسم"} موجود مسبقاً في قاعدة البيانات`
                                                            : `منتج مكرر — ${dupInfo.matchField === "sku" ? "رمز SKU" : "الاسم"} مكرر في الجدول`
                                                        }
                                                    </TooltipContent>
                                                </Tooltip>
                                            ) : row.status === "sending" ? (
                                                <Loader2 className="h-3.5 w-3.5 animate-spin text-blue-500 mx-auto" />
                                            ) : null}
                                            {row.status === "success" && (
                                                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500 mx-auto" />
                                            )}
                                            {row.status === "error" && (
                                                <Tooltip>
                                                    <TooltipTrigger>
                                                        <XCircle className="h-3.5 w-3.5 text-destructive mx-auto" />
                                                    </TooltipTrigger>
                                                    <TooltipContent side="left" className="max-w-[300px]">
                                                        {row.error || "خطأ غير معروف"}
                                                    </TooltipContent>
                                                </Tooltip>
                                            )}
                                        </td>

                                        {/* Data Cells */}
                                        {COLUMNS.map((col) => {
                                            const cellKey = `${rowIndex}-${col.key}`
                                            const isActive =
                                                activeCell?.rowIndex === rowIndex &&
                                                activeCell?.colKey === col.key
                                            const isDisabled = isSending || row.status === "success"

                                            return (
                                                <td
                                                    key={col.key}
                                                    className={`
                                                        border-b border-l border-border/40 px-0 py-0 ${col.width}
                                                        ${isActive ? "ring-2 ring-inset ring-emerald-500/50 bg-emerald-50/20 dark:bg-emerald-950/10" : ""}
                                                    `}
                                                    onClick={() => {
                                                        if (!isDisabled) {
                                                            setActiveCell({ rowIndex, colKey: col.key })
                                                            const ref = inputRefs.current.get(cellKey)
                                                            ref?.focus()
                                                        }
                                                    }}
                                                >
                                                    {col.type === "text" || col.type === "number" ? (
                                                        <input
                                                            ref={(el) => {
                                                                if (el) inputRefs.current.set(cellKey, el)
                                                            }}
                                                            type={col.type === "number" ? "number" : "text"}
                                                            value={row[col.key as EditableField] as string}
                                                            onChange={(e) =>
                                                                updateRow(rowIndex, col.key, e.target.value)
                                                            }
                                                            onFocus={() =>
                                                                setActiveCell({ rowIndex, colKey: col.key })
                                                            }
                                                            onKeyDown={(e) =>
                                                                handleKeyDown(e, rowIndex, col.key)
                                                            }
                                                            disabled={isDisabled}
                                                            className={`
                                                                w-full h-9 px-2 bg-transparent border-0 outline-none text-sm
                                                                disabled:opacity-50 disabled:cursor-not-allowed
                                                                placeholder:text-muted-foreground/40
                                                                ${col.type === "number" ? "text-left font-mono" : "text-right"}
                                                                ${'required' in col && col.required && !row[col.key as EditableField] && row.status === "pending" ? "" : ""}
                                                            `}
                                                            placeholder={
                                                                'required' in col && col.required ? "مطلوب" : ""
                                                            }
                                                            step={col.type === "number" ? "0.01" : undefined}
                                                            min={col.type === "number" ? "0" : undefined}
                                                            dir={col.type === "number" || col.key === "sku" ? "ltr" : "rtl"}
                                                        />
                                                    ) : col.type === "boolean" ? (
                                                        <div className="flex items-center justify-center h-9">
                                                            <button
                                                                type="button"
                                                                onClick={() =>
                                                                    updateRow(
                                                                        rowIndex,
                                                                        col.key,
                                                                        !row[col.key as keyof ProductRow]
                                                                    )
                                                                }
                                                                disabled={isDisabled}
                                                                className={`
                                                                    h-5 w-5 rounded border-2 flex items-center justify-center transition-all duration-150
                                                                    ${
                                                                        row[col.key as keyof ProductRow]
                                                                            ? col.key === "is_featured"
                                                                                ? "bg-amber-500 border-amber-500 text-white"
                                                                                : "bg-emerald-500 border-emerald-500 text-white"
                                                                            : "border-border/80 hover:border-muted-foreground/50"
                                                                    }
                                                                    disabled:opacity-50 disabled:cursor-not-allowed
                                                                `}
                                                            >
                                                                {row[col.key as keyof ProductRow] && (
                                                                    <CheckCircle2 className="h-3 w-3" />
                                                                )}
                                                            </button>
                                                        </div>
                                                    ) : col.type === "select" ? (
                                                        <div className="relative">
                                                            <button
                                                                type="button"
                                                                disabled={isDisabled}
                                                                className="w-full h-9 px-2 text-right text-sm bg-transparent flex items-center justify-between gap-1 disabled:opacity-50 disabled:cursor-not-allowed hover:bg-muted/20 transition-colors"
                                                                onClick={(e) => {
                                                                    e.stopPropagation()
                                                                    openDropdownAt(cellKey, e.currentTarget)
                                                                }}
                                                            >
                                                                <span className="truncate text-right flex-1">
                                                                    {row.category_id
                                                                        ? categories.find(
                                                                              (c) => c.id === row.category_id
                                                                          )?.name_ar || "—"
                                                                        : <span className="text-muted-foreground/50">اختر</span>}
                                                                </span>
                                                                <ChevronDown className="h-3 w-3 text-muted-foreground shrink-0" />
                                                            </button>
                                                            {openDropdown === cellKey && dropdownPos && (
                                                                <>
                                                                    <div
                                                                        className="fixed inset-0 z-[9998]"
                                                                        onClick={closeDropdown}
                                                                    />
                                                                    <div
                                                                        className="fixed z-[9999] min-w-[200px] max-h-[200px] overflow-y-auto bg-popover border border-border rounded-lg shadow-xl py-1 animate-in fade-in-0 zoom-in-95"
                                                                        style={{
                                                                            left: `${dropdownPos.left}px`,
                                                                            width: `${dropdownPos.width}px`,
                                                                            ...(dropdownPos.openUp
                                                                                ? { bottom: `${window.innerHeight - dropdownPos.top + 4}px` }
                                                                                : { top: `${dropdownPos.top + 4}px` }),
                                                                        }}
                                                                    >
                                                                        <button
                                                                            className="w-full px-3 py-1.5 text-right text-sm hover:bg-muted transition-colors text-muted-foreground"
                                                                            onClick={() => {
                                                                                updateRow(rowIndex, "category_id", null)
                                                                                closeDropdown()
                                                                            }}
                                                                        >
                                                                            بدون فئة
                                                                        </button>
                                                                        {categories
                                                                            .filter((c) => c.is_active)
                                                                            .map((cat, catIdx) => (
                                                                                <button
                                                                                    key={cat.id}
                                                                                    className={`w-full px-3 py-1.5 text-right text-sm hover:bg-muted transition-colors ${
                                                                                        row.category_id === cat.id
                                                                                            ? "bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300 font-medium"
                                                                                            : ""
                                                                                    }`}
                                                                                    onClick={() => {
                                                                                        updateRow(
                                                                                            rowIndex,
                                                                                            "category_id",
                                                                                            cat.id
                                                                                        )
                                                                                        closeDropdown()
                                                                                    }}
                                                                                >
                                                                                    <span className="font-mono text-xs text-muted-foreground ml-2">{catIdx + 1}.</span>
                                                                                    {cat.name_ar}
                                                                                </button>
                                                                            ))}
                                                                    </div>
                                                                </>
                                                            )}
                                                        </div>
                                                    ) : col.type === "currency" ? (
                                                        <div className="relative">
                                                            <button
                                                                type="button"
                                                                disabled={isDisabled}
                                                                className="w-full h-9 px-2 text-center text-sm bg-transparent flex items-center justify-center gap-1 disabled:opacity-50 disabled:cursor-not-allowed hover:bg-muted/20 transition-colors"
                                                                onClick={(e) => {
                                                                    e.stopPropagation()
                                                                    openDropdownAt(cellKey, e.currentTarget)
                                                                }}
                                                            >
                                                                <span>
                                                                    {CURRENCIES.find(
                                                                        (c) => c.value === row.currency
                                                                    )?.label || "ر.س"}
                                                                </span>
                                                                <ChevronDown className="h-3 w-3 text-muted-foreground" />
                                                            </button>
                                                            {openDropdown === cellKey && dropdownPos && (
                                                                <>
                                                                    <div
                                                                        className="fixed inset-0 z-[9998]"
                                                                        onClick={closeDropdown}
                                                                    />
                                                                    <div
                                                                        className="fixed z-[9999] min-w-[180px] bg-popover border border-border rounded-lg shadow-xl py-1 animate-in fade-in-0 zoom-in-95"
                                                                        style={{
                                                                            left: `${dropdownPos.left}px`,
                                                                            width: `${Math.max(dropdownPos.width, 180)}px`,
                                                                            ...(dropdownPos.openUp
                                                                                ? { bottom: `${window.innerHeight - dropdownPos.top + 4}px` }
                                                                                : { top: `${dropdownPos.top + 4}px` }),
                                                                        }}
                                                                    >
                                                                        {CURRENCIES.map((cur) => (
                                                                            <button
                                                                                key={cur.value}
                                                                                className={`w-full px-3 py-1.5 text-right text-sm hover:bg-muted transition-colors ${
                                                                                    row.currency === cur.value
                                                                                        ? "bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300 font-medium"
                                                                                        : ""
                                                                                }`}
                                                                                onClick={() => {
                                                                                    updateRow(
                                                                                        rowIndex,
                                                                                        "currency",
                                                                                        cur.value
                                                                                    )
                                                                                    closeDropdown()
                                                                                }}
                                                                            >
                                                                                <span className="font-mono text-xs text-muted-foreground ml-2">{cur.index}.</span>
                                                                                {cur.nameAr} ({cur.label})
                                                                            </button>
                                                                        ))}
                                                                    </div>
                                                                </>
                                                            )}
                                                        </div>
                                                    ) : null}
                                                </td>
                                            )
                                        })}
                                    </tr>
                                    )
                                })}
                            </tbody>
                        </table>
                    </div>

                    {/* ── Add Row Footer ────────────────────── */}
                    <div className="border-t border-border/40 bg-muted/10 px-4 py-2 flex items-center justify-between">
                        <Button
                            variant="ghost"
                            size="sm"
                            onClick={addRow}
                            disabled={isSending}
                            className="gap-1.5 text-muted-foreground hover:text-foreground"
                        >
                            <Plus className="h-4 w-4" />
                            إضافة صف جديد
                        </Button>

                        <div className="text-xs text-muted-foreground">
                            {rows.length} صف • Tab للتنقل • Enter لصف جديد • Ctrl+V للصق من Excel
                        </div>
                    </div>
                </Card>

                {/* ── Instructions Card ─────────────────────── */}
                <Card className="border-border/40 bg-muted/5">
                    <CardHeader className="pb-3">
                        <CardTitle className="text-sm flex items-center gap-2">
                            <ClipboardPaste className="h-4 w-4 text-emerald-500" />
                            تعليمات اللصق من Excel
                        </CardTitle>
                    </CardHeader>
                    <CardContent className="pt-0">
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm text-muted-foreground">
                            <div className="space-y-2">
                                <p className="font-medium text-foreground">ترتيب الأعمدة في Excel:</p>
                                <ol className="list-decimal list-inside space-y-1 text-xs">
                                    {COLUMNS.map((col, i) => (
                                        <li key={col.key}>
                                            <span className="font-mono text-emerald-600 dark:text-emerald-400">
                                                {col.letter}
                                            </span>{" "}
                                            — {col.label}
                                        </li>
                                    ))}
                                </ol>
                            </div>
                            <div className="space-y-2">
                                <p className="font-medium text-foreground">ملاحظات:</p>
                                <ul className="list-disc list-inside space-y-1 text-xs">
                                    <li>الاسم العربي (عمود A) هو الحقل الوحيد المطلوب</li>
                                    <li>للفئة: استخدم رقم الفئة (1، 2، 3...) أو اسمها بالعربي أو الإنجليزي</li>
                                    <li>للعملة: استخدم الرقم (1=ريال يمني، 2=ريال سعودي، 3=دولار) أو الاسم أو الرمز (SAR, YER, USD)</li>
                                    <li>للحقول المنطقية (نشط/مميز): استخدم 1 أو true أو نعم</li>
                                    <li>يمكنك تحديد خلية ثم لصق البيانات بداية منها</li>
                                    <li>اضغط Tab للانتقال بين الخلايا و Enter للنزول لصف جديد</li>
                                </ul>
                            </div>
                        </div>
                    </CardContent>
                </Card>

                {/* ── Clear All Dialog ──────────────────────── */}
                <AlertDialog open={showClearDialog} onOpenChange={setShowClearDialog}>
                    <AlertDialogContent>
                        <AlertDialogHeader>
                            <AlertDialogTitle>مسح جميع البيانات</AlertDialogTitle>
                            <AlertDialogDescription>
                                هل أنت متأكد من حذف جميع البيانات في الجدول؟ لا يمكن التراجع عن هذا
                                الإجراء.
                            </AlertDialogDescription>
                        </AlertDialogHeader>
                        <AlertDialogFooter>
                            <AlertDialogCancel>إلغاء</AlertDialogCancel>
                            <AlertDialogAction
                                onClick={clearAll}
                                className="bg-destructive hover:bg-destructive/90"
                            >
                                مسح الكل
                            </AlertDialogAction>
                        </AlertDialogFooter>
                    </AlertDialogContent>
                </AlertDialog>
            </div>
        </TooltipProvider>
    )
}
