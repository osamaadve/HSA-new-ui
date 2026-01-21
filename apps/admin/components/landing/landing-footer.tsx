'use client'

import Link from 'next/link'
import { Facebook, Twitter, Instagram, Linkedin, Github } from 'lucide-react'

export function LandingFooter() {
    const currentYear = new Date().getFullYear()

    return (
        <footer className="bg-background border-t border-border/50 pt-16 pb-8" dir="rtl">
            <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
                <div className="grid grid-cols-1 md:grid-cols-4 gap-12 mb-12 text-right">

                    <div className="col-span-1 md:col-span-2">
                        <Link href="/" className="inline-flex items-center gap-3 mb-4">
                            <img
                                src="/branding/logo-gradient-d.svg"
                                alt="Madad Logo"
                                className="h-10 w-auto block dark:hidden"
                            />
                            <img
                                src="/branding/logo-gradient-w.svg"
                                alt="Madad Logo"
                                className="h-10 w-auto hidden dark:block"
                            />
                            <span className="text-xl font-bold bg-clip-text text-transparent bg-gradient-to-r from-primary to-blue-600 font-sans">
                                منصة مدد
                            </span>
                        </Link>
                        <p className="mt-4 text-muted-foreground max-w-sm leading-relaxed font-sans">
                            تمكين فرق الدعم من خلال الأتمتة الذكية،
                            التكامل السلس، والرؤى اللحظية.
                            مستقبل خدمة العملاء يبدأ من هنا.
                        </p>
                        <div className="mt-6 flex space-x-4 space-x-reverse">
                            {[Twitter, Facebook, Instagram, Linkedin].map((Icon, i) => (
                                <a key={i} href="#" className="text-muted-foreground hover:text-primary transition-colors">
                                    <Icon className="h-5 w-5" />
                                </a>
                            ))}
                        </div>
                    </div>

                    <div>
                        <h3 className="text-sm font-semibold uppercase tracking-wider mb-4 font-sans">المنتج</h3>
                        <ul className="space-y-3">
                            {['المميزات', 'التكاملات', 'الأسعار', 'التوثيق', 'سجل التغييرات'].map((item) => (
                                <li key={item}>
                                    <a href="#" className="text-muted-foreground hover:text-primary transition-colors text-sm font-sans">
                                        {item}
                                    </a>
                                </li>
                            ))}
                        </ul>
                    </div>

                    <div>
                        <h3 className="text-sm font-semibold uppercase tracking-wider mb-4 font-sans">الشركة</h3>
                        <ul className="space-y-3">
                            {['من نحن', 'الوظائف', 'المدونة', 'القانونية', 'اتصل بنا'].map((item) => (
                                <li key={item}>
                                    <a href="#" className="text-muted-foreground hover:text-primary transition-colors text-sm font-sans">
                                        {item}
                                    </a>
                                </li>
                            ))}
                        </ul>
                    </div>

                </div>

                <div className="border-t border-border/50 pt-8 flex flex-col md:flex-row justify-between items-center gap-4">
                    <p className="text-sm text-muted-foreground text-center md:text-left font-sans">
                        &copy; {currentYear} نظام HSA. جميع الحقوق محفوظة.
                    </p>
                    <div className="flex space-x-6 space-x-reverse text-sm text-muted-foreground font-sans">
                        <a href="#" className="hover:text-primary">سياسة الخصوصية</a>
                        <a href="#" className="hover:text-primary">شروط الخدمة</a>
                    </div>
                </div>
            </div>
        </footer>
    )
}
