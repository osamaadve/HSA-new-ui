'use client'

import { useMemo, useState, useCallback, useEffect } from 'react'
import {
  Building2,
  Plus,
  RefreshCw,
  Search,
  X,
  Save,
  SearchX,
  Printer,
} from 'lucide-react'

import { StatCard } from '@/components/ui/card'
import { Card, CardContent, CardHeader } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Modal,
  ModalContent,
  ModalDescription,
  ModalFooter,
  ModalHeader,
  ModalTitle,
} from '@/components/ui/modal'
import { SelectField, SelectItem } from '@/components/ui/select'
import { toast } from '@/components/ui/use-toast'
import { Tenant } from '@/lib/types/tenant'
import { TenantsTable } from '@/components/tenants/tenants-table'
import { TemplateSelector } from '@/components/tenants/template-selector'
import { AdminPermissionButton } from '@/components/auth/admin-permission-button'
import { printTenantsList } from '@/lib/qz-tray'

interface TenantsContentProps {
  initialTenants: Tenant[]
}

interface TierMeta {
  tier: string
  displayName: string
  displayNameAr: string
  icon: string
  color: string
  sortOrder: number
  isActive: boolean
  isDefault: boolean
}

export function TenantsContent({ initialTenants }: TenantsContentProps) {
  const [query, setQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [planFilter, setPlanFilter] = useState('all')
  const [createModalOpen, setCreateModalOpen] = useState(false)
  const [tenants, setTenants] = useState<Tenant[]>(initialTenants)
  const [tierList, setTierList] = useState<TierMeta[]>([])
  const [tierLoadingError, setTierLoadingError] = useState(false)

  const [loading, setLoading] = useState(false)
  const [initialLoading, setInitialLoading] = useState(!initialTenants.length)
  const [isCreating, setIsCreating] = useState(false)
  const [fetchError, setFetchError] = useState(false)
  const [isPrinting, setIsPrinting] = useState(false)

  // Load dynamic tier list
  useEffect(() => {
    const loadTiers = () => {
      setTierLoadingError(false)
      fetch('/api/admin/ai-settings/subscription-tiers/manage')
        .then(res => {
          if (res.status === 403) {
            setTierLoadingError(true)
            toast({
              title: 'خطأ في الصلاحيات',
              description: 'ليس لديك صلاحية لعرض قائمة الاشتراكات. يرجى التواصل مع مدير النظام.',
              variant: 'destructive',
            })
            return { tiers: [] }
          }
          if (!res.ok) {
            setTierLoadingError(true)
            toast({
              title: 'خطأ في تحميل الاشتراكات',
              description: 'فشل في تحميل قائمة الاشتراكات. يرجى المحاولة مرة أخرى.',
              variant: 'destructive',
            })
            return { tiers: [] }
          }
          return res.json()
        })
        .then(data => {
          const tiers = (data.tiers || []).filter((t: TierMeta) => t.isActive)
          setTierList(tiers)
          // Set default tier for create form
          const defaultTier = tiers.find((t: TierMeta) => t.isDefault) || tiers[0]
          if (defaultTier) {
            setCreateFormData(prev => ({ ...prev, subscription_tier: defaultTier.tier }))
          }
        })
        .catch(() => {
          setTierLoadingError(true)
          toast({
            title: 'خطأ في الاتصال',
            description: 'فشل في الاتصال بالخادم. يرجى التحقق من اتصالك بالإنترنت.',
            variant: 'destructive',
          })
        })
    }

    loadTiers()
  }, [])

  const [createFormData, setCreateFormData] = useState({
    name: '',
    subdomain: '',
    owner_email: '',
    owner_name: '',
    owner_password: '',
    subscription_tier: 'basic',
    company_size: '',
    industry: '',
    template_id: undefined as string | undefined,
  })

  // Validation state
  const [formErrors, setFormErrors] = useState<Record<string, string>>({})
  const [touched, setTouched] = useState<Record<string, boolean>>({})

  // Validation rules matching backend schema
  const validationRules = {
    name: {
      required: true,
      minLength: 2,
      maxLength: 100,
      label: 'اسم المستأجر',
    },
    subdomain: {
      required: true,
      minLength: 3,
      maxLength: 50,
      pattern: /^[a-z0-9-]+$/,
      patternMessage: 'يجب أن يحتوي على أحرف إنجليزية صغيرة وأرقام وشرطات فقط',
      label: 'النطاق الفرعي',
    },
    owner_email: {
      required: true,
      pattern: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
      patternMessage: 'يرجى إدخال بريد إلكتروني صحيح',
      label: 'بريد المالك',
    },
    owner_name: {
      required: true,
      minLength: 2,
      maxLength: 100,
      label: 'اسم المالك',
    },
    owner_password: {
      required: false,
      minLength: 6,
      maxLength: 100,
      label: 'كلمة مرور المالك',
    },
  }

  // Validate a single field
  const validateField = useCallback((field: string, value: string): string => {
    const rules = validationRules[field as keyof typeof validationRules]
    if (!rules) return ''

    if (rules.required && (!value || value.trim() === '')) {
      return `${rules.label} مطلوب`
    }
    if ('minLength' in rules && rules.minLength && value.length < rules.minLength) {
      return `${rules.label} يجب أن يكون ${rules.minLength} أحرف على الأقل`
    }
    if ('maxLength' in rules && rules.maxLength && value.length > rules.maxLength) {
      return `${rules.label} يجب أن لا يتجاوز ${rules.maxLength} حرف`
    }
    if ('pattern' in rules && rules.pattern && !rules.pattern.test(value)) {
      return rules.patternMessage || 'قيمة غير صالحة'
    }
    return ''
  }, [])

  // Validate all fields
  const validateForm = useCallback((): boolean => {
    const errors: Record<string, string> = {}
    let isValid = true

    Object.keys(validationRules).forEach((field) => {
      const value = createFormData[field as keyof typeof createFormData] as string || ''
      const error = validateField(field, value)
      if (error) {
        errors[field] = error
        isValid = false
      }
    })

    setFormErrors(errors)
    // Mark all required fields as touched
    setTouched(Object.keys(validationRules).reduce((acc, key) => ({ ...acc, [key]: true }), {}))
    return isValid
  }, [createFormData, validateField])

  // Handle field blur for real-time validation
  const handleFieldBlur = useCallback((field: string) => {
    setTouched(prev => ({ ...prev, [field]: true }))
    const value = createFormData[field as keyof typeof createFormData] as string || ''
    const error = validateField(field, value)
    setFormErrors(prev => ({ ...prev, [field]: error }))
  }, [createFormData, validateField])

  // Real-time validation on change for touched fields
  useEffect(() => {
    Object.keys(touched).forEach((field) => {
      if (touched[field]) {
        const value = createFormData[field as keyof typeof createFormData] as string || ''
        const error = validateField(field, value)
        setFormErrors(prev => {
          if (prev[field] !== error) {
            return { ...prev, [field]: error }
          }
          return prev
        })
      }
    })
  }, [createFormData, touched, validateField])

  const fetchTenants = useCallback(async () => {
    try {
      setLoading(true)
      setFetchError(false)
      const params = new URLSearchParams()
      params.append('_t', Date.now().toString())
      if (query) params.append('search', query)
      if (statusFilter && statusFilter !== 'all') params.append('status', statusFilter)
      if (planFilter && planFilter !== 'all') params.append('plan', planFilter)

      const response = await fetch(`/api/admin/tenants?${params.toString()}`)
      if (!response.ok) throw new Error('Failed to fetch tenants')
      const data = await response.json()
      setTenants(data.tenants || [])
    } catch (error) {
      console.error('Error fetching tenants:', error)
      setFetchError(true)
      toast({
        title: 'خطأ',
        description: 'فشل في تحميل المستأجرين',
        variant: 'destructive',
      })
    } finally {
      setLoading(false)
      setInitialLoading(false)
    }
  }, [query, statusFilter, planFilter])

  // Trigger fetch when filters or search query changes
  useEffect(() => {
    fetchTenants()
  }, [query, statusFilter, planFilter, fetchTenants])

  const handleSearch = useCallback(() => {
    fetchTenants()
  }, [fetchTenants])

  const handleCreate = async () => {
    if (isCreating) return

    // Validate form before submission
    if (!validateForm()) {
      toast({
        title: 'خطأ في التحقق',
        description: 'يرجى تصحيح الأخطاء في النموذج قبل المتابعة',
        variant: 'destructive',
      })
      return
    }

    try {
      setIsCreating(true)
      const payload = {
        ...createFormData,
        plan: createFormData.subscription_tier
      }
      // @ts-expect-error - removing subscription_tier after copying to plan
      delete payload.subscription_tier

      const response = await fetch('/api/admin/tenants', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })

      if (!response.ok) {
        const error = await response.json()
        // Handle specific validation errors from API
        if (error.details && Array.isArray(error.details)) {
          const apiErrors: Record<string, string> = {}
          error.details.forEach((err: { path: string[]; message: string }) => {
            const fieldName = err.path?.[0]
            if (fieldName) {
              apiErrors[fieldName] = err.message
            }
          })
          if (Object.keys(apiErrors).length > 0) {
            setFormErrors(prev => ({ ...prev, ...apiErrors }))
            throw new Error('يرجى تصحيح الأخطاء في النموذج')
          }
        }
        if (error.error && error.error.includes('tenants_subdomain_key')) {
          setFormErrors(prev => ({ ...prev, subdomain: 'هذا النطاق الفرعي مستخدم بالفعل' }))
          throw new Error('هذا النطاق الفرعي مستخدم بالفعل. الرجاء اختيار نطاق آخر.')
        }
        if (error.error === 'Subdomain already exists') {
          setFormErrors(prev => ({ ...prev, subdomain: 'هذا النطاق الفرعي مستخدم بالفعل' }))
          throw new Error('هذا النطاق الفرعي مستخدم بالفعل. الرجاء اختيار نطاق آخر.')
        }
        throw new Error(error.error || 'Failed to create tenant')
      }

      toast({
        title: 'تم بنجاح',
        description: `تم إنشاء المستأجر "${createFormData.name}" بنجاح`,
        variant: 'success',
      })

      setCreateModalOpen(false)
      setCreateFormData({
        name: '',
        subdomain: '',
        owner_email: '',
        owner_name: '',
        owner_password: '',
        subscription_tier: 'pro',
        company_size: '',
        industry: '',
        template_id: undefined,
      })
      setFormErrors({})
      setTouched({})

      await fetchTenants()
    } catch (error: unknown) {
      toast({
        title: 'خطأ',
        description: error instanceof Error ? error.message : 'فشل في إنشاء المستأجر',
        variant: 'destructive',
      })
    } finally {
      setIsCreating(false)
    }
  }

  const stats = useMemo(() => [
    {
      title: 'إجمالي المستأجرين',
      value: tenants.length.toString(),
      delta: `${tenants.filter(t => t.status === 'active').length} نشط`,
    },
    {
      title: 'إجمالي المستخدمين',
      value: tenants.reduce((sum, t) => sum + (t.user_count || 0), 0).toString(),
      delta: 'عبر جميع المستأجرين',
    },
    // Dynamic tier stats from DB
    ...tierList.map(tier => ({
      title: tier.displayNameAr,
      value: tenants.filter(t => t.subscription_tier === tier.tier).length.toString(),
      delta: tier.displayName,
    })),
  ], [tenants, tierList])

  return (
    <>
      {/* ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ */}
      {/* LAYER 1: BASE CANVAS                                             */}
      {/* ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ */}
      <div className="min-h-screen bg-background space-y-8 max-w-[1600px] mx-auto pb-12">
        {/* Header Section */}
        <div className="flex flex-col gap-4 md:flex-row md:items-end justify-between border-b border-border/50 pb-6">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-primary/10 text-primary text-xs font-semibold mb-2 shadow-sm border border-primary/20">
              <Building2 className="w-3.5 h-3.5" /> مساحة العمل
            </div>
            <h1 className="text-3xl lg:text-4xl font-heading font-bold tracking-tight text-foreground">
              إدارة المستأجرين
            </h1>
            <p className="text-muted-foreground text-base max-w-xl">
              لوحة التحكم المركزية لإدارة وتوفير ومراقبة منصات العملاء بشكل كامل
            </p>
          </div>
          <div className="flex items-center gap-3">
            <Button
              variant="outline"
              className="shadow-sm hover:bg-muted"
              disabled={isPrinting || tenants.length === 0}
              onClick={async () => {
                try {
                  setIsPrinting(true)
                  await printTenantsList(
                    tenants.map((t) => ({
                      name: t.name,
                      subdomain: t.subdomain,
                      status: String(t.status),
                      subscription_tier: String(t.subscription_tier || ''),
                      user_count: t.user_count,
                      created_at: t.created_at,
                    }))
                  )
                  toast({
                    title: 'تمت الطباعة',
                    description: 'تم إرسال تقرير المستأجرين إلى الطابعة بنجاح',
                    variant: 'success',
                  })
                } catch (error: unknown) {
                  console.error('Print error:', error)
                  toast({
                    title: 'خطأ في الطباعة',
                    description:
                      error instanceof Error
                        ? error.message
                        : 'فشل في الطباعة. تأكد من تشغيل QZ Tray وتوصيل الطابعة.',
                    variant: 'destructive',
                  })
                } finally {
                  setIsPrinting(false)
                }
              }}
            >
              <Printer className={`h-4 w-4 ms-2 text-muted-foreground ${isPrinting ? 'animate-pulse' : ''}`} />
              {isPrinting ? 'جاري الطباعة...' : 'طباعة القائمة'}
            </Button>
            <Button variant="outline" className="shadow-sm hover:bg-muted" onClick={fetchTenants} disabled={loading}>
              <RefreshCw className={`h-4 w-4 ms-2 text-muted-foreground ${loading ? 'animate-spin' : ''}`} />
              تحديث البيانات
            </Button>
            <AdminPermissionButton 
              permission="tenants.create"
              hideWhenDenied
              className="shadow-md hover:shadow-card-soft transition-all"
              onClick={() => setCreateModalOpen(true)}
            >
              <Plus className="h-4 w-4 ms-2" />
              إنشاء مستأجر جديد
            </AdminPermissionButton>
          </div>
        </div>

        {/* Statistics Cards */}
        <section className="grid gap-4 lg:grid-cols-4">
          {initialLoading ? (
            // Skeleton stat cards
            [1, 2, 3, 4].map(i => (
              <Card key={i}>
                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                  <div className="h-4 w-24 skeleton" />
                  <div className="h-5 w-5 skeleton" />
                </CardHeader>
                <CardContent>
                  <div className="h-7 w-12 skeleton mb-1" />
                  <div className="h-3 w-20 skeleton" />
                </CardContent>
              </Card>
            ))
          ) : (
            stats.map((stat) => (
              <StatCard
                key={stat.title}
                title={stat.title}
                value={stat.value}
                description={stat.delta}
                icon={<Building2 className="h-5 w-5" />}
                color="blue"
              />
            ))
          )}
        </section>

        {/* ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ */}
        {/* LAYER 2: SURFACE (The floating white/dark card)                    */}
        {/* ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ */}
        <section className="bg-card rounded-2xl border border-border shadow-card-soft overflow-hidden transition-smooth flex flex-col pt-0">
          
          {/* Surface Header */}
          <div className="px-6 py-5 border-b border-divider bg-card/50 flex flex-col gap-5 lg:flex-row lg:items-center justify-between">
            <div className="flex items-start gap-4">
              <div className="hidden sm:flex h-12 w-12 rounded-full bg-primary/10 border border-primary/20 items-center justify-center">
                <Building2 className="w-6 h-6 text-primary" />
              </div>
              <div>
                <h2 className="text-xl font-semibold text-foreground tracking-tight">قاعدة بيانات المستأجرين</h2>
                <p className="text-sm text-muted-foreground mt-1">
                  عرض وتصفية السجلات للتحكم في الوصول والمستخدمين.
                </p>
              </div>
            </div>
            
            {/* ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ */}
            {/* LAYER 3: COMPONENT (Inside Surface - Toolbar Recess)                 */}
            {/* ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ */}
            <div className="flex flex-col sm:flex-row items-center gap-2 bg-muted/40 p-1.5 rounded-xl border border-border-subtle w-full lg:w-auto">
              <div className="flex w-full sm:w-auto gap-2">
                <SelectField
                  label=""
                  value={statusFilter}
                  onValueChange={setStatusFilter}
                  placeholder="الحالة"
                  className="w-full sm:w-[130px] bg-background shadow-sm rounded-lg"
                >
                  <SelectItem value="all">جميع الحالات</SelectItem>
                  <SelectItem value="active">نشط</SelectItem>
                  <SelectItem value="suspended">معلق</SelectItem>
                  <SelectItem value="archived">مؤرشف</SelectItem>
                  <SelectItem value="provisioning">قيد التوفير</SelectItem>
                </SelectField>

                <SelectField
                  label=""
                  value={planFilter}
                  onValueChange={setPlanFilter}
                  placeholder="الخطة"
                  className="w-full sm:w-[130px] bg-background shadow-sm rounded-lg"
                >
                  <SelectItem value="all">جميع الخطط</SelectItem>
                  {tierList.map(t => (
                    <SelectItem key={t.tier} value={t.tier}>{t.displayNameAr}</SelectItem>
                  ))}
                </SelectField>
              </div>

              <div className="hidden sm:block w-px h-8 bg-border/60 mx-1" />

              <Input
                label=""
                placeholder="البحث في المستأجرين..."
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleSearch()}
                leftIcon={<Search className="h-4 w-4 text-muted-foreground" />}
                className="w-full sm:w-[260px] bg-background shadow-sm border-border-subtle focus:border-primary transition-all"
              />
            </div>
          </div>
          
          {/* Table Container */}
          <div className="bg-card w-full">

          {initialLoading || (loading && tenants.length === 0) ? (
            // Table skeleton
            <div className="space-y-3">
              {/* Table header skeleton */}
              <div className="flex gap-4 px-4 py-3 border-b">
                {[1, 2, 3, 4, 5].map(i => (
                  <div key={i} className="h-4 skeleton flex-1" />
                ))}
              </div>
              {/* Table rows skeleton */}
              {[1, 2, 3, 4, 5].map(row => (
                <div key={row} className="flex gap-4 px-4 py-4 border-b border-border/50" style={{ animationDelay: `${row * 50}ms` }}>
                  <div className="h-5 skeleton flex-[2]" />
                  <div className="h-5 skeleton flex-[2]" />
                  <div className="h-5 skeleton flex-1" />
                  <div className="h-5 skeleton flex-1" />
                  <div className="h-5 skeleton w-20" />
                </div>
              ))}
            </div>
          ) : fetchError ? (
            // Error state
            <div className="flex flex-col items-center justify-center py-16 space-y-3">
              <div className="p-3 rounded-full bg-destructive/10">
                <X className="h-8 w-8 text-destructive" />
              </div>
              <div className="text-center space-y-1">
                <p className="font-medium">فشل في تحميل المستأجرين</p>
                <p className="text-sm text-muted-foreground">حدث خطأ أثناء تحميل البيانات. يرجى المحاولة مرة أخرى.</p>
              </div>
              <Button variant="outline" size="sm" onClick={fetchTenants}>
                <RefreshCw className="h-4 w-4 ms-1" />
                إعادة المحاولة
              </Button>
            </div>
          ) : tenants.length === 0 ? (
            // Empty state
            <div className="flex flex-col items-center justify-center py-16 space-y-3">
              <div className="p-3 rounded-full bg-muted">
                <SearchX className="h-8 w-8 text-muted-foreground" />
              </div>
              <div className="text-center space-y-1">
                <p className="font-medium">
                  {query || statusFilter !== 'all' || planFilter !== 'all'
                    ? 'لا توجد نتائج مطابقة'
                    : 'لا يوجد مستأجرين بعد'
                  }
                </p>
                <p className="text-sm text-muted-foreground">
                  {query || statusFilter !== 'all' || planFilter !== 'all'
                    ? 'جرب تغيير معايير البحث أو التصفية'
                    : 'قم بإنشاء مستأجر جديد للبدء'
                  }
                </p>
              </div>
              {(query || statusFilter !== 'all' || planFilter !== 'all') && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => { setQuery(''); setStatusFilter('all'); setPlanFilter('all') }}
                >
                  <X className="h-4 w-4 ms-1" />
                  مسح الفلاتر
                </Button>
              )}
            </div>
          ) : (
            <>
              {/* Loading overlay for subsequent fetches */}
              {loading && (
                <div className="flex items-center justify-center py-2">
                  <div className="h-4 w-4 animate-spin rounded-full border-2 border-primary border-t-transparent" />
                  <span className="text-xs text-muted-foreground me-2">جاري التحديث...</span>
                </div>
              )}
              <TenantsTable data={tenants} onUpdate={fetchTenants} tierList={tierList} />
            </>
          )}
          </div>
        </section>
      </div>

      {/* Create Tenant Modal */}
      <Modal open={createModalOpen} onOpenChange={setCreateModalOpen}>
        <ModalContent className="max-w-2xl">
          <ModalHeader>
            <ModalTitle>إنشاء مستأجر جديد</ModalTitle>
            <ModalDescription>
              توفير مستأجر جديد مع إعداد كامل
            </ModalDescription>
          </ModalHeader>

          <div className="max-h-[60vh] space-y-4 overflow-y-auto pe-2">
            {/* Validation hint */}
            <p className="text-xs text-muted-foreground">
              <span className="text-destructive">*</span> الحقول المطلوبة
            </p>

            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-1">
                <Input
                  label="اسم المستأجر *"
                  placeholder="شركة الأكمي (حرفين على الأقل)"
                  value={createFormData.name}
                  onChange={(e) =>
                    setCreateFormData({ ...createFormData, name: e.target.value })
                  }
                  onBlur={() => handleFieldBlur('name')}
                  className={touched.name && formErrors.name ? 'border-destructive focus:ring-destructive' : ''}
                />
                {touched.name && formErrors.name && (
                  <p className="text-xs text-destructive">{formErrors.name}</p>
                )}
              </div>
              <div className="space-y-1">
                <Input
                  label="النطاق الفرعي *"
                  placeholder="acme (أحرف إنجليزية صغيرة وأرقام وشرطات فقط)"
                  value={createFormData.subdomain}
                  onChange={(e) =>
                    setCreateFormData({
                      ...createFormData,
                      subdomain: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ''),
                    })
                  }
                  onBlur={() => handleFieldBlur('subdomain')}
                  className={touched.subdomain && formErrors.subdomain ? 'border-destructive focus:ring-destructive' : ''}
                />
                {touched.subdomain && formErrors.subdomain && (
                  <p className="text-xs text-destructive">{formErrors.subdomain}</p>
                )}
                {!formErrors.subdomain && createFormData.subdomain && (
                    <p className="text-xs text-muted-foreground">سيكون الرابط: {process.env.NEXT_PUBLIC_DOMAIN || 'yourdomain.com'}/{createFormData.subdomain}</p>
                )}
              </div>
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-1">
                <Input
                  label="بريد المالك *"
                  type="email"
                  placeholder="admin@acme.com"
                  value={createFormData.owner_email}
                  onChange={(e) =>
                    setCreateFormData({ ...createFormData, owner_email: e.target.value })
                  }
                  onBlur={() => handleFieldBlur('owner_email')}
                  className={touched.owner_email && formErrors.owner_email ? 'border-destructive focus:ring-destructive' : ''}
                />
                {touched.owner_email && formErrors.owner_email && (
                  <p className="text-xs text-destructive">{formErrors.owner_email}</p>
                )}
              </div>
              <div className="space-y-1">
                <Input
                  label="اسم المالك *"
                  placeholder="محمد أحمد (حرفين على الأقل)"
                  value={createFormData.owner_name}
                  onChange={(e) =>
                    setCreateFormData({ ...createFormData, owner_name: e.target.value })
                  }
                  onBlur={() => handleFieldBlur('owner_name')}
                  className={touched.owner_name && formErrors.owner_name ? 'border-destructive focus:ring-destructive' : ''}
                />
                {touched.owner_name && formErrors.owner_name && (
                  <p className="text-xs text-destructive">{formErrors.owner_name}</p>
                )}
              </div>
            </div>

            {/* Password field - optional */}
            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-1">
                <Input
                  label="كلمة مرور المالك (اختياري)"
                  type="password"
                  placeholder="6 أحرف على الأقل"
                  value={createFormData.owner_password}
                  onChange={(e) =>
                    setCreateFormData({ ...createFormData, owner_password: e.target.value })
                  }
                  onBlur={() => handleFieldBlur('owner_password')}
                  className={touched.owner_password && formErrors.owner_password ? 'border-destructive focus:ring-destructive' : ''}
                />
                {touched.owner_password && formErrors.owner_password && (
                  <p className="text-xs text-destructive">{formErrors.owner_password}</p>
                )}
                <p className="text-xs text-muted-foreground">
                  إذا لم تدخل كلمة مرور، سيتم إرسال رابط إعادة تعيين كلمة المرور للبريد الإلكتروني
                </p>
              </div>
            </div>

            <div className="grid gap-4 md:grid-cols-3">
              {tierLoadingError ? (
                <div className="md:col-span-3">
                  <div className="rounded-lg border border-destructive/50 bg-destructive/10 p-4">
                    <p className="text-sm text-destructive mb-2">فشل في تحميل فئات الاشتراك</p>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setTierLoadingError(false)
                        fetch('/api/admin/ai-settings/subscription-tiers/manage')
                          .then(res => {
                            if (res.status === 403) {
                              setTierLoadingError(true)
                              toast({
                                title: 'خطأ في الصلاحيات',
                                description: 'ليس لديك صلاحية لعرض قائمة الاشتراكات. يرجى التواصل مع مدير النظام.',
                                variant: 'destructive',
                              })
                              return { tiers: [] }
                            }
                            if (!res.ok) {
                              setTierLoadingError(true)
                              toast({
                                title: 'خطأ في تحميل الاشتراكات',
                                description: 'فشل في تحميل قائمة الاشتراكات. يرجى المحاولة مرة أخرى.',
                                variant: 'destructive',
                              })
                              return { tiers: [] }
                            }
                            return res.json()
                          })
                          .then(data => {
                            const tiers = (data.tiers || []).filter((t: TierMeta) => t.isActive)
                            setTierList(tiers)
                            const defaultTier = tiers.find((t: TierMeta) => t.isDefault) || tiers[0]
                            if (defaultTier) {
                              setCreateFormData(prev => ({ ...prev, subscription_tier: defaultTier.tier }))
                            }
                          })
                          .catch(() => {
                            setTierLoadingError(true)
                            toast({
                              title: 'خطأ في الاتصال',
                              description: 'فشل في الاتصال بالخادم. يرجى التحقق من اتصالك بالإنترنت.',
                              variant: 'destructive',
                            })
                          })
                      }}
                    >
                      <RefreshCw className="h-4 w-4 ms-1" />
                      إعادة المحاولة
                    </Button>
                  </div>
                </div>
              ) : tierList.length === 0 ? (
                <div className="md:col-span-3">
                  <div className="rounded-lg border border-dashed p-4 text-center">
                    <p className="text-sm text-muted-foreground">جاري تحميل فئات الاشتراك...</p>
                  </div>
                </div>
              ) : (
                <SelectField
                  label="فئة الاشتراك"
                  value={createFormData.subscription_tier}
                  onValueChange={(value) =>
                    setCreateFormData({ ...createFormData, subscription_tier: value })
                  }
                >
                  {tierList.map(t => (
                    <SelectItem key={t.tier} value={t.tier}>{t.displayNameAr}</SelectItem>
                  ))}
                </SelectField>
              )}

              <Input
                label="حجم الشركة (اختياري)"
                placeholder="50-200"
                value={createFormData.company_size}
                onChange={(e) =>
                  setCreateFormData({ ...createFormData, company_size: e.target.value })
                }
              />

              <Input
                label="المجال (اختياري)"
                placeholder="التكنولوجيا"
                value={createFormData.industry}
                onChange={(e) =>
                  setCreateFormData({ ...createFormData, industry: e.target.value })
                }
              />
            </div>

            <div className="rounded-xl border border-border bg-muted/30 p-4">
              <TemplateSelector
                value={createFormData.template_id}
                onChange={(templateId) =>
                  setCreateFormData({ ...createFormData, template_id: templateId })
                }
              />
            </div>
          </div>

          <ModalFooter>
            <Button
              variant="outline"
              onClick={() => {
                setCreateModalOpen(false)
                setCreateFormData({
                  name: '',
                  subdomain: '',
                  owner_email: '',
                  owner_name: '',
                  owner_password: '',
                  subscription_tier: 'pro',
                  company_size: '',
                  industry: '',
                  template_id: undefined,
                })
                setFormErrors({})
                setTouched({})
              }}
            >
              <X className="h-4 w-4" />
              إلغاء
            </Button>
            <Button onClick={handleCreate} disabled={isCreating}>
              {isCreating ? (
                <div className="me-2 h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" />
              ) : (
                <Save className="me-2 h-4 w-4" />
              )}
              {isCreating ? 'جاري الإنشاء...' : 'إنشاء المستأجر'}
            </Button>
          </ModalFooter>
        </ModalContent>
      </Modal>
    </>
  )
}
