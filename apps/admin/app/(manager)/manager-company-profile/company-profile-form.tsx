'use client'

import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Save, X, Plus, Trash2, Building2, MapPin, Link as LinkIcon, Phone } from 'lucide-react'
import { RichTextEditor } from '@/components/ui/rich-text-editor'
import { useTenant } from '@/lib/tenant-context'
import { toast } from '@/components/ui/use-toast'

// الأنواع
interface Location {
  id: string
  branch_name: string
  address: string
  is_hq: boolean
}

interface SocialLink {
  id: string
  platform: string
  url: string
}

interface ContactNumber {
  id: string
  label: string
  number: string
}

export function CompanyProfileForm() {
  const router = useRouter()
  const { tenant } = useTenant()

  const [isLoading, setIsLoading] = useState(false)
  const [isFetching, setIsFetching] = useState(true)

  // الحقول
  const [description, setDescription] = useState('')
  const [industry, setIndustry] = useState('')
  const [websiteUrl, setWebsiteUrl] = useState('')
  const [locations, setLocations] = useState<Location[]>([])
  const [socialLinks, setSocialLinks] = useState<SocialLink[]>([])
  const [contactNumbers, setContactNumbers] = useState<ContactNumber[]>([])

  // الجلب الأولي للبيانات (يجب تعديل الجدول / المخطط حسب إعدادات الـ RLS لديك)
  useEffect(() => {
    const fetchProfile = async () => {
      setIsFetching(true)
      try {
        const response = await fetch('/api/manager/company-profile')
        
        if (response.ok) {
          const json = await response.json()
          if (json.data) {
            const data = json.data
            setDescription(data.description || '')
            setIndustry(data.industry || '')
            setWebsiteUrl(data.website_url || '')
            
            setLocations(data.locations?.map((loc: any) => ({ ...loc, id: crypto.randomUUID() })) || [])
            setSocialLinks(data.social_links?.map((link: any) => ({ ...link, id: crypto.randomUUID() })) || [])
            setContactNumbers(data.contact_numbers?.map((con: any) => ({ ...con, id: crypto.randomUUID() })) || [])
          }
        }
      } catch (err) {
        console.error('Error fetching company profile:', err)
      } finally {
        setIsFetching(false)
      }
    }

    fetchProfile()
  }, [])

  const handleSubmit = async () => {
    setIsLoading(true)
    try {
      const cleanLocations = locations.map(({ id, ...rest }) => rest)
      const cleanSocialLinks = socialLinks.map(({ id, ...rest }) => rest)
      const cleanContactNumbers = contactNumbers.map(({ id, ...rest }) => rest)

      const payload = {
        description,
        industry,
        website_url: websiteUrl,
        locations: cleanLocations,
        social_links: cleanSocialLinks,
        contact_numbers: cleanContactNumbers,
      }

      const response = await fetch('/api/manager/company-profile', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })

      if (!response.ok) {
        const errorData = await response.json()
        throw new Error(errorData.error || 'Failed to save')
      }

      // نجاح
      alert('تم حفظ البيانات بنجاح')
      router.refresh()
    } catch (error) {
      console.error('Error saving company profile:', error)
      alert('حدث خطأ أثناء حفظ المعلومات')
    } finally {
      setIsLoading(false)
    }
  }

  // دوال الإضافة
  const addLocation = () => setLocations([...locations, { id: crypto.randomUUID(), branch_name: '', address: '', is_hq: false }])
  const addSocialLink = () => setSocialLinks([...socialLinks, { id: crypto.randomUUID(), platform: '', url: '' }])
  const addContactNumber = () => setContactNumbers([...contactNumbers, { id: crypto.randomUUID(), label: '', number: '' }])

  // دوال الحذف
  const removeLocation = (id: string) => setLocations(locations.filter(l => l.id !== id))
  const removeSocialLink = (id: string) => setSocialLinks(socialLinks.filter(s => s.id !== id))
  const removeContactNumber = (id: string) => setContactNumbers(contactNumbers.filter(c => c.id !== id))

  if (isFetching) {
    return <div className="animate-pulse space-y-6">
      <div className="h-40 bg-muted rounded-xl w-full" />
      <div className="h-40 bg-muted rounded-xl w-full" />
    </div>
  }

  return (
    <div className="space-y-6 pb-20">
      
      {/* شريط الإجراءات (Actions) العائم أو الثابت في الأعلى */}
      <div className="flex items-center gap-3 bg-card p-4 rounded-lg border shadow-sm sticky top-4 z-10">
        <Building2 className="w-5 h-5 text-primary" />
        <div className="flex-1">
          <h3 className="font-semibold">{tenant?.name || 'مؤسسة / شركة'}</h3>
          <p className="text-xs text-muted-foreground">تعديل الملف التعريفي والبيانات الأساسية</p>
        </div>
        <Button variant="outline" onClick={() => router.back()}>
          <X className="w-4 h-4 mr-2" />
          إلغاء
        </Button>
        <Button onClick={handleSubmit} disabled={isLoading}>
          {isLoading ? 'جاري الحفظ...' : (
            <>
              <Save className="w-4 h-4 mr-2" />
              حفظ التغييرات
            </>
          )}
        </Button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        
        {/* قسم الوصف (Rich Text) */}
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="text-lg flex flex-row items-center">
              <Building2 className="w-5 h-5 ml-2 text-muted-foreground" />
              نبذة ووصف الشركة
            </CardTitle>
            <CardDescription>
              سيتم استخدام هذا الوصف بواسطة الذكاء الاصطناعي لفهم خدمات الشركة وطبيعة عملها.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <RichTextEditor
              value={description}
              onChange={setDescription}
              placeholder="اكتب وصفاً مفصلاً للشركة هنا..."
            />
          </CardContent>
        </Card>

        {/* معلومات إضافية */}
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="text-lg">معلومات عامة</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>مجال العمل (Industry)</Label>
                <Input 
                  placeholder="مثال: تقنية المعلومات، تجارة التجزئة، مطعم.." 
                  value={industry}
                  onChange={(e) => setIndustry(e.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label>الموقع الإلكتروني (Website)</Label>
                <Input 
                  placeholder="https://example.com" 
                  type="url"
                  value={websiteUrl}
                  onChange={(e) => setWebsiteUrl(e.target.value)}
                />
              </div>
            </div>
          </CardContent>
        </Card>

        {/* فروع الشركة */}
        <Card className="lg:col-span-2">
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle className="text-lg flex items-center">
                <MapPin className="w-5 h-5 ml-2 text-muted-foreground" />
                عناوين وفروع الشركة
              </CardTitle>
              <CardDescription>قم بإضافة كافة مقرات الشركة والفروع</CardDescription>
            </div>
            <Button variant="outline" size="sm" onClick={addLocation}>
              <Plus className="w-4 h-4 mt-0.5 ml-1" /> إضافة فرع
            </Button>
          </CardHeader>
          <CardContent className="space-y-4">
            {locations.length === 0 && (
              <p className="text-sm text-muted-foreground text-center py-4">لم يتم إضافة أي فروع بعد.</p>
            )}
            {locations.map((loc, index) => (
              <div key={loc.id} className="flex flex-col md:flex-row gap-3 p-4 border rounded-lg bg-muted/20 relative group">
                <div className="flex-1 space-y-2">
                  <Label>اسم الفرع</Label>
                  <Input 
                    placeholder="مثال: الفرع الرئيسي، فرع الرياض..."
                    value={loc.branch_name}
                    onChange={(e) => {
                      const newArr = [...locations];
                      newArr[index].branch_name = e.target.value;
                      setLocations(newArr);
                    }}
                  />
                </div>
                <div className="flex-[2] space-y-2">
                  <Label>العنوان التفصيلي</Label>
                  <Input 
                    placeholder="الشارع، الحي، المدينة..."
                    value={loc.address}
                    onChange={(e) => {
                      const newArr = [...locations];
                      newArr[index].address = e.target.value;
                      setLocations(newArr);
                    }}
                  />
                </div>
                <div className="flex items-end pb-2">
                   <Button 
                    variant="ghost" 
                    size="icon" 
                    className="text-destructive hover:bg-destructive/10" 
                    onClick={() => removeLocation(loc.id)}
                  >
                    <Trash2 className="w-4 h-4" />
                  </Button>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>

        {/* روابط السوشيال ميديا */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle className="text-lg flex items-center">
                <LinkIcon className="w-5 h-5 ml-2 text-muted-foreground" />
                السوشيال ميديا
              </CardTitle>
            </div>
            <Button variant="outline" size="sm" onClick={addSocialLink}>
              <Plus className="w-4 h-4 mt-0.5 ml-1" /> إضافة رابط
            </Button>
          </CardHeader>
          <CardContent className="space-y-3">
             {socialLinks.length === 0 && (
              <p className="text-sm text-muted-foreground text-center py-4">لم يتم إضافة روابط بعد.</p>
            )}
            {socialLinks.map((link, index) => (
              <div key={link.id} className="flex items-center gap-2">
                <Input 
                  className="w-1/3" 
                  placeholder="المنصة (انستقرام..)" 
                  value={link.platform}
                  onChange={(e) => {
                    const newArr = [...socialLinks];
                    newArr[index].platform = e.target.value;
                    setSocialLinks(newArr);
                  }}
                />
                <Input 
                  className="flex-1" 
                  placeholder="https://..." 
                  type="url"
                  value={link.url}
                  onChange={(e) => {
                    const newArr = [...socialLinks];
                    newArr[index].url = e.target.value;
                    setSocialLinks(newArr);
                  }}
                />
                <Button 
                  variant="ghost" 
                  size="icon" 
                  className="text-destructive hover:bg-destructive/10 shrink-0" 
                  onClick={() => removeSocialLink(link.id)}
                >
                  <X className="w-4 h-4" />
                </Button>
              </div>
            ))}
          </CardContent>
        </Card>

        {/* أرقام التواصل */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle className="text-lg flex items-center">
                <Phone className="w-5 h-5 ml-2 text-muted-foreground" />
                أرقام التواصل
              </CardTitle>
            </div>
            <Button variant="outline" size="sm" onClick={addContactNumber}>
              <Plus className="w-4 h-4 mt-0.5 ml-1" /> إضافة رقم
            </Button>
          </CardHeader>
          <CardContent className="space-y-3">
             {contactNumbers.length === 0 && (
              <p className="text-sm text-muted-foreground text-center py-4">لم يتم إضافة أرقام بعد.</p>
            )}
            {contactNumbers.map((contact, index) => (
              <div key={contact.id} className="flex items-center gap-2">
                <Input 
                  className="w-1/3" 
                  placeholder="الجهة (الإدارة..)" 
                  value={contact.label}
                  onChange={(e) => {
                    const newArr = [...contactNumbers];
                    newArr[index].label = e.target.value;
                    setContactNumbers(newArr);
                  }}
                />
                <Input 
                  className="flex-1" 
                  placeholder="رقم الهاتف..." 
                  type="tel"
                  dir="ltr"
                  value={contact.number}
                  onChange={(e) => {
                    const newArr = [...contactNumbers];
                    newArr[index].number = e.target.value;
                    setContactNumbers(newArr);
                  }}
                />
                <Button 
                  variant="ghost" 
                  size="icon" 
                  className="text-destructive hover:bg-destructive/10 shrink-0" 
                  onClick={() => removeContactNumber(contact.id)}
                >
                  <X className="w-4 h-4" />
                </Button>
              </div>
            ))}
          </CardContent>
        </Card>

      </div>
    </div>
  )
}
