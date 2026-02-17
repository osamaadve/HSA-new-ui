"use client"

import { useState, useEffect, useCallback, useRef } from "react"
import { createSupabaseClient } from "@/lib/supabase"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Skeleton } from "@/components/ui/skeleton"
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select"
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from "@/components/ui/table-primitives"
import {
    Upload,
    ArrowRight,
    FileSpreadsheet,
    CheckCircle,
    AlertCircle,
    Loader2,
    Download,
} from "lucide-react"
import { useToast } from "@/components/ui/use-toast"
import { useRouter } from "next/navigation"

// =====================================================
// TYPES
// =====================================================

interface ContactList {
    id: string
    name: string
    contact_count: number
}

interface ParsedRow {
    [key: string]: string
}

interface ColumnMapping {
    [csvColumn: string]: "phone_number" | "email" | "display_name" | "skip"
}

// =====================================================
// MAIN COMPONENT
// =====================================================

export default function ImportContactsPage() {
    const [step, setStep] = useState<"upload" | "mapping" | "preview" | "result">("upload")
    const [contactLists, setContactLists] = useState<ContactList[]>([])
    const [selectedListId, setSelectedListId] = useState<string>("")
    const [loading, setLoading] = useState(true)
    const [tenantId, setTenantId] = useState<string | null>(null)

    // File parsing
    const [fileName, setFileName] = useState<string>("")
    const [csvColumns, setCsvColumns] = useState<string[]>([])
    const [parsedData, setParsedData] = useState<ParsedRow[]>([])
    const [columnMapping, setColumnMapping] = useState<ColumnMapping>({})

    // Import
    const [importing, setImporting] = useState(false)
    const [importResult, setImportResult] = useState<{
        total_rows: number
        valid_rows: number
        added_count: number
        skipped_count: number
        invalid_rows: { index: number; reason: string }[]
    } | null>(null)

    const fileInputRef = useRef<HTMLInputElement>(null)
    const { toast } = useToast()
    const router = useRouter()
    const supabase = createSupabaseClient()

    // =====================================================
    // FETCH DATA
    // =====================================================

    const fetchData = useCallback(async () => {
        try {
            const { data: { user } } = await supabase.auth.getUser()
            if (!user) return

            const { data: userData } = await supabase
                .from("users")
                .select("tenant_id")
                .eq("id", user.id)
                .single()

            if (!userData?.tenant_id) return
            setTenantId(userData.tenant_id)

            // Fetch contact lists
            const response = await fetch(`/api/contact-lists?tenantId=${userData.tenant_id}`)
            if (response.ok) {
                const data = await response.json()
                setContactLists(data.lists || [])
            }

        } catch (err) {
            console.error("Error fetching data:", err)
        } finally {
            setLoading(false)
        }
    }, [supabase])

    useEffect(() => {
        fetchData()
    }, [fetchData])

    // =====================================================
    // FILE PARSING
    // =====================================================

    const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0]
        if (!file) return

        setFileName(file.name)

        const reader = new FileReader()
        reader.onload = (event) => {
            const text = event.target?.result as string
            parseCSV(text)
        }
        reader.readAsText(file)
    }

    const parseCSV = (text: string) => {
        const lines = text.split("\n").filter(line => line.trim())
        if (lines.length < 2) {
            toast({
                variant: "destructive",
                title: "خطأ",
                description: "الملف فارغ أو لا يحتوي على بيانات",
            })
            return
        }

        // Parse header
        const header = parseCSVLine(lines[0])
        setCsvColumns(header)

        // Parse data rows
        const data: ParsedRow[] = []
        for (let i = 1; i < lines.length && i <= 1000; i++) {
            const values = parseCSVLine(lines[i])
            const row: ParsedRow = {}
            header.forEach((col, idx) => {
                row[col] = values[idx] || ""
            })
            data.push(row)
        }
        setParsedData(data)

        // Auto-detect column mapping
        const mapping: ColumnMapping = {}
        header.forEach(col => {
            const colLower = col.toLowerCase()
            if (colLower.includes("phone") || colLower.includes("هاتف") || colLower.includes("mobile") || colLower.includes("جوال")) {
                mapping[col] = "phone_number"
            } else if (colLower.includes("email") || colLower.includes("بريد") || colLower.includes("mail")) {
                mapping[col] = "email"
            } else if (colLower.includes("name") || colLower.includes("اسم")) {
                mapping[col] = "display_name"
            } else {
                mapping[col] = "skip"
            }
        })
        setColumnMapping(mapping)

        setStep("mapping")
    }

    const parseCSVLine = (line: string): string[] => {
        const result: string[] = []
        let current = ""
        let inQuotes = false

        for (let i = 0; i < line.length; i++) {
            const char = line[i]
            if (char === '"') {
                inQuotes = !inQuotes
            } else if ((char === "," || char === ";") && !inQuotes) {
                result.push(current.trim())
                current = ""
            } else {
                current += char
            }
        }
        result.push(current.trim())

        return result
    }

    // =====================================================
    // IMPORT
    // =====================================================

    const handleImport = async () => {
        if (!tenantId || !selectedListId) return
        setImporting(true)

        try {
            // Transform data based on mapping
            const members = parsedData.map(row => {
                const member: Record<string, string | undefined> = {}
                Object.entries(columnMapping).forEach(([csvCol, field]) => {
                    if (field !== "skip" && row[csvCol]) {
                        member[field] = row[csvCol]
                    }
                })
                return member
            })

            const response = await fetch("/api/contact-lists/import", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    tenant_id: tenantId,
                    list_id: selectedListId,
                    members,
                }),
            })

            const data = await response.json()

            if (!response.ok) throw new Error(data.error)

            setImportResult(data)
            setStep("result")

            toast({
                title: "تم الاستيراد",
                description: `تم استيراد ${data.added_count} جهة اتصال`,
            })

        } catch (err) {
            toast({
                variant: "destructive",
                title: "خطأ",
                description: err instanceof Error ? err.message : "فشل في الاستيراد",
            })
        } finally {
            setImporting(false)
        }
    }

    // =====================================================
    // RENDER
    // =====================================================

    if (loading) {
        return (
            <div className="container mx-auto py-6 space-y-6">
                <Skeleton className="h-10 w-64" />
                <Skeleton className="h-[500px] w-full" />
            </div>
        )
    }

    return (
        <div className="container mx-auto py-6 space-y-6 max-w-4xl">
            {/* Header */}
            <div className="flex items-center gap-4">
                <Button variant="ghost" size="icon" onClick={() => router.push("/manager-contact-lists")}>
                    <ArrowRight className="h-5 w-5" />
                </Button>
                <div>
                    <h1 className="text-2xl font-bold flex items-center gap-2">
                        <Upload className="h-6 w-6 text-primary" />
                        استيراد جهات اتصال
                    </h1>
                    <p className="text-muted-foreground">
                        استيراد جهات اتصال من ملف CSV
                    </p>
                </div>
            </div>

            {/* Step: Upload */}
            {step === "upload" && (
                <Card>
                    <CardHeader>
                        <CardTitle>رفع الملف</CardTitle>
                        <CardDescription>
                            اختر ملف CSV يحتوي على جهات الاتصال
                        </CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-6">
                        <div className="space-y-2">
                            <Label>القائمة المستهدفة *</Label>
                            <Select value={selectedListId} onValueChange={setSelectedListId}>
                                <SelectTrigger>
                                    <SelectValue placeholder="اختر قائمة..." />
                                </SelectTrigger>
                                <SelectContent>
                                    {contactLists.map((list) => (
                                        <SelectItem key={list.id} value={list.id}>
                                            {list.name} ({list.contact_count} جهة اتصال)
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>

                        <div
                            className="border-2 border-dashed rounded-lg p-12 text-center cursor-pointer hover:border-primary transition-colors"
                            onClick={() => fileInputRef.current?.click()}
                        >
                            <FileSpreadsheet className="h-12 w-12 mx-auto mb-4 text-muted-foreground" />
                            <p className="font-medium">اضغط لاختيار ملف CSV</p>
                            <p className="text-sm text-muted-foreground mt-1">
                                أو اسحب الملف وأفلته هنا
                            </p>
                            <input
                                ref={fileInputRef}
                                type="file"
                                accept=".csv,.txt"
                                onChange={handleFileSelect}
                                className="hidden"
                            />
                        </div>

                        <div className="p-4 bg-muted/50 rounded-lg">
                            <p className="font-medium mb-2">تنسيق الملف المطلوب:</p>
                            <ul className="text-sm text-muted-foreground space-y-1">
                                <li>• ملف CSV مع صف رأس يحتوي على أسماء الأعمدة</li>
                                <li>• يجب أن يحتوي على عمود لرقم الهاتف أو البريد الإلكتروني</li>
                                <li>• الحد الأقصى 1000 صف لكل عملية استيراد</li>
                            </ul>
                        </div>
                    </CardContent>
                </Card>
            )}

            {/* Step: Mapping */}
            {step === "mapping" && (
                <Card>
                    <CardHeader>
                        <CardTitle>ربط الأعمدة</CardTitle>
                        <CardDescription>
                            حدد ما يمثله كل عمود في الملف ({fileName})
                        </CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-6">
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead>عمود الملف</TableHead>
                                    <TableHead>مثال</TableHead>
                                    <TableHead>الحقل في النظام</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {csvColumns.map((col) => (
                                    <TableRow key={col}>
                                        <TableCell className="font-medium">{col}</TableCell>
                                        <TableCell className="text-muted-foreground" dir="ltr">
                                            {parsedData[0]?.[col] || "—"}
                                        </TableCell>
                                        <TableCell>
                                            <Select
                                                value={columnMapping[col] || "skip"}
                                                onValueChange={(value) =>
                                                    setColumnMapping({
                                                        ...columnMapping,
                                                        [col]: value as ColumnMapping[string],
                                                    })
                                                }
                                            >
                                                <SelectTrigger className="w-[180px]">
                                                    <SelectValue />
                                                </SelectTrigger>
                                                <SelectContent>
                                                    <SelectItem value="phone_number">رقم الهاتف</SelectItem>
                                                    <SelectItem value="email">البريد الإلكتروني</SelectItem>
                                                    <SelectItem value="display_name">الاسم</SelectItem>
                                                    <SelectItem value="skip">تجاهل</SelectItem>
                                                </SelectContent>
                                            </Select>
                                        </TableCell>
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>

                        <div className="flex justify-between">
                            <Button variant="outline" onClick={() => setStep("upload")}>
                                رجوع
                            </Button>
                            <Button onClick={() => setStep("preview")}>
                                معاينة
                            </Button>
                        </div>
                    </CardContent>
                </Card>
            )}

            {/* Step: Preview */}
            {step === "preview" && (
                <Card>
                    <CardHeader>
                        <CardTitle>معاينة البيانات</CardTitle>
                        <CardDescription>
                            تأكد من صحة البيانات قبل الاستيراد ({parsedData.length} صف)
                        </CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-6">
                        <div className="max-h-[400px] overflow-auto border rounded-lg">
                            <Table>
                                <TableHeader>
                                    <TableRow>
                                        <TableHead>#</TableHead>
                                        {Object.entries(columnMapping)
                                            .filter(([, field]) => field !== "skip")
                                            .map(([col, field]) => (
                                                <TableHead key={col}>
                                                    {field === "phone_number" ? "الهاتف" :
                                                     field === "email" ? "البريد" :
                                                     field === "display_name" ? "الاسم" : col}
                                                </TableHead>
                                            ))}
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {parsedData.slice(0, 10).map((row, idx) => (
                                        <TableRow key={idx}>
                                            <TableCell>{idx + 1}</TableCell>
                                            {Object.entries(columnMapping)
                                                .filter(([, field]) => field !== "skip")
                                                .map(([col]) => (
                                                    <TableCell key={col} dir="ltr">
                                                        {row[col] || "—"}
                                                    </TableCell>
                                                ))}
                                        </TableRow>
                                    ))}
                                </TableBody>
                            </Table>
                        </div>

                        {parsedData.length > 10 && (
                            <p className="text-sm text-muted-foreground text-center">
                                يتم عرض أول 10 صفوف من أصل {parsedData.length}
                            </p>
                        )}

                        <div className="flex justify-between">
                            <Button variant="outline" onClick={() => setStep("mapping")}>
                                رجوع
                            </Button>
                            <Button onClick={handleImport} disabled={importing}>
                                {importing && <Loader2 className="h-4 w-4 animate-spin ml-2" />}
                                استيراد {parsedData.length} جهة اتصال
                            </Button>
                        </div>
                    </CardContent>
                </Card>
            )}

            {/* Step: Result */}
            {step === "result" && importResult && (
                <Card>
                    <CardHeader>
                        <CardTitle className="flex items-center gap-2">
                            <CheckCircle className="h-6 w-6 text-green-500" />
                            تم الاستيراد بنجاح
                        </CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-6">
                        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                            <div className="p-4 bg-muted/50 rounded-lg text-center">
                                <p className="text-2xl font-bold">{importResult.total_rows}</p>
                                <p className="text-sm text-muted-foreground">إجمالي الصفوف</p>
                            </div>
                            <div className="p-4 bg-muted/50 rounded-lg text-center">
                                <p className="text-2xl font-bold">{importResult.valid_rows}</p>
                                <p className="text-sm text-muted-foreground">صفوف صالحة</p>
                            </div>
                            <div className="p-4 bg-green-500/10 rounded-lg text-center">
                                <p className="text-2xl font-bold text-green-600">{importResult.added_count}</p>
                                <p className="text-sm text-muted-foreground">تمت إضافتها</p>
                            </div>
                            <div className="p-4 bg-yellow-500/10 rounded-lg text-center">
                                <p className="text-2xl font-bold text-yellow-600">{importResult.skipped_count}</p>
                                <p className="text-sm text-muted-foreground">تم تخطيها (مكررة)</p>
                            </div>
                        </div>

                        {importResult.invalid_rows.length > 0 && (
                            <div className="p-4 border border-destructive/50 rounded-lg">
                                <p className="font-medium text-destructive mb-2 flex items-center gap-2">
                                    <AlertCircle className="h-4 w-4" />
                                    صفوف غير صالحة ({importResult.invalid_rows.length})
                                </p>
                                <ul className="text-sm space-y-1">
                                    {importResult.invalid_rows.slice(0, 5).map((row) => (
                                        <li key={row.index}>
                                            صف {row.index + 2}: {row.reason}
                                        </li>
                                    ))}
                                    {importResult.invalid_rows.length > 5 && (
                                        <li>... و {importResult.invalid_rows.length - 5} صفوف أخرى</li>
                                    )}
                                </ul>
                            </div>
                        )}

                        <div className="flex justify-center gap-4">
                            <Button variant="outline" onClick={() => router.push("/manager-contact-lists")}>
                                العودة للقوائم
                            </Button>
                            <Button onClick={() => router.push(`/manager-contact-lists/${selectedListId}`)}>
                                عرض القائمة
                            </Button>
                        </div>
                    </CardContent>
                </Card>
            )}
        </div>
    )
}
