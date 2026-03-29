'use client'

import Image from 'next/image'
import { useRouter } from 'next/navigation'
import { 
  Mail, 
  Globe, 
  Code2, 
  Sparkles, 
  Shield, 
  Building2,
  // Settings,
  // Users,
  // FileText,
  // BarChart3
} from 'lucide-react'

import { Badge } from '@/components/ui/badge'
import { useBranding } from '@/lib/branding/branding-context'

export function DashboardContent() {
  const router = useRouter()
  const { branding, isLoaded } = useBranding()

  const quickLinks = [
    { label: 'إدارة المستأجرين', href: '/tenants', icon: Building2, description: 'عرض وإدارة جميع المستأجرين' },
  //   { label: 'إدارة المستخدمين', href: '/global-users', icon: Users, description: 'إدارة المستخدمين عبر النظام' },
  //   { label: 'القوالب', href: '/templates', icon: FileText, description: 'قوالب الصناعات والإعدادات' },
  //   { label: 'التحليلات', href: '/analytics', icon: BarChart3, description: 'تقارير وإحصائيات النظام' },
  //   { label: 'الهوية البصرية', href: '/settings/branding', icon: Sparkles, description: 'تخصيص مظهر المنصة' },
  //   { label: 'إعدادات الذكاء الاصطناعي', href: '/settings/ai-settings', icon: Settings, description: 'إدارة إعدادات AI' },
  ]

  if (!isLoaded) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
      </div>
    )
  }

  return (
    <div className="space-y-8">
      {/* Welcome Hero Section */}
      <section className="relative overflow-hidden rounded-3xl border border-border bg-gradient-to-br from-primary/5 via-background to-secondary/5 p-8 lg:p-12">
        {/* Background Pattern */}
        <div className="absolute inset-0 opacity-5">
          <div className="absolute inset-0" style={{
            backgroundImage: `radial-gradient(circle at 1px 1px, currentColor 1px, transparent 0)`,
            backgroundSize: '40px 40px'
          }} />
        </div>

        <div className="relative flex flex-col items-center text-center">
          {/* Logo */}
          <div className="mb-6 relative">
            <div className="absolute -inset-4 rounded-full bg-gradient-to-r from-primary/20 to-secondary/20 blur-xl" />
            <Image
              src={branding.logo_light_url || '/branding/logo-gradient-d.svg'}
              alt={branding.platform_name}
              width={120}
              height={120}
              className="relative block dark:hidden h-28 w-28 object-contain"
              priority
            />
            <Image
              src={branding.logo_dark_url || '/branding/logo-gradient-w.svg'}
              alt={branding.platform_name}
              width={120}
              height={120}
              className="relative hidden dark:block h-28 w-28 object-contain"
              priority
            />
          </div>

          {/* Platform Name & Tagline */}
          <h1 className="text-4xl lg:text-5xl font-bold bg-gradient-to-r from-primary to-secondary bg-clip-text text-transparent mb-3">
            {branding.platform_name}
          </h1>
          <p className="text-xl text-muted-foreground mb-2">
            {branding.tagline}
          </p>
          <p className="text-sm text-muted-foreground/70 mb-6">
            {branding.platform_name_en} — {branding.tagline_en}
          </p>

          {/* Trust Badges */}
          <div className="flex flex-wrap justify-center gap-2 mb-6">
            {branding.landing_trust_badges.map((badge, index) => (
              <Badge key={index} variant="outline" className="bg-background/50 backdrop-blur-sm">
                <Sparkles className="h-3 w-3 mr-1 text-primary" />
                {badge}
              </Badge>
            ))}
          </div>

          {/* Description */}
          {branding.platform_description && (
            <p className="max-w-2xl text-muted-foreground leading-relaxed">
              {branding.platform_description}
            </p>
          )}
        </div>
      </section>

      {/* Quick Links Grid */}
      <section>
        <h2 className="text-lg font-semibold mb-4">الوصول السريع</h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {quickLinks.map((link) => (
            <button
              key={link.href}
              onClick={() => router.push(link.href)}
              className="group relative overflow-hidden rounded-2xl border border-border bg-card p-6 text-right transition-all hover:border-primary/50 hover:shadow-card-soft hover:shadow-primary/5"
            >
              <div className="absolute top-0 right-0 -mt-4 -mr-4 h-24 w-24 rounded-full bg-gradient-to-br from-primary/10 to-transparent transition-transform group-hover:scale-150" />
              <div className="relative">
                <div className="mb-3 inline-flex rounded-xl bg-primary/10 p-3 text-primary">
                  <link.icon className="h-6 w-6" />
                </div>
                <h3 className="font-semibold mb-1">{link.label}</h3>
                <p className="text-sm text-muted-foreground">{link.description}</p>
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* Platform Info Cards */}
      <section className="grid gap-6 lg:grid-cols-2">
        {/* About Card */}
        <div className="rounded-2xl border border-border bg-card p-6">
          <div className="flex items-center gap-3 mb-4">
            <div className="rounded-xl bg-secondary/10 p-2.5 text-secondary">
              <Globe className="h-5 w-5" />
            </div>
            <h3 className="text-lg font-semibold">عن المنصة</h3>
          </div>
          <div className="space-y-3 text-sm text-muted-foreground">
            <p>{branding.landing_about_content}</p>
            {branding.landing_about_content_secondary && (
              <p className="text-xs">{branding.landing_about_content_secondary}</p>
            )}
          </div>
        </div>

        {/* Developer & Contact Card */}
        <div className="rounded-2xl border border-border bg-card p-6">
          <div className="flex items-center gap-3 mb-4">
            <div className="rounded-xl bg-primary/10 p-2.5 text-primary">
              <Code2 className="h-5 w-5" />
            </div>
            <h3 className="text-lg font-semibold">التطوير والدعم</h3>
          </div>
          <div className="space-y-4">
            {/* Developed By */}
            <div className="flex items-center gap-3 p-3 rounded-xl bg-muted/50">
              <Shield className="h-5 w-5 text-primary" />
              <div>
                <p className="text-xs text-muted-foreground">تم التطوير بواسطة</p>
                <p className="font-medium">{branding.powered_by_text}</p>
                <p className="text-xs text-muted-foreground">{branding.powered_by_text_en}</p>
              </div>
            </div>

            {/* Contact Info */}
            <div className="space-y-2">
              {branding.landing_footer_columns.map((column, idx) => (
                <div key={idx}>
                  {column.links.filter(link => link.label.includes('اتصل') || link.label.includes('Contact')).map((link, linkIdx) => (
                    <a
                      key={linkIdx}
                      href={link.href}
                      className="flex items-center gap-2 text-sm text-muted-foreground hover:text-primary transition-colors"
                    >
                      <Mail className="h-4 w-4" />
                      <span>{link.label}</span>
                    </a>
                  ))}
                </div>
              ))}
            </div>

            {/* Privacy & Terms */}
            <div className="flex flex-wrap gap-3 pt-2 border-t border-border/60">
              {branding.privacy_policy_url && (
                <a href={branding.privacy_policy_url} className="text-xs text-muted-foreground hover:text-primary transition-colors">
                  سياسة الخصوصية
                </a>
              )}
              {branding.terms_of_service_url && (
                <a href={branding.terms_of_service_url} className="text-xs text-muted-foreground hover:text-primary transition-colors">
                  شروط الخدمة
                </a>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="text-center py-6 border-t border-border/60">
        <p className="text-sm text-muted-foreground">
          {branding.copyright_text}
        </p>
        {branding.show_powered_by && (
          <p className="text-xs text-muted-foreground/60 mt-1">
            {branding.powered_by_text_en}
          </p>
        )}
      </footer>
    </div>
  )
}
