'use client'

import * as React from 'react'
import Link from 'next/link'
// Motion components removed - using CSS animations instead
import { cn } from '@/lib/utils'
import { buttonVariants } from '@/components/ui/button'
import { ThemeToggle } from '@/components/ui/theme-toggle'
import { createClientComponentClient } from '@supabase/auth-helpers-nextjs'
import type { User } from '@supabase/supabase-js'
import { Menu, X } from 'lucide-react'
import { useBranding } from '@/lib/branding/branding-context'

export function LandingNavbar() {
    const [scrolled, setScrolled] = React.useState(false)
    const [mobileMenuOpen, setMobileMenuOpen] = React.useState(false)
    const [user, setUser] = React.useState<User | null>(null)
    const supabase = createClientComponentClient()
    const { branding } = useBranding()

    // Use standard scroll event instead of framer-motion hooks
    React.useEffect(() => {
        const handleScroll = () => {
            setScrolled(window.scrollY > 50)
        }
        window.addEventListener('scroll', handleScroll, { passive: true })
        return () => window.removeEventListener('scroll', handleScroll)
    }, [])

    React.useEffect(() => {
        const getUser = async () => {
            const { data: { session } } = await supabase.auth.getSession()
            setUser(session?.user || null)
        }
        getUser()
    }, [supabase.auth])

    const navLinks = branding.landing_nav_links.length > 0
        ? branding.landing_nav_links
        : [
            { name: 'الرئيسية', href: '#hero' },
            { name: 'المميزات', href: '#features' },
            { name: 'الربط والتكامل', href: '#integration' },
            { name: 'عن المنصة', href: '#about' },
          ]

    return (
        <header
            className={cn(
                'fixed top-0 start-0 end-0 z-50 transition-all duration-300 border-b animate-in slide-in-from-top',
                scrolled
                    ? 'bg-background/80 backdrop-blur-md border-border/40 shadow-sm'
                    : 'bg-transparent border-transparent'
            )}
            dir="rtl"
        >
            <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
                <div className="flex h-16 items-center justify-between">

                    {/* Logo */}
                    <div className="flex-shrink-0 cursor-pointer">
                        <Link href="/" className="flex items-center gap-3">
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
                            <span className="text-xl font-bold bg-clip-text text-transparent bg-gradient-to-r from-primary to-primary dark:text-primary-foreground dark:bg-none font-sans">
                                {branding.platform_name}
                            </span>
                        </Link>
                    </div>

                    {/* Desktop Nav */}
                    <nav className="hidden md:flex items-center gap-8">
                        {navLinks.map((link) => (
                            <Link
                                key={link.name}
                                href={link.href}
                                className="text-sm font-medium text-muted-foreground hover:text-primary transition-colors font-sans"
                            >
                                {link.name}
                            </Link>
                        ))}
                    </nav>

                    {/* Right Side Actions */}
                    <div className="hidden md:flex items-center gap-4">
                        <ThemeToggle />
                        {user ? (
                            <Link
                                href="/dashboard"
                                className={cn(buttonVariants({ variant: "default" }), "rounded-full px-6 font-sans")}
                            >
                                لوحة التحكم
                            </Link>
                        ) : (
                            <div className="flex items-center gap-2">
                                <Link
                                    href="/login"
                                    className={cn(buttonVariants({ variant: "ghost" }), "rounded-full font-sans")}
                                >
                                    تسجيل الدخول
                                </Link>
                                <Link
                                    href="/login?view=sign_up"
                                    className={cn(buttonVariants({}), "rounded-full shadow-card-soft hover:shadow-elevated transition-all font-sans")}
                                >
                                    ابـدأ الآن
                                </Link>
                            </div>
                        )}
                    </div>

                    {/* Mobile Menu Button */}
                    <div className="md:hidden flex items-center gap-4">
                        <ThemeToggle />
                        <button
                            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
                            className="text-muted-foreground hover:text-primary"
                        >
                            {mobileMenuOpen ? <X size={24} /> : <Menu size={24} />}
                        </button>
                    </div>
                </div>
            </div>

            {/* Mobile Menu */}
            {mobileMenuOpen && (
                <div
                    className="md:hidden bg-background border-b border-border/40 animate-in fade-in slide-in-from-top duration-200"
                >
                    <div className="px-4 py-4 space-y-4 text-end">
                        {navLinks.map((link) => (
                            <Link
                                key={link.name}
                                href={link.href}
                                onClick={() => setMobileMenuOpen(false)}
                                className="block text-base font-medium text-muted-foreground hover:text-primary font-sans"
                            >
                                {link.name}
                            </Link>
                        ))}
                        <div className="pt-4 border-t border-border/20 flex flex-col gap-3">
                            {user ? (
                                <Link
                                    href="/dashboard"
                                    className={cn(buttonVariants({}), "w-full font-sans")}
                                >
                                    لوحة التحكم
                                </Link>
                            ) : (
                                <>
                                    <Link
                                        href="/login"
                                        className={cn(buttonVariants({ variant: "outline" }), "w-full font-sans")}
                                    >
                                        تسجيل الدخول
                                    </Link>
                                    <Link
                                        href="/login?view=sign_up"
                                        className={cn(buttonVariants({}), "w-full font-sans")}
                                    >
                                        ابـدأ الآن
                                    </Link>
                                </>
                            )}
                        </div>
                    </div>
                </div>
            )}
        </header>
    )
}
