'use client'

import Link from 'next/link'
import { Facebook, Twitter, Instagram, Linkedin} from 'lucide-react'
import { useBranding } from '@/lib/branding/branding-context'

export function LandingFooter() {
    const currentYear = new Date().getFullYear()
    const { branding } = useBranding()

    return (
        <footer className="bg-background border-t border-border/50 pt-16 pb-8" dir="rtl">
            <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
                <div className="grid grid-cols-1 md:grid-cols-4 gap-12 mb-12 text-right">

                    <div className="col-span-1 md:col-span-2">
                        <Link href="/" className="inline-flex items-center gap-3 mb-4">
                            <img
                                src={branding.logo_light_url || '/branding/logo-gradient-d.svg'}
                                alt={branding.platform_name}
                                className="h-10 w-auto block dark:hidden"
                            />
                            <img
                                src={branding.logo_dark_url || '/branding/logo-gradient-w.svg'}
                                alt={branding.platform_name}
                                className="h-10 w-auto hidden dark:block"
                            />
                            <span className="text-xl font-bold bg-clip-text text-transparent bg-gradient-to-r from-primary to-blue-600 font-sans">
                                {branding.platform_name}
                            </span>
                        </Link>
                        <p className="mt-4 text-muted-foreground max-w-sm leading-relaxed font-sans">
                            {branding.platform_description || 'تمكين فرق الدعم من خلال الأتمتة الذكية، التكامل السلس، والرؤى اللحظية.'}
                        </p>
                        <div className="mt-6 flex space-x-4 space-x-reverse">
                            {[Twitter, Facebook, Instagram, Linkedin].map((Icon, i) => (
                                <a key={i} href="#" className="text-muted-foreground hover:text-primary transition-colors">
                                    <Icon className="h-5 w-5" />
                                </a>
                            ))}
                        </div>
                    </div>

                    {(branding.landing_footer_columns.length > 0 ? branding.landing_footer_columns : [
                        { title: 'المنتج', links: [{ label: 'المميزات', href: '#' }, { label: 'التكاملات', href: '#' }, { label: 'الأسعار', href: '#' }] },
                        { title: 'الشركة', links: [{ label: 'من نحن', href: '#' }, { label: 'المدونة', href: '#' }, { label: 'اتصل بنا', href: '#' }] },
                    ]).map((column, idx) => (
                        <div key={idx}>
                            <h3 className="text-sm font-semibold uppercase tracking-wider mb-4 font-sans">{column.title}</h3>
                            <ul className="space-y-3">
                                {column.links.map((link) => (
                                    <li key={link.label}>
                                        <a href={link.href} className="text-muted-foreground hover:text-primary transition-colors text-sm font-sans">
                                            {link.label}
                                        </a>
                                    </li>
                                ))}
                            </ul>
                        </div>
                    ))}

                </div>

                <div className="border-t border-border/50 pt-8 flex flex-col md:flex-row justify-between items-center gap-4">
                    <p className="text-sm text-muted-foreground text-center md:text-left font-sans">
                        {branding.copyright_text || `© ${currentYear} ${branding.platform_name}. جميع الحقوق محفوظة.`}
                    </p>
                    <div className="flex space-x-6 space-x-reverse text-sm text-muted-foreground font-sans">
                        <a href={branding.privacy_policy_url || '#'} className="hover:text-primary">سياسة الخصوصية</a>
                        <a href={branding.terms_of_service_url || '#'} className="hover:text-primary">شروط الخدمة</a>
                    </div>
                </div>
            </div>
        </footer>
    )
}
