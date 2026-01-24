# Phase 3: Frontend UI Components Implementation

> **Generated:** 2026-01-24  
> **Based on:** Civil_Services_Update_Specification.md  
> **Status:** Implementation Ready  
> **Prerequisites:** Phase 1 (Database) ✅, Phase 2 (API Routes) ✅

---

## Executive Summary

This document specifies all frontend UI component changes required for the Civil Services Integration. The implementation includes:

- **8 New Components** (2 tabs, 4 modals, 2 selectors)
- **12 Modified Components** (existing tabs, modals, views)
- **1 Page Update** (tenant detail page)

**Estimated Effort:** 3-4 days

---

## Part A: New Tab Components

### A.1 Districts Tab Component

**File:** `apps/admin/components/tenants/tabs/districts-tab.tsx`

**Features:**

- List all districts with DataTable
- Search by name (Arabic/English)
- Filter by active status
- Create/Edit/Delete actions
- Drag-to-reorder (optional)

```tsx
"use client";

import { useState, useEffect } from "react";
import { ColumnDef } from "@tanstack/react-table";
import { Plus, MoreHorizontal, MapPin, Pencil, Trash2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { DataTable } from "@/components/ui/data-table";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { useToast } from "@/components/ui/use-toast";
import { Tenant } from "@/lib/types/tenant";
import { CreateDistrictModal } from "../create-district-modal";
import { EditDistrictModal } from "../edit-district-modal";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

interface District {
  id: string;
  code: string;
  name_ar: string;
  name_en: string | null;
  display_order: number;
  is_active: boolean;
  created_at: string;
}

interface DistrictsTabProps {
  tenant: Tenant;
}

export function DistrictsTab({ tenant }: DistrictsTabProps) {
  const { toast } = useToast();
  const [districts, setDistricts] = useState<District[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [selectedDistrict, setSelectedDistrict] = useState<District | null>(
    null
  );

  const fetchDistricts = async () => {
    try {
      setLoading(true);
      const response = await fetch(`/api/admin/tenants/${tenant.id}/districts`);
      if (!response.ok) throw new Error("Failed to fetch districts");
      const data = await response.json();
      if (data.success) {
        setDistricts(data.data || []);
      }
    } catch (error) {
      console.error("Error fetching districts:", error);
      toast({
        title: "خطأ",
        description: "فشل في تحميل المديريات",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDistricts();
  }, [tenant.id]);

  const handleDelete = async () => {
    if (!selectedDistrict) return;
    try {
      const response = await fetch(
        `/api/admin/tenants/${tenant.id}/districts/${selectedDistrict.id}`,
        { method: "DELETE" }
      );
      if (!response.ok) throw new Error("Failed to delete district");
      const data = await response.json();
      if (data.success) {
        toast({ title: "تم الحذف", description: "تم حذف المديرية بنجاح" });
        fetchDistricts();
      } else {
        throw new Error(data.error);
      }
    } catch (error: any) {
      toast({
        title: "خطأ",
        description: error.message || "فشل في حذف المديرية",
        variant: "destructive",
      });
    } finally {
      setDeleteDialogOpen(false);
      setSelectedDistrict(null);
    }
  };

  const columns: ColumnDef<District>[] = [
    {
      accessorKey: "code",
      header: "الرمز",
      cell: ({ row }) => (
        <code className="text-xs bg-muted px-2 py-1 rounded">
          {row.original.code}
        </code>
      ),
    },
    {
      accessorKey: "name_ar",
      header: "الاسم بالعربي",
      cell: ({ row }) => (
        <div className="flex items-center gap-2">
          <MapPin className="h-4 w-4 text-muted-foreground" />
          <span className="font-medium">{row.original.name_ar}</span>
        </div>
      ),
    },
    {
      accessorKey: "name_en",
      header: "الاسم بالإنجليزي",
      cell: ({ row }) => row.original.name_en || "-",
    },
    {
      accessorKey: "display_order",
      header: "الترتيب",
    },
    {
      accessorKey: "is_active",
      header: "الحالة",
      cell: ({ row }) => (
        <Badge variant={row.original.is_active ? "default" : "secondary"}>
          {row.original.is_active ? "نشط" : "غير نشط"}
        </Badge>
      ),
    },
    {
      id: "actions",
      cell: ({ row }) => (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" className="h-8 w-8 p-0">
              <MoreHorizontal className="h-4 w-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem
              onClick={() => {
                setSelectedDistrict(row.original);
                setEditModalOpen(true);
              }}
            >
              <Pencil className="ml-2 h-4 w-4" />
              تعديل
            </DropdownMenuItem>
            <DropdownMenuItem
              className="text-destructive"
              onClick={() => {
                setSelectedDistrict(row.original);
                setDeleteDialogOpen(true);
              }}
            >
              <Trash2 className="ml-2 h-4 w-4" />
              حذف
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      ),
    },
  ];

  const filteredDistricts = districts.filter(
    (d) =>
      d.name_ar.includes(search) ||
      d.name_en?.toLowerCase().includes(search.toLowerCase()) ||
      d.code.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <Input
          placeholder="بحث في المديريات..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="max-w-sm"
        />
        <Button onClick={() => setCreateModalOpen(true)}>
          <Plus className="ml-2 h-4 w-4" />
          إضافة مديرية
        </Button>
      </div>

      <DataTable columns={columns} data={filteredDistricts} loading={loading} />

      <CreateDistrictModal
        tenantId={tenant.id}
        open={createModalOpen}
        onOpenChange={setCreateModalOpen}
        onSuccess={fetchDistricts}
      />

      {selectedDistrict && (
        <EditDistrictModal
          tenantId={tenant.id}
          district={selectedDistrict}
          open={editModalOpen}
          onOpenChange={setEditModalOpen}
          onSuccess={fetchDistricts}
        />
      )}

      <AlertDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>حذف المديرية</AlertDialogTitle>
            <AlertDialogDescription>
              هل أنت متأكد من حذف "{selectedDistrict?.name_ar}"؟ لا يمكن التراجع
              عن هذا الإجراء.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>إلغاء</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDelete}
              className="bg-destructive"
            >
              حذف
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
```

---

### A.2 Service Catalog Tab Component

**File:** `apps/admin/components/tenants/tabs/service-catalog-tab.tsx`

**Features:**

- List all services with DataTable
- Filter by section_code (dropdown)
- Search by service name
- Create/Edit/Delete actions
- Generate KB Article action
- Show linked category

```tsx
"use client";

import { useState, useEffect } from "react";
import { ColumnDef } from "@tanstack/react-table";
import {
  Plus,
  MoreHorizontal,
  FileText,
  Pencil,
  Trash2,
  BookOpen,
  Filter,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { DataTable } from "@/components/ui/data-table";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { useToast } from "@/components/ui/use-toast";
import { Tenant } from "@/lib/types/tenant";
import { CreateServiceModal } from "../create-service-modal";
import { EditServiceModal } from "../edit-service-modal";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

// Section codes for civil services
const SECTION_CODES = [
  { value: "all", label: "جميع الأقسام" },
  { value: "traffic", label: "المرور والنقل" },
  { value: "civil_id", label: "الأحوال المدنية" },
  { value: "real_estate", label: "العقارات والمساحة" },
  { value: "labor", label: "العمل والشؤون الاجتماعية" },
  { value: "health", label: "الصحة" },
  { value: "education", label: "التعليم" },
  { value: "commerce", label: "التجارة والصناعة" },
  { value: "general", label: "خدمات عامة" },
];

interface ServiceCatalogEntry {
  id: string;
  section_code: string;
  section_name_ar: string;
  service_name_ar: string;
  description_ar: string | null;
  fees_text: string | null;
  duration_text: string | null;
  category_id: string | null;
  category_name: string | null;
  is_active: boolean;
  created_at: string;
}

interface ServiceCatalogTabProps {
  tenant: Tenant;
}

export function ServiceCatalogTab({ tenant }: ServiceCatalogTabProps) {
  const { toast } = useToast();
  const [services, setServices] = useState<ServiceCatalogEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [sectionFilter, setSectionFilter] = useState("all");
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [selectedService, setSelectedService] =
    useState<ServiceCatalogEntry | null>(null);
  const [generatingArticle, setGeneratingArticle] = useState<string | null>(
    null
  );

  const fetchServices = async () => {
    try {
      setLoading(true);
      const params = new URLSearchParams();
      if (search) params.set("search", search);
      if (sectionFilter && sectionFilter !== "all")
        params.set("section_code", sectionFilter);

      const response = await fetch(
        `/api/admin/tenants/${tenant.id}/services?${params}`
      );
      if (!response.ok) throw new Error("Failed to fetch services");
      const data = await response.json();
      if (data.success) {
        setServices(data.data || []);
      }
    } catch (error) {
      console.error("Error fetching services:", error);
      toast({
        title: "خطأ",
        description: "فشل في تحميل كتالوج الخدمات",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchServices();
  }, [tenant.id, sectionFilter]);

  // Debounced search
  useEffect(() => {
    const timer = setTimeout(() => {
      fetchServices();
    }, 300);
    return () => clearTimeout(timer);
  }, [search]);

  const handleDelete = async () => {
    if (!selectedService) return;
    try {
      const response = await fetch(
        `/api/admin/tenants/${tenant.id}/services/${selectedService.id}`,
        { method: "DELETE" }
      );
      if (!response.ok) throw new Error("Failed to delete service");
      const data = await response.json();
      if (data.success) {
        toast({ title: "تم الحذف", description: "تم حذف الخدمة بنجاح" });
        fetchServices();
      } else {
        throw new Error(data.error);
      }
    } catch (error: any) {
      toast({
        title: "خطأ",
        description: error.message || "فشل في حذف الخدمة",
        variant: "destructive",
      });
    } finally {
      setDeleteDialogOpen(false);
      setSelectedService(null);
    }
  };

  const handleGenerateArticle = async (service: ServiceCatalogEntry) => {
    try {
      setGeneratingArticle(service.id);
      const response = await fetch(
        `/api/admin/tenants/${tenant.id}/services/${service.id}/generate-article`,
        { method: "POST" }
      );
      if (!response.ok) throw new Error("Failed to generate article");
      const data = await response.json();
      if (data.success) {
        toast({
          title: "تم إنشاء المقالة",
          description: "تم إنشاء مقالة قاعدة المعرفة بنجاح",
        });
      } else {
        throw new Error(data.error);
      }
    } catch (error: any) {
      toast({
        title: "خطأ",
        description: error.message || "فشل في إنشاء المقالة",
        variant: "destructive",
      });
    } finally {
      setGeneratingArticle(null);
    }
  };

  const columns: ColumnDef<ServiceCatalogEntry>[] = [
    {
      accessorKey: "section_name_ar",
      header: "القسم",
      cell: ({ row }) => (
        <Badge variant="outline">{row.original.section_name_ar}</Badge>
      ),
    },
    {
      accessorKey: "service_name_ar",
      header: "اسم الخدمة",
      cell: ({ row }) => (
        <div className="flex items-center gap-2">
          <FileText className="h-4 w-4 text-muted-foreground" />
          <span className="font-medium">{row.original.service_name_ar}</span>
        </div>
      ),
    },
    {
      accessorKey: "fees_text",
      header: "الرسوم",
      cell: ({ row }) => row.original.fees_text || "-",
    },
    {
      accessorKey: "duration_text",
      header: "المدة",
      cell: ({ row }) => row.original.duration_text || "-",
    },
    {
      accessorKey: "category_name",
      header: "الفئة المرتبطة",
      cell: ({ row }) =>
        row.original.category_name || (
          <span className="text-muted-foreground">غير مرتبط</span>
        ),
    },
    {
      accessorKey: "is_active",
      header: "الحالة",
      cell: ({ row }) => (
        <Badge variant={row.original.is_active ? "default" : "secondary"}>
          {row.original.is_active ? "نشط" : "غير نشط"}
        </Badge>
      ),
    },
    {
      id: "actions",
      cell: ({ row }) => (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" className="h-8 w-8 p-0">
              <MoreHorizontal className="h-4 w-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem
              onClick={() => {
                setSelectedService(row.original);
                setEditModalOpen(true);
              }}
            >
              <Pencil className="ml-2 h-4 w-4" />
              تعديل
            </DropdownMenuItem>
            <DropdownMenuItem
              onClick={() => handleGenerateArticle(row.original)}
              disabled={generatingArticle === row.original.id}
            >
              <BookOpen className="ml-2 h-4 w-4" />
              {generatingArticle === row.original.id
                ? "جاري الإنشاء..."
                : "إنشاء مقالة KB"}
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              className="text-destructive"
              onClick={() => {
                setSelectedService(row.original);
                setDeleteDialogOpen(true);
              }}
            >
              <Trash2 className="ml-2 h-4 w-4" />
              حذف
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-4">
        <Input
          placeholder="بحث في الخدمات..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="max-w-sm"
        />
        <Select value={sectionFilter} onValueChange={setSectionFilter}>
          <SelectTrigger className="w-[200px]">
            <Filter className="h-4 w-4 ml-2" />
            <SelectValue placeholder="القسم" />
          </SelectTrigger>
          <SelectContent>
            {SECTION_CODES.map((section) => (
              <SelectItem key={section.value} value={section.value}>
                {section.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <div className="flex-1" />
        <Button onClick={() => setCreateModalOpen(true)}>
          <Plus className="ml-2 h-4 w-4" />
          إضافة خدمة
        </Button>
      </div>

      <DataTable columns={columns} data={services} loading={loading} />

      <CreateServiceModal
        tenantId={tenant.id}
        open={createModalOpen}
        onOpenChange={setCreateModalOpen}
        onSuccess={fetchServices}
      />

      {selectedService && (
        <EditServiceModal
          tenantId={tenant.id}
          service={selectedService}
          open={editModalOpen}
          onOpenChange={setEditModalOpen}
          onSuccess={fetchServices}
        />
      )}

      <AlertDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>حذف الخدمة</AlertDialogTitle>
            <AlertDialogDescription>
              هل أنت متأكد من حذف "{selectedService?.service_name_ar}"؟ لا يمكن
              التراجع عن هذا الإجراء.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>إلغاء</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDelete}
              className="bg-destructive"
            >
              حذف
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
```

---

## Part B: New Modal Components

### B.1 Create District Modal

**File:** `apps/admin/components/tenants/create-district-modal.tsx`

```tsx
"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { useToast } from "@/components/ui/use-toast";
import { Loader2 } from "lucide-react";

const formSchema = z.object({
  code: z.string().min(2, "الرمز مطلوب (حرفين على الأقل)").max(50),
  name_ar: z.string().min(2, "الاسم بالعربي مطلوب").max(100),
  name_en: z.string().max(100).optional().nullable(),
  display_order: z.coerce.number().int().min(0).default(0),
  is_active: z.boolean().default(true),
});

type FormValues = z.infer<typeof formSchema>;

interface CreateDistrictModalProps {
  tenantId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess: () => void;
}

export function CreateDistrictModal({
  tenantId,
  open,
  onOpenChange,
  onSuccess,
}: CreateDistrictModalProps) {
  const { toast } = useToast();
  const [loading, setLoading] = useState(false);

  const form = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      code: "",
      name_ar: "",
      name_en: "",
      display_order: 0,
      is_active: true,
    },
  });

  const onSubmit = async (values: FormValues) => {
    try {
      setLoading(true);
      const response = await fetch(`/api/admin/tenants/${tenantId}/districts`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(values),
      });

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.error || "فشل في إنشاء المديرية");
      }

      toast({
        title: "تم الإنشاء",
        description: "تم إنشاء المديرية بنجاح",
      });

      form.reset();
      onOpenChange(false);
      onSuccess();
    } catch (error: any) {
      toast({
        title: "خطأ",
        description: error.message,
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[425px]">
        <DialogHeader>
          <DialogTitle>إضافة مديرية جديدة</DialogTitle>
          <DialogDescription>
            أضف مديرية جديدة لتصنيف المستخدمين والتذاكر حسب المنطقة الجغرافية.
          </DialogDescription>
        </DialogHeader>

        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <FormField
              control={form.control}
              name="code"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>الرمز</FormLabel>
                  <FormControl>
                    <Input placeholder="MUZ" {...field} />
                  </FormControl>
                  <FormDescription>
                    رمز فريد للمديرية (بالإنجليزية)
                  </FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="name_ar"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>الاسم بالعربي</FormLabel>
                  <FormControl>
                    <Input placeholder="المظفر" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="name_en"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>الاسم بالإنجليزي (اختياري)</FormLabel>
                  <FormControl>
                    <Input
                      placeholder="Al-Mudhaffar"
                      {...field}
                      value={field.value || ""}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="display_order"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>ترتيب العرض</FormLabel>
                  <FormControl>
                    <Input type="number" min={0} {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="is_active"
              render={({ field }) => (
                <FormItem className="flex items-center justify-between rounded-lg border p-3">
                  <div className="space-y-0.5">
                    <FormLabel>نشط</FormLabel>
                    <FormDescription>
                      هل هذه المديرية نشطة ومتاحة للاختيار؟
                    </FormDescription>
                  </div>
                  <FormControl>
                    <Switch
                      checked={field.value}
                      onCheckedChange={field.onChange}
                    />
                  </FormControl>
                </FormItem>
              )}
            />

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => onOpenChange(false)}
              >
                إلغاء
              </Button>
              <Button type="submit" disabled={loading}>
                {loading && <Loader2 className="ml-2 h-4 w-4 animate-spin" />}
                إنشاء
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
```

---

### B.2 Edit District Modal

**File:** `apps/admin/components/tenants/edit-district-modal.tsx`

```tsx
"use client";

import { useState, useEffect } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { useToast } from "@/components/ui/use-toast";
import { Loader2 } from "lucide-react";

const formSchema = z.object({
  code: z.string().min(2).max(50).optional(),
  name_ar: z.string().min(2).max(100).optional(),
  name_en: z.string().max(100).optional().nullable(),
  display_order: z.coerce.number().int().min(0).optional(),
  is_active: z.boolean().optional(),
});

type FormValues = z.infer<typeof formSchema>;

interface District {
  id: string;
  code: string;
  name_ar: string;
  name_en: string | null;
  display_order: number;
  is_active: boolean;
}

interface EditDistrictModalProps {
  tenantId: string;
  district: District;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess: () => void;
}

export function EditDistrictModal({
  tenantId,
  district,
  open,
  onOpenChange,
  onSuccess,
}: EditDistrictModalProps) {
  const { toast } = useToast();
  const [loading, setLoading] = useState(false);

  const form = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      code: district.code,
      name_ar: district.name_ar,
      name_en: district.name_en || "",
      display_order: district.display_order,
      is_active: district.is_active,
    },
  });

  useEffect(() => {
    form.reset({
      code: district.code,
      name_ar: district.name_ar,
      name_en: district.name_en || "",
      display_order: district.display_order,
      is_active: district.is_active,
    });
  }, [district, form]);

  const onSubmit = async (values: FormValues) => {
    try {
      setLoading(true);
      const response = await fetch(
        `/api/admin/tenants/${tenantId}/districts/${district.id}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(values),
        }
      );

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.error || "فشل في تحديث المديرية");
      }

      toast({
        title: "تم التحديث",
        description: "تم تحديث المديرية بنجاح",
      });

      onOpenChange(false);
      onSuccess();
    } catch (error: any) {
      toast({
        title: "خطأ",
        description: error.message,
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[425px]">
        <DialogHeader>
          <DialogTitle>تعديل المديرية</DialogTitle>
          <DialogDescription>
            تعديل بيانات المديرية "{district.name_ar}"
          </DialogDescription>
        </DialogHeader>

        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <FormField
              control={form.control}
              name="code"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>الرمز</FormLabel>
                  <FormControl>
                    <Input {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="name_ar"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>الاسم بالعربي</FormLabel>
                  <FormControl>
                    <Input {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="name_en"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>الاسم بالإنجليزي</FormLabel>
                  <FormControl>
                    <Input {...field} value={field.value || ""} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="display_order"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>ترتيب العرض</FormLabel>
                  <FormControl>
                    <Input type="number" min={0} {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="is_active"
              render={({ field }) => (
                <FormItem className="flex items-center justify-between rounded-lg border p-3">
                  <div className="space-y-0.5">
                    <FormLabel>نشط</FormLabel>
                    <FormDescription>هل هذه المديرية نشطة؟</FormDescription>
                  </div>
                  <FormControl>
                    <Switch
                      checked={field.value}
                      onCheckedChange={field.onChange}
                    />
                  </FormControl>
                </FormItem>
              )}
            />

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => onOpenChange(false)}
              >
                إلغاء
              </Button>
              <Button type="submit" disabled={loading}>
                {loading && <Loader2 className="ml-2 h-4 w-4 animate-spin" />}
                حفظ التغييرات
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
```

---

### B.3 Create Service Modal

**File:** `apps/admin/components/tenants/create-service-modal.tsx`

> **Note:** This is a larger modal with more fields. Structure similar to create-district-modal but with:
>
> - section_code (select)
> - section_name_ar
> - service_name_ar
> - description_ar (textarea)
> - conditions (array input)
> - required_documents (array input)
> - fees_text, fees_amount
> - duration_text, duration_hours
> - workflow (step editor)
> - category_id (category selector)
> - is_active

**Key Schema:**

```tsx
const formSchema = z.object({
  section_code: z.string().min(2).max(20),
  section_name_ar: z.string().min(2).max(100),
  service_name_ar: z.string().min(2).max(200),
  description_ar: z.string().optional().nullable(),
  agency_name_ar: z.string().max(200).optional().nullable(),
  conditions: z.array(z.string()).default([]),
  required_documents: z.array(z.string()).default([]),
  fees_text: z.string().max(100).optional().nullable(),
  fees_amount: z.coerce.number().int().optional().nullable(),
  duration_text: z.string().max(100).optional().nullable(),
  duration_hours: z.coerce.number().int().optional().nullable(),
  workflow: z
    .array(
      z.object({
        step: z.number(),
        text: z.string(),
      })
    )
    .default([]),
  legal_reference: z.string().optional().nullable(),
  category_id: z.string().uuid().optional().nullable(),
  is_active: z.boolean().default(true),
});
```

---

### B.4 Edit Service Modal

**File:** `apps/admin/components/tenants/edit-service-modal.tsx`

> Similar structure to create-service-modal but pre-populated with existing data.

---

## Part C: Shared Selector Components

### C.1 District Select Component

**File:** `apps/admin/components/tenants/district-select.tsx`

```tsx
"use client";

import { useState, useEffect } from "react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { MapPin } from "lucide-react";

interface District {
  id: string;
  code: string;
  name_ar: string;
  name_en: string | null;
}

interface DistrictSelectProps {
  tenantId: string;
  value?: string | null;
  onValueChange: (value: string | null) => void;
  placeholder?: string;
  disabled?: boolean;
  className?: string;
}

export function DistrictSelect({
  tenantId,
  value,
  onValueChange,
  placeholder = "اختر المديرية",
  disabled = false,
  className,
}: DistrictSelectProps) {
  const [districts, setDistricts] = useState<District[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchDistricts = async () => {
      try {
        const response = await fetch(
          `/api/admin/tenants/${tenantId}/districts?active_only=true`
        );
        if (response.ok) {
          const data = await response.json();
          if (data.success) {
            setDistricts(data.data || []);
          }
        }
      } catch (error) {
        console.error("Failed to fetch districts:", error);
      } finally {
        setLoading(false);
      }
    };

    if (tenantId) {
      fetchDistricts();
    }
  }, [tenantId]);

  return (
    <Select
      value={value || "none"}
      onValueChange={(v) => onValueChange(v === "none" ? null : v)}
      disabled={disabled || loading}
    >
      <SelectTrigger className={className}>
        <div className="flex items-center gap-2">
          <MapPin className="h-4 w-4 text-muted-foreground" />
          <SelectValue
            placeholder={loading ? "جاري التحميل..." : placeholder}
          />
        </div>
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="none">
          <span className="text-muted-foreground">-- بدون مديرية --</span>
        </SelectItem>
        {districts.map((district) => (
          <SelectItem key={district.id} value={district.id}>
            {district.name_ar}
            {district.name_en && (
              <span className="text-muted-foreground mr-2">
                ({district.name_en})
              </span>
            )}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
```

---

### C.2 Service Select Component

**File:** `apps/admin/components/tenants/service-select.tsx`

```tsx
"use client";

import { useState, useEffect } from "react";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { FileText } from "lucide-react";

interface ServiceCatalogEntry {
  id: string;
  section_code: string;
  section_name_ar: string;
  service_name_ar: string;
}

interface ServiceSelectProps {
  tenantId: string;
  value?: string | null;
  onValueChange: (value: string | null) => void;
  placeholder?: string;
  disabled?: boolean;
  className?: string;
}

export function ServiceSelect({
  tenantId,
  value,
  onValueChange,
  placeholder = "اختر الخدمة",
  disabled = false,
  className,
}: ServiceSelectProps) {
  const [services, setServices] = useState<ServiceCatalogEntry[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchServices = async () => {
      try {
        const response = await fetch(
          `/api/admin/tenants/${tenantId}/services?active_only=true`
        );
        if (response.ok) {
          const data = await response.json();
          if (data.success) {
            setServices(data.data || []);
          }
        }
      } catch (error) {
        console.error("Failed to fetch services:", error);
      } finally {
        setLoading(false);
      }
    };

    if (tenantId) {
      fetchServices();
    }
  }, [tenantId]);

  // Group services by section
  const groupedServices = services.reduce((acc, service) => {
    if (!acc[service.section_code]) {
      acc[service.section_code] = {
        name: service.section_name_ar,
        services: [],
      };
    }
    acc[service.section_code].services.push(service);
    return acc;
  }, {} as Record<string, { name: string; services: ServiceCatalogEntry[] }>);

  return (
    <Select
      value={value || "none"}
      onValueChange={(v) => onValueChange(v === "none" ? null : v)}
      disabled={disabled || loading}
    >
      <SelectTrigger className={className}>
        <div className="flex items-center gap-2">
          <FileText className="h-4 w-4 text-muted-foreground" />
          <SelectValue
            placeholder={loading ? "جاري التحميل..." : placeholder}
          />
        </div>
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="none">
          <span className="text-muted-foreground">-- بدون خدمة --</span>
        </SelectItem>
        {Object.entries(groupedServices).map(([code, group]) => (
          <SelectGroup key={code}>
            <SelectLabel>{group.name}</SelectLabel>
            {group.services.map((service) => (
              <SelectItem key={service.id} value={service.id}>
                {service.service_name_ar}
              </SelectItem>
            ))}
          </SelectGroup>
        ))}
      </SelectContent>
    </Select>
  );
}
```

---

## Part D: Existing Component Modifications

### D.1 Tenant Page - Add New Tabs

**File:** `apps/admin/app/tenants/[id]/page.tsx`

**Changes:**

1. Add imports for new tabs
2. Add TabsTrigger entries
3. Add TabsContent sections

```tsx
// ADD to imports
import { DistrictsTab } from "@/components/tenants/tabs/districts-tab"
import { ServiceCatalogTab } from "@/components/tenants/tabs/service-catalog-tab"

// ADD to TabsList (after "landing-page" trigger)
<TabsTrigger value="districts">المديريات</TabsTrigger>
<TabsTrigger value="services">كتالوج الخدمات</TabsTrigger>

// ADD TabsContent sections (after landing-page content)
<TabsContent value="districts">
    <Card>
        <CardHeader>
            <CardTitle>المديريات</CardTitle>
            <CardDescription>
                إدارة المديريات والمناطق الجغرافية
            </CardDescription>
        </CardHeader>
        <CardContent>
            <DistrictsTab tenant={tenant} />
        </CardContent>
    </Card>
</TabsContent>

<TabsContent value="services">
    <Card>
        <CardHeader>
            <CardTitle>كتالوج الخدمات</CardTitle>
            <CardDescription>
                إدارة كتالوج الخدمات الحكومية والمدنية
            </CardDescription>
        </CardHeader>
        <CardContent>
            <ServiceCatalogTab tenant={tenant} />
        </CardContent>
    </Card>
</TabsContent>
```

---

### D.2 Category Modals - Add SLA Fields

**Files:**

- `apps/admin/components/tenants/create-category-modal.tsx`
- `apps/admin/components/tenants/edit-category-modal.tsx`

**Add to Zod Schema:**

```tsx
const formSchema = z.object({
  // ...existing fields...
  // ADD these fields:
  sla_response_hours: z.coerce.number().int().positive().optional().nullable(),
  sla_resolution_hours: z.coerce
    .number()
    .int()
    .positive()
    .optional()
    .nullable(),
  icon: z.string().max(50).optional().nullable(),
  section_code: z.string().max(20).optional().nullable(),
});
```

**Add Form Fields:**

```tsx
{
  /* SLA Response Hours */
}
<FormField
  control={form.control}
  name="sla_response_hours"
  render={({ field }) => (
    <FormItem>
      <FormLabel>SLA الاستجابة (ساعات)</FormLabel>
      <FormControl>
        <Input
          type="number"
          min={1}
          placeholder="24"
          {...field}
          value={field.value || ""}
          onChange={(e) =>
            field.onChange(e.target.value ? Number(e.target.value) : null)
          }
        />
      </FormControl>
      <FormDescription>
        الوقت المطلوب للرد على التذكرة (يتجاوز SLA الأولوية)
      </FormDescription>
      <FormMessage />
    </FormItem>
  )}
/>;

{
  /* SLA Resolution Hours */
}
<FormField
  control={form.control}
  name="sla_resolution_hours"
  render={({ field }) => (
    <FormItem>
      <FormLabel>SLA الحل (ساعات)</FormLabel>
      <FormControl>
        <Input
          type="number"
          min={1}
          placeholder="72"
          {...field}
          value={field.value || ""}
          onChange={(e) =>
            field.onChange(e.target.value ? Number(e.target.value) : null)
          }
        />
      </FormControl>
      <FormDescription>الوقت المطلوب لحل التذكرة بالكامل</FormDescription>
      <FormMessage />
    </FormItem>
  )}
/>;

{
  /* Section Code */
}
<FormField
  control={form.control}
  name="section_code"
  render={({ field }) => (
    <FormItem>
      <FormLabel>رمز القسم</FormLabel>
      <Select onValueChange={field.onChange} value={field.value || ""}>
        <FormControl>
          <SelectTrigger>
            <SelectValue placeholder="اختر القسم" />
          </SelectTrigger>
        </FormControl>
        <SelectContent>
          <SelectItem value="">بدون قسم</SelectItem>
          <SelectItem value="traffic">المرور والنقل</SelectItem>
          <SelectItem value="civil_id">الأحوال المدنية</SelectItem>
          <SelectItem value="real_estate">العقارات</SelectItem>
          <SelectItem value="labor">العمل</SelectItem>
          <SelectItem value="health">الصحة</SelectItem>
          <SelectItem value="education">التعليم</SelectItem>
          <SelectItem value="commerce">التجارة</SelectItem>
          <SelectItem value="general">عام</SelectItem>
        </SelectContent>
      </Select>
      <FormMessage />
    </FormItem>
  )}
/>;
```

---

### D.3 User Modals - Add District Selector

**Files:**

- `apps/admin/components/tenants/create-user-modal.tsx`
- `apps/admin/components/tenants/edit-user-modal.tsx`

**Add Import:**

```tsx
import { DistrictSelect } from "./district-select";
```

**Add to Zod Schema:**

```tsx
district_id: z.string().uuid().optional().nullable(),
```

**Add Form Field:**

```tsx
<FormField
  control={form.control}
  name="district_id"
  render={({ field }) => (
    <FormItem>
      <FormLabel>المديرية</FormLabel>
      <FormControl>
        <DistrictSelect
          tenantId={tenantId}
          value={field.value}
          onValueChange={field.onChange}
        />
      </FormControl>
      <FormDescription>المديرية/المنطقة الجغرافية للمستخدم</FormDescription>
      <FormMessage />
    </FormItem>
  )}
/>
```

---

### D.4 User Management Tab - Add District Column

**File:** `apps/admin/components/tenants/tabs/user-management-tab.tsx`

**Add Column:**

```tsx
{
    accessorKey: "district_name",
    header: "المديرية",
    cell: ({ row }) => row.original.district_name || (
        <span className="text-muted-foreground">-</span>
    ),
},
```

---

### D.5 Ticket Modals - Add District/Service Selectors

**Files:**

- `apps/admin/components/tenants/create-ticket-modal.tsx`
- `apps/admin/components/tenants/edit-ticket-modal.tsx`

**Add Imports:**

```tsx
import { DistrictSelect } from "./district-select";
import { ServiceSelect } from "./service-select";
```

**Add to Zod Schema:**

```tsx
district_id: z.string().uuid().optional().nullable(),
service_catalog_id: z.string().uuid().optional().nullable(),
```

**Add Form Fields:**

```tsx
<FormField
    control={form.control}
    name="district_id"
    render={({ field }) => (
        <FormItem>
            <FormLabel>المديرية</FormLabel>
            <FormControl>
                <DistrictSelect
                    tenantId={tenantId}
                    value={field.value}
                    onValueChange={field.onChange}
                />
            </FormControl>
            <FormMessage />
        </FormItem>
    )}
/>

<FormField
    control={form.control}
    name="service_catalog_id"
    render={({ field }) => (
        <FormItem>
            <FormLabel>الخدمة المرتبطة</FormLabel>
            <FormControl>
                <ServiceSelect
                    tenantId={tenantId}
                    value={field.value}
                    onValueChange={field.onChange}
                />
            </FormControl>
            <FormDescription>
                ربط التذكرة بخدمة من كتالوج الخدمات
            </FormDescription>
            <FormMessage />
        </FormItem>
    )}
/>
```

---

### D.6 Ticket Management Tab - Add District/Service Columns

**File:** `apps/admin/components/tenants/tabs/ticket-management-tab.tsx`

**Add Columns:**

```tsx
{
    accessorKey: "district_name",
    header: "المديرية",
    cell: ({ row }) => row.original.district_name || "-",
},
{
    accessorKey: "service_name",
    header: "الخدمة",
    cell: ({ row }) => row.original.service_name || "-",
},
```

---

### D.7 Ticket Detail View - Show District/Service Info

**File:** `apps/admin/components/tenants/ticket-detail-view.tsx`

**Add to Detail Section:**

```tsx
{
  ticket.district && (
    <div>
      <p className="text-sm font-medium text-muted-foreground">المديرية</p>
      <div className="flex items-center gap-2 mt-1">
        <MapPin className="h-4 w-4" />
        <span>{ticket.district.name_ar}</span>
      </div>
    </div>
  );
}

{
  ticket.service && (
    <div>
      <p className="text-sm font-medium text-muted-foreground">الخدمة</p>
      <div className="flex items-center gap-2 mt-1">
        <FileText className="h-4 w-4" />
        <span>{ticket.service.service_name_ar}</span>
      </div>
    </div>
  );
}
```

---

## Summary

### New Files to Create (8)

| File                        | Type          | Location                   |
| --------------------------- | ------------- | -------------------------- |
| `districts-tab.tsx`         | Tab Component | `components/tenants/tabs/` |
| `service-catalog-tab.tsx`   | Tab Component | `components/tenants/tabs/` |
| `create-district-modal.tsx` | Modal         | `components/tenants/`      |
| `edit-district-modal.tsx`   | Modal         | `components/tenants/`      |
| `create-service-modal.tsx`  | Modal         | `components/tenants/`      |
| `edit-service-modal.tsx`    | Modal         | `components/tenants/`      |
| `district-select.tsx`       | Selector      | `components/tenants/`      |
| `service-select.tsx`        | Selector      | `components/tenants/`      |

### Existing Files to Modify (13)

| File                               | Changes                                 |
| ---------------------------------- | --------------------------------------- |
| `app/tenants/[id]/page.tsx`        | Add 2 new tabs                          |
| `create-category-modal.tsx`        | Add 4 SLA fields                        |
| `edit-category-modal.tsx`          | Add 4 SLA fields                        |
| `create-user-modal.tsx`            | Add district selector                   |
| `edit-user-modal.tsx`              | Add district selector                   |
| `user-management-tab.tsx`          | Add district column                     |
| `create-ticket-modal.tsx`          | Add district/service selectors          |
| `edit-ticket-modal.tsx`            | Add district/service selectors          |
| `ticket-management-tab.tsx`        | Add district/service columns            |
| `ticket-detail-view.tsx`           | Show district/service info              |
| `hierarchical-categories-view.tsx` | Show SLA info (optional)                |
| `ticket-settings-tab.tsx`          | Show SLA in category display (optional) |

---

## Execution Order

1. **Create shared selectors first** (C.1, C.2) - Other components depend on these
2. **Create modals** (B.1-B.4) - Tabs depend on these
3. **Create tabs** (A.1, A.2) - Page depends on these
4. **Update tenant page** (D.1) - Integrate new tabs
5. **Update category modals** (D.2) - Add SLA fields
6. **Update user components** (D.3, D.4) - Add district support
7. **Update ticket components** (D.5, D.6, D.7) - Add district/service support

---

## Part E: TypeScript Interface Updates

### E.1 TenantTicket Interface

**File:** `apps/admin/components/tenants/tabs/ticket-management-tab.tsx`

**Add to interface:**

```tsx
interface TenantTicket {
  // ...existing fields...
  // Phase 2: Add these fields
  district_id: string | null;
  district_name: string | null;
  service_catalog_id: string | null;
  service_name: string | null;
}
```

### E.2 TenantUser Interface

**File:** `apps/admin/components/tenants/tabs/user-management-tab.tsx`

**Add to interface (if exists) or type:**

```tsx
// Add district fields to user type
district_id: string | null;
district_name: string | null;
```

### E.3 Category Type Updates

**Add SLA fields to any Category interfaces:**

```tsx
sla_response_hours: number | null;
sla_resolution_hours: number | null;
icon: string | null;
section_code: string | null;
```

---

## Part F: API Response Format Reference

All routes return a consistent format. Frontend should handle:

```tsx
// Success response
{
    success: true,
    data: [...] | {...},  // For GET list / GET single
    id: "uuid"            // For POST create
}

// Error response
{
    success: false,
    error: "Error message"
}

// Or HTTP error with:
{
    error: "Error message",
    details: "..." | [...]
}
```

**Example fetch pattern:**

```tsx
const response = await fetch(`/api/admin/tenants/${tenantId}/districts`);
const data = await response.json();

if (!response.ok) {
  throw new Error(data.error || "Request failed");
}

if (data.success) {
  setItems(data.data || []);
} else {
  throw new Error(data.error);
}
```

---

## Part G: Route-to-Component Mapping

### Districts Routes

| Route             | Method | RPC Function                      | Component Action           |
| ----------------- | ------ | --------------------------------- | -------------------------- |
| `/districts`      | GET    | `admin_get_tenant_districts`      | DistrictsTab list          |
| `/districts`      | POST   | `admin_create_tenant_district`    | CreateDistrictModal submit |
| `/districts/[id]` | GET    | `admin_get_tenant_district_by_id` | EditDistrictModal fetch    |
| `/districts/[id]` | PATCH  | `admin_update_tenant_district`    | EditDistrictModal submit   |
| `/districts/[id]` | DELETE | `admin_delete_tenant_district`    | DistrictsTab delete        |

### Services Routes

| Route                             | Method | RPC Function                     | Component Action          |
| --------------------------------- | ------ | -------------------------------- | ------------------------- |
| `/services`                       | GET    | `admin_get_tenant_services`      | ServiceCatalogTab list    |
| `/services`                       | POST   | `admin_create_tenant_service`    | CreateServiceModal submit |
| `/services/[id]`                  | GET    | `admin_get_tenant_service_by_id` | EditServiceModal fetch    |
| `/services/[id]`                  | PATCH  | `admin_update_tenant_service`    | EditServiceModal submit   |
| `/services/[id]`                  | DELETE | `admin_delete_tenant_service`    | ServiceCatalogTab delete  |
| `/services/[id]/generate-article` | POST   | `generate_service_kb_article`    | ServiceCatalogTab action  |

### Existing Routes (Modified in Phase 2)

| Route         | New Fields                                                           | Component Updates                    |
| ------------- | -------------------------------------------------------------------- | ------------------------------------ |
| `/categories` | `sla_response_hours`, `sla_resolution_hours`, `icon`, `section_code` | Category modals                      |
| `/users`      | `district_id`                                                        | User modals, user-management-tab     |
| `/tickets`    | `district_id`, `service_catalog_id`                                  | Ticket modals, ticket-management-tab |

---

## Testing Checklist

### New Components

- [ ] Districts CRUD flow works
- [ ] Service Catalog CRUD flow works
- [ ] KB Article generation works
- [ ] DistrictSelect loads options correctly
- [ ] ServiceSelect groups by section correctly

### Modified Components

- [ ] Category SLA fields save/display correctly
- [ ] User district selection works
- [ ] Ticket district/service selection works
- [ ] District/service columns display in tables

### Integration

- [ ] New tabs appear in tenant page
- [ ] All forms validate correctly
- [ ] Arabic text displays correctly (RTL)
- [ ] Error handling shows proper messages
- [ ] Loading states work correctly

---

## Implementation Notes

1. **Selectors fetch their own data** - DistrictSelect and ServiceSelect internally fetch from API, no need to pass data props

2. **Modals use tenantId** - All modals receive `tenantId` prop to construct API URLs

3. **Response format consistency** - All routes return `{ success, data/id, error }` format

4. **Field naming** - Database uses `snake_case`, TypeScript uses `snake_case` to match (not camelCase)

5. **Null handling** - Use `value || ""` for form inputs, `value || null` for API submission

---

_Document Version: 1.1 | Target: tenant_taiz | Created: 2026-01-24 | Updated: 2026-01-24_
