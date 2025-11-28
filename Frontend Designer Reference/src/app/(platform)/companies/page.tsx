"use client"

import { useMemo, useState } from "react"
import { Building2, Eye, Pencil, Plus, RefreshCw, Search, Settings, Trash2, Users2, Users, Ticket, Activity, Save, X } from "lucide-react"

import { AppShell } from "@/components/layout/app-shell"
import { StatCard } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { DataTable, type TableColumn } from "@/components/ui/table"
import { Modal, ModalContent, ModalDescription, ModalFooter, ModalHeader, ModalTitle } from "@/components/ui/modal"
import { SelectField, SelectItem } from "@/components/ui/select"
import { toast } from "@/components/ui/use-toast"
import { companies, companyStats } from "@/data/companies"

type Company = (typeof companies)[number]

export default function CompaniesPage() {
  const [query, setQuery] = useState("")
  const [viewModalOpen, setViewModalOpen] = useState(false)
  const [editModalOpen, setEditModalOpen] = useState(false)
  const [selectedCompany, setSelectedCompany] = useState<Company | null>(null)

  const [editFormData, setEditFormData] = useState({
    name: "",
    domain: "",
    status: "نشطة",
    maxUsers: "100",
    subscriptionTier: "professional",
  })

  const filteredCompanies = useMemo(() => {
    if (!query) return companies
    return companies.filter((company) =>
      company.name.toLowerCase().includes(query.toLowerCase()),
    )
  }, [query])

  const handleView = (company: Company) => {
    setSelectedCompany(company)
    setViewModalOpen(true)
  }

  const handleEdit = (company: Company) => {
    setSelectedCompany(company)
    setEditFormData({
      name: company.name,
      domain: company.domain,
      status: company.status,
      maxUsers: "100",
      subscriptionTier: "professional",
    })
    setEditModalOpen(true)
  }

  const handleSaveEdit = () => {
    toast({
      title: "تم الحفظ",
      description: `تم تحديث ${editFormData.name} بنجاح`,
      variant: "success",
    })
    setEditModalOpen(false)
  }

  const columns: TableColumn<Company>[] = [
    {
      key: "name",
      label: "اسم الشركة",
      render: (_, row) => (
        <div>
          <p className="font-semibold">{row.name}</p>
          <p className="text-xs text-muted-foreground" dir="ltr">
            {row.domain}
          </p>
        </div>
      ),
    },
    {
      key: "users",
      label: "عدد المستخدمين",
      sortable: true,
    },
    {
      key: "teams",
      label: "عدد الفرق",
      sortable: true,
    },
    {
      key: "status",
      label: "الحالة",
      render: (value) => (
        <Badge variant={value === "نشطة" ? "success" : "warning"} size="sm">
          {value}
        </Badge>
      ),
    },
    {
      key: "createdAt",
      label: "تاريخ الإنشاء",
    },
    {
      key: "actions",
      label: "الإجراءات",
      render: (_, row) => (
        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            variant="secondary"
            onClick={() => handleView(row)}
          >
            <Eye className="h-4 w-4" />
            عرض
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() => handleEdit(row)}
          >
            <Pencil className="h-4 w-4" />
            تعديل
          </Button>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => {
              if (confirm(`هل أنت متأكد من حذف ${row.name}؟`)) {
                toast({
                  title: "تم الحذف",
                  description: `تم حذف ${row.name} بنجاح`,
                  variant: "success"
                })
              }
            }}
          >
            <Trash2 className="h-4 w-4" />
            حذف
          </Button>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => window.location.href = `/companies/${row.id}/settings`}
          >
            <Settings className="h-4 w-4" />
            إعدادات الشركة
          </Button>
        </div>
      ),
    },
  ]

  return (
    <>
      <AppShell
        title="إدارة الشركات"
        description="مراقبة الشركات متعددة المستأجرين والتحكم في إعداداتها."
        breadcrumbs={[
          { label: "الرئيسية", href: "/dashboard" },
          { label: "إدارة الشركات" },
        ]}
        activeHref="/companies"
        actions={
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="outline" size="sm" onClick={() => setQuery("")}>
              <RefreshCw className="h-4 w-4" />
              تحديث
            </Button>
            <Button size="sm">
              <Plus className="h-4 w-4" />
              إضافة شركة
            </Button>
          </div>
        }
      >
        <section className="grid gap-4 lg:grid-cols-4">
          {companyStats.map((stat) => (
            <StatCard
              key={stat.title}
              title={stat.title}
              value={stat.value}
              description={stat.delta}
              icon={<Search className="h-5 w-5" />}
              color="blue"
            />
          ))}
        </section>

        <section className="mt-6 space-y-4 rounded-2xl border border-border bg-card p-6 shadow-card-soft">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <p className="text-lg font-semibold">جدول الشركات</p>
              <p className="text-sm text-muted-foreground">تحكم كامل بالوصول، المستخدمين، والفرق.</p>
            </div>
            <div className="flex w-full flex-col gap-2 sm:flex-row lg:w-auto">
              <Input
                label="بحث"
                placeholder="ابحث باسم الشركة أو النطاق"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                leftIcon={<Search className="h-4 w-4" />}
              />
              <Button className="whitespace-nowrap">
                <Plus className="h-4 w-4" />
                إنشاء شركة جديدة
              </Button>
            </div>
          </div>
          <DataTable
            columns={columns}
            data={filteredCompanies}
            pagination={{
              page: 1,
              limit: filteredCompanies.length,
              total: filteredCompanies.length,
              onPageChange: () => { },
            }}
          />
        </section>
      </AppShell>

      {/* View Company Modal */}
      <Modal open={viewModalOpen} onOpenChange={setViewModalOpen}>
        <ModalContent className="max-w-3xl">
          <ModalHeader>
            <ModalTitle>{selectedCompany?.name}</ModalTitle>
            <ModalDescription>معلومات تفصيلية عن الشركة</ModalDescription>
          </ModalHeader>

          {selectedCompany && (
            <div className="space-y-6">
              {/* Company Info */}
              <div className="flex items-start gap-4">
                <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-primary-100">
                  <Building2 className="h-8 w-8 text-primary-600" />
                </div>
                <div className="flex-1">
                  <h3 className="text-xl font-semibold">{selectedCompany.name}</h3>
                  <p className="text-sm text-muted-foreground" dir="ltr">{selectedCompany.domain}</p>
                  <div className="mt-2 flex items-center gap-2">
                    <Badge variant={selectedCompany.status === "نشطة" ? "success" : "warning"}>
                      {selectedCompany.status}
                    </Badge>
                    <Badge variant="outline">مستوى الاشتراك: احترافي</Badge>
                  </div>
                </div>
              </div>

              {/* Statistics */}
              <div className="grid gap-4 md:grid-cols-4">
                <div className="rounded-xl border border-border p-4">
                  <div className="flex items-center gap-2">
                    <Users className="h-4 w-4 text-muted-foreground" />
                    <p className="text-sm text-muted-foreground">المستخدمون</p>
                  </div>
                  <p className="mt-1 text-2xl font-semibold">{selectedCompany.users}</p>
                </div>
                <div className="rounded-xl border border-border p-4">
                  <div className="flex items-center gap-2">
                    <Users2 className="h-4 w-4 text-muted-foreground" />
                    <p className="text-sm text-muted-foreground">الفرق</p>
                  </div>
                  <p className="mt-1 text-2xl font-semibold">{selectedCompany.teams}</p>
                </div>
                <div className="rounded-xl border border-border p-4">
                  <div className="flex items-center gap-2">
                    <Ticket className="h-4 w-4 text-muted-foreground" />
                    <p className="text-sm text-muted-foreground">التذاكر النشطة</p>
                  </div>
                  <p className="mt-1 text-2xl font-semibold">24</p>
                </div>
                <div className="rounded-xl border border-border p-4">
                  <div className="flex items-center gap-2">
                    <Activity className="h-4 w-4 text-muted-foreground" />
                    <p className="text-sm text-muted-foreground">الوكلاء المتاحون</p>
                  </div>
                  <p className="mt-1 text-2xl font-semibold">8</p>
                </div>
              </div>

              {/* Details */}
              <div className="grid gap-4 border-t border-border pt-4 md:grid-cols-2">
                <div>
                  <p className="text-sm text-muted-foreground">تاريخ الإنشاء</p>
                  <p className="font-semibold">{selectedCompany.createdAt}</p>
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">الحد الأقصى للمستخدمين</p>
                  <p className="font-semibold">100 مستخدم</p>
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">قاعدة البيانات</p>
                  <p className="font-mono text-sm">tenant_{selectedCompany.id}_hsa</p>
                </div>
              </div>
            </div>
          )}

          <ModalFooter>
            <Button variant="outline" onClick={() => setViewModalOpen(false)}>
              إغلاق
            </Button>
            <Button onClick={() => {
              setViewModalOpen(false)
              if (selectedCompany) handleEdit(selectedCompany)
            }}>
              <Pencil className="h-4 w-4" />
              تعديل
            </Button>
          </ModalFooter>
        </ModalContent>
      </Modal>

      {/* Edit Company Modal */}
      <Modal open={editModalOpen} onOpenChange={setEditModalOpen}>
        <ModalContent className="max-w-2xl">
          <ModalHeader>
            <ModalTitle>تعديل {selectedCompany?.name}</ModalTitle>
            <ModalDescription>تحديث معلومات الشركة والإعدادات</ModalDescription>
          </ModalHeader>

          <div className="space-y-4">
            <div className="grid gap-4 md:grid-cols-2">
              <Input
                label="اسم الشركة"
                value={editFormData.name}
                onChange={(e) => setEditFormData({ ...editFormData, name: e.target.value })}
              />
              <Input
                label="النطاق"
                value={editFormData.domain}
                onChange={(e) => setEditFormData({ ...editFormData, domain: e.target.value })}
                dir="ltr"
              />
            </div>

            <div className="grid gap-4 md:grid-cols-3">
              <SelectField
                label="حالة الشركة"
                value={editFormData.status}
                onValueChange={(value) => setEditFormData({ ...editFormData, status: value })}
              >
                <SelectItem value="نشطة">نشطة</SelectItem>
                <SelectItem value="معلقة">معلقة</SelectItem>
                <SelectItem value="محذوفة">محذوفة</SelectItem>
              </SelectField>

              <SelectField
                label="مستوى الاشتراك"
                value={editFormData.subscriptionTier}
                onValueChange={(value) => setEditFormData({ ...editFormData, subscriptionTier: value })}
              >
                <SelectItem value="basic">أساسي</SelectItem>
                <SelectItem value="professional">احترافي</SelectItem>
                <SelectItem value="enterprise">مؤسسي</SelectItem>
              </SelectField>

              <Input
                label="الحد الأقصى للمستخدمين"
                type="number"
                value={editFormData.maxUsers}
                onChange={(e) => setEditFormData({ ...editFormData, maxUsers: e.target.value })}
              />
            </div>

            {selectedCompany && (
              <div className="rounded-xl border border-border bg-muted/30 p-4">
                <p className="text-sm font-medium">معلومات قاعدة البيانات</p>
                <div className="mt-2 space-y-1">
                  <p className="text-xs text-muted-foreground">
                    قاعدة البيانات: <span className="font-mono">tenant_{selectedCompany.id}_hsa</span>
                  </p>
                  <p className="text-xs text-muted-foreground">
                    المعرف: <span className="font-mono">{selectedCompany.id}</span>
                  </p>
                </div>
              </div>
            )}
          </div>

          <ModalFooter>
            <Button variant="outline" onClick={() => setEditModalOpen(false)}>
              <X className="h-4 w-4" />
              إلغاء
            </Button>
            <Button onClick={handleSaveEdit}>
              <Save className="h-4 w-4" />
              حفظ التغييرات
            </Button>
          </ModalFooter>
        </ModalContent>
      </Modal>
    </>
  )
}
