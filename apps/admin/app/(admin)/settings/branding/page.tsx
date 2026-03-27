"use client"

import { useState, useEffect, useCallback } from "react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Switch } from "@/components/ui/switch"
import { Loader2, Save, Palette, Type, Image, Globe, RotateCcw, Check } from "lucide-react"
import { useToast } from "@/app/providers"
import { useBranding } from "@/lib/branding/branding-context"
import { useAdminPermissions } from "@/lib/hooks/use-admin-permissions"
import type { PlatformBranding } from "@/lib/branding/branding-types"
import { PLATFORM_BRANDING_DEFAULTS } from "@/lib/branding/branding-types"

const COLOR_PRESETS = [
  { name: 'اينوفا (افتراضي)', primary: '#7038BE', secondary: '#42C4BE', accent: '#4F5BD5', gradientFrom: '#7038BE', gradientTo: '#42C4BE' },
  { name: 'أزرق كلاسيكي', primary: '#3B82F6', secondary: '#1E40AF', accent: '#F59E0B', gradientFrom: '#3B82F6', gradientTo: '#1E40AF' },
  { name: 'أخضر طبيعي', primary: '#22C55E', secondary: '#16A34A', accent: '#F59E0B', gradientFrom: '#22C55E', gradientTo: '#0EA5E9' },
  { name: 'بنفسجي ملكي', primary: '#8B5CF6', secondary: '#7C3AED', accent: '#F59E0B', gradientFrom: '#8B5CF6', gradientTo: '#EC4899' },
  { name: 'برتقالي دافئ', primary: '#F97316', secondary: '#EA580C', accent: '#3B82F6', gradientFrom: '#F97316', gradientTo: '#EF4444' },
  { name: 'رمادي عصري', primary: '#64748B', secondary: '#475569', accent: '#3B82F6', gradientFrom: '#64748B', gradientTo: '#1E293B' },
]

const FONT_OPTIONS = [
  { value: 'Readex Pro', label: 'Readex Pro', preview: 'أب Aa' },
  { value: 'Cairo', label: 'Cairo', preview: 'أب ت' },
  { value: 'Tajawal', label: 'Tajawal', preview: 'أب ت' },
  { value: 'Almarai', label: 'Almarai', preview: 'أب ت' },
  { value: 'Inter', label: 'Inter', preview: 'Aa Bb' },
  { value: 'Poppins', label: 'Poppins', preview: 'Aa Bb' },
]

export default function BrandingSettingsPage() {
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [formData, setFormData] = useState<Partial<PlatformBranding>>({})
  const [hasChanges, setHasChanges] = useState(false)

  const { branding, refetch } = useBranding()
  const { showToast } = useToast()
  const { hasPermission } = useAdminPermissions()
  const canEdit = hasPermission('settings.edit' as never)

  // Load current branding data
  useEffect(() => {
    setFormData({ ...branding })
    setLoading(false)
  }, [branding])

  const updateField = useCallback(<K extends keyof PlatformBranding>(field: K, value: PlatformBranding[K]) => {
    setFormData(prev => ({ ...prev, [field]: value }))
    setHasChanges(true)
  }, [])

  const handleSave = async () => {
    setSaving(true)
    try {
      const res = await fetch('/api/admin/branding', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(formData),
      })

      if (!res.ok) {
        const err = await res.json()
        throw new Error(err.error || 'فشل في حفظ الإعدادات')
      }

      await refetch()
      setHasChanges(false)
      showToast('تم حفظ إعدادات الهوية البصرية بنجاح', 'success')
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'حدث خطأ أثناء الحفظ', 'error')
    } finally {
      setSaving(false)
    }
  }

  const handleReset = () => {
    if (!confirm('هل أنت متأكد من إعادة تعيين جميع الإعدادات إلى القيم الافتراضية؟')) return
    setFormData({
      ...formData,
      ...PLATFORM_BRANDING_DEFAULTS,
      id: formData.id,
    })
    setHasChanges(true)
  }

  const applyColorPreset = (preset: typeof COLOR_PRESETS[0]) => {
    setFormData(prev => ({
      ...prev,
      color_primary: preset.primary,
      color_secondary: preset.secondary,
      color_accent: preset.accent,
      color_gradient_from: preset.gradientFrom,
      color_gradient_to: preset.gradientTo,
    }))
    setHasChanges(true)
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    )
  }

  return (
    <div className="space-y-6" dir="rtl">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">الهوية البصرية</h1>
          <p className="text-muted-foreground">تخصيص مظهر المنصة وهويتها عبر جميع الصفحات</p>
        </div>
        <div className="flex items-center gap-3">
          {canEdit && (
            <Button variant="outline" onClick={handleReset} disabled={saving}>
              <RotateCcw className="h-4 w-4 ml-2" />
              إعادة تعيين
            </Button>
          )}
          <Button onClick={handleSave} disabled={saving || !hasChanges || !canEdit}>
            {saving ? <Loader2 className="h-4 w-4 ml-2 animate-spin" /> : <Save className="h-4 w-4 ml-2" />}
            حفظ التغييرات
          </Button>
        </div>
      </div>

      {hasChanges && (
        <div className="bg-yellow-50 dark:bg-yellow-900/20 border border-yellow-200 dark:border-yellow-800 rounded-lg p-3 text-sm text-yellow-800 dark:text-yellow-200">
          لديك تغييرات غير محفوظة. اضغط &quot;حفظ التغييرات&quot; لتطبيقها.
        </div>
      )}

      <Tabs defaultValue="identity" className="w-full">
        <TabsList className="grid w-full grid-cols-5">
          <TabsTrigger value="identity" className="flex items-center gap-2">
            <Globe className="h-4 w-4" />
            الهوية
          </TabsTrigger>
          <TabsTrigger value="colors" className="flex items-center gap-2">
            <Palette className="h-4 w-4" />
            الألوان
          </TabsTrigger>
          <TabsTrigger value="typography" className="flex items-center gap-2">
            <Type className="h-4 w-4" />
            الخطوط
          </TabsTrigger>
          <TabsTrigger value="language" className="flex items-center gap-2">
            <Globe className="h-4 w-4" />
            اللغة
          </TabsTrigger>
          <TabsTrigger value="logos" className="flex items-center gap-2">
            <Image className="h-4 w-4" />
            الشعارات
          </TabsTrigger>
        </TabsList>

        {/* ═══════ Identity Tab ═══════ */}
        <TabsContent value="identity" className="space-y-6 mt-6">
          <Card>
            <CardHeader>
              <CardTitle>اسم المنصة</CardTitle>
              <CardDescription>الاسم الذي يظهر في الشريط الجانبي وصفحات تسجيل الدخول والتذييل</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>اسم المنصة (عربي)</Label>
                  <Input
                    value={formData.platform_name || ''}
                    onChange={e => updateField('platform_name', e.target.value)}
                    placeholder="منصة اينوفا"
                  />
                </div>
                <div className="space-y-2">
                  <Label>اسم المنصة (إنجليزي)</Label>
                  <Input
                    value={formData.platform_name_en || ''}
                    onChange={e => updateField('platform_name_en', e.target.value)}
                    placeholder="Enova Platform"
                    dir="ltr"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>الشعار النصي (عربي)</Label>
                  <Input
                    value={formData.tagline || ''}
                    onChange={e => updateField('tagline', e.target.value)}
                    placeholder="الادارة الذكية"
                  />
                </div>
                <div className="space-y-2">
                  <Label>الشعار النصي (إنجليزي)</Label>
                  <Input
                    value={formData.tagline_en || ''}
                    onChange={e => updateField('tagline_en', e.target.value)}
                    placeholder="Smart Management"
                    dir="ltr"
                  />
                </div>
              </div>
              <div className="space-y-2">
                <Label>وصف المنصة</Label>
                <Textarea
                  value={formData.platform_description || ''}
                  onChange={e => updateField('platform_description', e.target.value)}
                  placeholder="وصف مختصر يظهر في التذييل وصفحة البداية"
                  rows={3}
                />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>التذييل والقانونية</CardTitle>
              <CardDescription>نصوص حقوق النشر وروابط السياسات</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label>نص حقوق النشر</Label>
                <Input
                  value={formData.copyright_text || ''}
                  onChange={e => updateField('copyright_text', e.target.value)}
                  placeholder="© 2026 منصة اينوفا. جميع الحقوق محفوظة."
                />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>نص &quot;مُشغل بواسطة&quot; (عربي)</Label>
                  <Input
                    value={formData.powered_by_text || ''}
                    onChange={e => updateField('powered_by_text', e.target.value)}
                    placeholder="مُشغل بواسطة منصة اينوفا"
                  />
                </div>
                <div className="space-y-2">
                  <Label>نص &quot;Powered by&quot; (إنجليزي)</Label>
                  <Input
                    value={formData.powered_by_text_en || ''}
                    onChange={e => updateField('powered_by_text_en', e.target.value)}
                    placeholder="Powered by Enova Platform"
                    dir="ltr"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>رابط سياسة الخصوصية</Label>
                  <Input
                    value={formData.privacy_policy_url || ''}
                    onChange={e => updateField('privacy_policy_url', e.target.value)}
                    placeholder="https://..."
                    dir="ltr"
                  />
                </div>
                <div className="space-y-2">
                  <Label>رابط شروط الخدمة</Label>
                  <Input
                    value={formData.terms_of_service_url || ''}
                    onChange={e => updateField('terms_of_service_url', e.target.value)}
                    placeholder="https://..."
                    dir="ltr"
                  />
                </div>
              </div>
              <div className="flex items-center justify-between rounded-lg border p-4">
                <div className="space-y-0.5">
                  <Label>إظهار &quot;مُشغل بواسطة&quot;</Label>
                  <p className="text-xs text-muted-foreground">عرض نص &quot;مُشغل بواسطة&quot; في تذييل صفحات تسجيل الدخول</p>
                </div>
                <Switch
                  checked={formData.show_powered_by ?? true}
                  onCheckedChange={checked => updateField('show_powered_by', checked)}
                />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>إعدادات PWA</CardTitle>
              <CardDescription>إعدادات تطبيق الويب التقدمي</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>لون المتصفح (Theme Color)</Label>
                  <div className="flex gap-2">
                    <Input
                      type="color"
                      value={formData.pwa_theme_color || '#3B82F6'}
                      onChange={e => updateField('pwa_theme_color', e.target.value)}
                      className="h-10 w-20"
                    />
                    <Input
                      value={formData.pwa_theme_color || ''}
                      onChange={e => updateField('pwa_theme_color', e.target.value)}
                      placeholder="#3B82F6"
                      dir="ltr"
                    />
                  </div>
                </div>
                <div className="space-y-2">
                  <Label>لاحقة عنوان الصفحة</Label>
                  <Input
                    value={formData.meta_title_suffix || ''}
                    onChange={e => updateField('meta_title_suffix', e.target.value)}
                    placeholder="| منصة اينوفا"
                  />
                </div>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* ═══════ Colors Tab ═══════ */}
        <TabsContent value="colors" className="space-y-6 mt-6">
          <Card>
            <CardHeader>
              <CardTitle>قوالب ألوان جاهزة</CardTitle>
              <CardDescription>اختر قالب ألوان جاهز أو خصص ألوانك يدوياً</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                {COLOR_PRESETS.map(preset => {
                  const isSelected = formData.color_primary === preset.primary && formData.color_secondary === preset.secondary
                  return (
                    <button
                      key={preset.name}
                      type="button"
                      onClick={() => applyColorPreset(preset)}
                      className={`relative p-4 rounded-lg border-2 transition-all text-right hover:scale-105 ${
                        isSelected ? 'border-primary ring-2 ring-primary/20' : 'border-gray-200 dark:border-gray-700 hover:border-gray-300'
                      }`}
                    >
                      {isSelected && (
                        <div className="absolute top-2 left-2 w-5 h-5 bg-primary rounded-full flex items-center justify-center">
                          <Check className="h-3 w-3 text-white" />
                        </div>
                      )}
                      <div className="flex gap-1 mb-2 justify-center">
                        <div className="w-6 h-6 rounded-full" style={{ backgroundColor: preset.primary }} />
                        <div className="w-6 h-6 rounded-full" style={{ backgroundColor: preset.secondary }} />
                        <div className="w-6 h-6 rounded-full" style={{ backgroundColor: preset.accent }} />
                      </div>
                      <span className="text-xs font-medium text-center block">{preset.name}</span>
                      <div className="mt-2 h-2 rounded-full" style={{ background: `linear-gradient(135deg, ${preset.gradientFrom}, ${preset.gradientTo})` }} />
                    </button>
                  )
                })}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>تخصيص الألوان</CardTitle>
              <CardDescription>عدّل الألوان يدوياً</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-2 gap-4">
                {[
                  { field: 'color_primary' as const, label: 'اللون الأساسي', fallback: '#3B82F6' },
                  { field: 'color_secondary' as const, label: 'اللون الثانوي', fallback: '#1E40AF' },
                  { field: 'color_accent' as const, label: 'لون التمييز', fallback: '#F59E0B' },
                  { field: 'color_primary_foreground' as const, label: 'لون النص على الأساسي', fallback: '#FFFFFF' },
                  { field: 'color_gradient_from' as const, label: 'بداية التدرج', fallback: '#667eea' },
                  { field: 'color_gradient_to' as const, label: 'نهاية التدرج', fallback: '#764ba2' },
                ].map(({ field, label, fallback }) => (
                  <div key={field} className="space-y-2">
                    <Label>{label}</Label>
                    <div className="flex gap-2">
                      <Input
                        type="color"
                        value={(formData[field] as string) || fallback}
                        onChange={e => updateField(field, e.target.value)}
                        className="h-10 w-20"
                      />
                      <Input
                        value={(formData[field] as string) || ''}
                        onChange={e => updateField(field, e.target.value)}
                        placeholder={fallback}
                        dir="ltr"
                      />
                    </div>
                  </div>
                ))}
              </div>

              {/* Color Preview */}
              <div className="mt-6 p-4 rounded-lg border">
                <p className="text-sm font-medium mb-3">معاينة الألوان</p>
                <div className="flex items-center gap-4 mb-3">
                  <div className="px-4 py-2 rounded-lg text-white font-medium" style={{ backgroundColor: formData.color_primary || '#3B82F6' }}>
                    زر أساسي
                  </div>
                  <div className="px-4 py-2 rounded-lg text-white font-medium" style={{ backgroundColor: formData.color_secondary || '#1E40AF' }}>
                    زر ثانوي
                  </div>
                  <div className="px-4 py-2 rounded-lg text-white font-medium" style={{ backgroundColor: formData.color_accent || '#F59E0B' }}>
                    تمييز
                  </div>
                </div>
                <div className="h-8 rounded-lg" style={{ background: `linear-gradient(135deg, ${formData.color_gradient_from || '#667eea'}, ${formData.color_gradient_to || '#764ba2'})` }} />
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* ═══════ Typography Tab ═══════ */}
        <TabsContent value="typography" className="space-y-6 mt-6">
          <Card>
            <CardHeader>
              <CardTitle>خط العناوين</CardTitle>
              <CardDescription>الخط المستخدم في العناوين الرئيسية</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                {FONT_OPTIONS.map(font => {
                  const isSelected = formData.font_heading === font.value
                  return (
                    <button
                      key={font.value}
                      type="button"
                      onClick={() => updateField('font_heading', font.value)}
                      className={`p-4 rounded-lg border-2 transition-all text-center ${
                        isSelected ? 'border-primary ring-2 ring-primary/20' : 'border-gray-200 dark:border-gray-700 hover:border-gray-300'
                      }`}
                      style={{ fontFamily: font.value }}
                    >
                      <div className="text-2xl mb-1">{font.preview}</div>
                      <div className="text-xs text-muted-foreground">{font.label}</div>
                    </button>
                  )
                })}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>خط النصوص</CardTitle>
              <CardDescription>الخط المستخدم في النصوص العادية</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                {FONT_OPTIONS.map(font => {
                  const isSelected = formData.font_body === font.value
                  return (
                    <button
                      key={font.value}
                      type="button"
                      onClick={() => updateField('font_body', font.value)}
                      className={`p-4 rounded-lg border-2 transition-all text-center ${
                        isSelected ? 'border-primary ring-2 ring-primary/20' : 'border-gray-200 dark:border-gray-700 hover:border-gray-300'
                      }`}
                      style={{ fontFamily: font.value }}
                    >
                      <div className="text-2xl mb-1">{font.preview}</div>
                      <div className="text-xs text-muted-foreground">{font.label}</div>
                    </button>
                  )
                })}
              </div>

              {/* Font Preview */}
              <div className="mt-6 p-4 rounded-lg border" style={{ fontFamily: formData.font_body || 'Readex Pro' }}>
                <p className="text-2xl font-bold mb-2" style={{ fontFamily: formData.font_heading || 'Readex Pro', color: formData.color_primary || '#3B82F6' }}>
                  مرحباً بكم في {formData.platform_name || 'منصة اينوفا'}
                </p>
                <p className="text-lg mb-2" style={{ color: formData.color_secondary || '#1E40AF' }}>
                  {formData.tagline || 'الادارة الذكية'}
                </p>
                <p className="text-sm text-muted-foreground">
                  هذا نص تجريبي لمعاينة الخطوط المختارة. This is sample text to preview selected fonts.
                </p>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* ═══════ Logos Tab ═══════ */}
        <TabsContent value="logos" className="space-y-6 mt-6">
          <Card>
            <CardHeader>
              <CardTitle>الشعارات</CardTitle>
              <CardDescription>شعارات المنصة للوضع الفاتح والداكن</CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              <div className="grid grid-cols-2 gap-6">
                <div className="space-y-3">
                  <Label>شعار الوضع الفاتح</Label>
                  <Input
                    value={formData.logo_light_url || ''}
                    onChange={e => updateField('logo_light_url', e.target.value)}
                    placeholder="/branding/logo-gradient-d.svg"
                    dir="ltr"
                  />
                  {formData.logo_light_url && (
                    <div className="p-4 bg-white border rounded-lg flex items-center justify-center">
                      <img src={formData.logo_light_url} alt="Light logo preview" className="h-16 object-contain" />
                    </div>
                  )}
                </div>
                <div className="space-y-3">
                  <Label>شعار الوضع الداكن</Label>
                  <Input
                    value={formData.logo_dark_url || ''}
                    onChange={e => updateField('logo_dark_url', e.target.value)}
                    placeholder="/branding/logo-gradient-w.svg"
                    dir="ltr"
                  />
                  {formData.logo_dark_url && (
                    <div className="p-4 bg-gray-900 border rounded-lg flex items-center justify-center">
                      <img src={formData.logo_dark_url} alt="Dark logo preview" className="h-16 object-contain" />
                    </div>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-6">
                <div className="space-y-3">
                  <Label>أيقونة مصغرة (اختياري)</Label>
                  <Input
                    value={formData.logo_icon_url || ''}
                    onChange={e => updateField('logo_icon_url', e.target.value)}
                    placeholder="أيقونة للشريط الجانبي المطوي"
                    dir="ltr"
                  />
                </div>
                <div className="space-y-3">
                  <Label>أيقونة المتصفح (Favicon)</Label>
                  <Input
                    value={formData.favicon_url || ''}
                    onChange={e => updateField('favicon_url', e.target.value)}
                    placeholder="/favicon.ico"
                    dir="ltr"
                  />
                </div>
              </div>

              <div className="space-y-3">
                <Label>شعار البريد الإلكتروني (اختياري)</Label>
                <Input
                  value={formData.email_logo_url || ''}
                  onChange={e => updateField('email_logo_url', e.target.value)}
                  placeholder="رابط الشعار لرأس البريد الإلكتروني"
                  dir="ltr"
                />
              </div>
            </CardContent>
          </Card>

          {/* Sidebar Preview */}
          <Card>
            <CardHeader>
              <CardTitle>معاينة الشريط الجانبي</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="bg-card border rounded-lg p-4 max-w-[260px]">
                <div className="flex items-center gap-3 mb-4">
                  {formData.logo_light_url ? (
                    <img src={formData.logo_light_url} alt="" className="h-12 w-12 object-contain dark:hidden block" />
                  ) : (
                    <div className="h-12 w-12 rounded-lg bg-primary/10 flex items-center justify-center text-primary font-bold">م</div>
                  )}
                  <div>
                    <p className="font-bold text-lg leading-tight">{formData.platform_name || 'منصة اينوفا'}</p>
                    <p className="text-sm text-muted-foreground">{formData.tagline || 'الادارة الذكية'}</p>
                  </div>
                </div>
                <div className="space-y-1">
                  {['لوحة التحكم', 'المستأجرين', 'المستخدمين'].map((item, i) => (
                    <div key={item} className={`px-3 py-2 rounded-xl text-sm ${i === 0 ? 'text-white font-medium' : 'text-muted-foreground'}`}
                      style={i === 0 ? { backgroundColor: formData.color_primary || '#3B82F6' } : {}}>
                      {item}
                    </div>
                  ))}
                </div>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* ═══════ Language Tab ═══════ */}
        <TabsContent value="language" className="space-y-6 mt-6">
          <Card>
            <CardHeader>
              <CardTitle>إعدادات اللغة والاتجاه</CardTitle>
              <CardDescription>تحكم في اتجاه النصوص واللغة الافتراضية للمنصة</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>اللغة الافتراضية</Label>
                  <select
                    value={formData.default_language || 'ar'}
                    onChange={e => updateField('default_language', e.target.value as 'ar' | 'en')}
                    className="w-full p-2 border rounded-md bg-background"
                  >
                    <option value="ar">العربية</option>
                    <option value="en">English</option>
                  </select>
                </div>
                <div className="space-y-2">
                  <Label>اتجاه النصوص</Label>
                  <select
                    value={formData.default_direction || 'rtl'}
                    onChange={e => updateField('default_direction', e.target.value as 'ltr' | 'rtl')}
                    className="w-full p-2 border rounded-md bg-background"
                  >
                    <option value="rtl">من اليمين إلى اليسار (RTL)</option>
                    <option value="ltr">من اليسار إلى اليمين (LTR)</option>
                  </select>
                </div>
              </div>
              <div className="flex items-center justify-between rounded-lg border p-4">
                <div className="space-y-0.5">
                  <Label>الكشف التلقائي عن الاتجاه</Label>
                  <p className="text-xs text-muted-foreground">تحديد اتجاه النص تلقائياً بناءً على لغة المتصفح</p>
                </div>
                <Switch
                  checked={formData.auto_detect_direction ?? true}
                  onCheckedChange={checked => updateField('auto_detect_direction', checked)}
                />
              </div>
              <div className="bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800 rounded-lg p-4">
                <h4 className="font-medium text-blue-800 dark:text-blue-200 mb-2">معلومات:</h4>
                <ul className="text-sm text-blue-700 dark:text-blue-300 space-y-1">
                  <li>• العربية تستخدم اتجاه RTL (من اليمين لليسار)</li>
                  <li>• الإنجليزية تستخدم اتجاه LTR (من اليسار لليمين)</li>
                  <li>• يمكن تفعيل الكشف التلقائي لتحديد الاتجاه بناءً على لغة المتصفح</li>
                  <li>• التغييرات تطبق فوراً على جميع صفحات المنصة</li>
                </ul>
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  )
}
