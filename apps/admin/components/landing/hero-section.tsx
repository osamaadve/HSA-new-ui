'use client'

import { motion } from 'framer-motion'
import { LandingLoginForm } from './landing-login-form'
import { SectionContainer, FadeIn, GradientText } from './shared-ui'
import { CheckCircle } from 'lucide-react'
import { buttonVariants } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import Link from 'next/link'
import { useBranding } from '@/lib/branding/branding-context'

export function HeroSection() {
    const { branding } = useBranding()

    return (
        <div className="relative min-h-[90vh] flex items-center justify-center overflow-hidden bg-background pt-20" dir="rtl">

            {/* Background Gradients/Blobs */}
            <div className="absolute top-0 left-0 w-full h-full overflow-hidden -z-10 pointer-events-none">
                <div className="absolute top-[-10%] left-[-10%] w-[50%] h-[50%] bg-purple-500/10 rounded-full blur-[120px] animate-pulse" />
                <div className="absolute bottom-[-10%] right-[-10%] w-[50%] h-[50%] bg-blue-500/10 rounded-full blur-[120px] animate-pulse delay-1000" />
            </div>

            <SectionContainer className="grid lg:grid-cols-2 gap-12 items-center py-12 lg:py-20 w-full">

                {/* Right Content (Text) - Because RTL, this is technically the first in DOM usually, but we want visual Right */}
                <div className="text-center lg:text-right space-y-8 order-2 lg:order-1">
                    <FadeIn delay={0.1}>
                        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-primary/10 text-primary text-sm font-medium border border-primary/20 font-sans">
                            <span className="relative flex h-2 w-2">
                                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-primary opacity-75"></span>
                                <span className="relative inline-flex rounded-full h-2 w-2 bg-primary"></span>
                            </span>
                            {branding.landing_hero_badge || 'مدعوم بتقنية RAG والذكاء الاصطناعي'}
                        </div>
                    </FadeIn>

                    <FadeIn delay={0.2}>
                        <h1 className="text-4xl md:text-6xl lg:text-7xl font-bold tracking-tight leading-tight font-sans">
                            {branding.landing_hero_heading || 'حول عمليات'} <br className="hidden lg:block" />
                            <GradientText>{'الدعم الفني'}</GradientText>
                        </h1>
                    </FadeIn>

                    <FadeIn delay={0.3}>
                        <p className="text-lg md:text-xl text-muted-foreground max-w-2xl mx-auto lg:mx-0 leading-relaxed font-sans">
                            {branding.landing_hero_subheading || 'اختبر مستقبل إدارة اتفاقيات مستوى الخدمة وتوجيه التذاكر.'}
                        </p>
                    </FadeIn>

                    <FadeIn delay={0.4} className="flex flex-col sm:flex-row gap-4 justify-center lg:justify-start">
                        <Link
                            href="#features"
                            className={cn(buttonVariants({ size: 'lg' }), "rounded-full px-8 text-lg h-12 shadow-lg shadow-primary/20 hover:shadow-primary/40 transition-shadow font-sans")}
                        >
                            {branding.landing_hero_cta_text || 'استكشف المميزات'}
                        </Link>
                        <Link
                            href="#demo"
                            className={cn(buttonVariants({ size: 'lg', variant: 'outline' }), "rounded-full px-8 text-lg h-12 font-sans")}
                        >
                            {branding.landing_hero_secondary_cta_text || 'شاهد العرض التوضيحي'}
                        </Link>
                    </FadeIn>

                    <FadeIn delay={0.5} className="pt-8 flex flex-wrap gap-x-8 gap-y-4 justify-center lg:justify-start text-sm text-muted-foreground font-sans">
                        {(branding.landing_trust_badges.length > 0 ? branding.landing_trust_badges : ['ذكاء اصطناعي 100%', 'تحليلات لحظية', 'جاهزية 99.9%']).map((item) => (
                            <div key={item} className="flex items-center gap-2">
                                <CheckCircle className="h-4 w-4 text-green-500" />
                                {item}
                            </div>
                        ))}
                    </FadeIn>
                </div>

                {/* Left Content - Login/Visual - Order 1 lg:order-2 */}
                <div className="relative flex justify-center lg:justify-end order-1 lg:order-2">
                    {/* Decorative Elements around form */}
                    <motion.div
                        animate={{
                            y: [0, -20, 0],
                            rotate: [0, 5, 0]
                        }}
                        transition={{ duration: 6, repeat: Infinity, ease: "easeInOut" }}
                        className="absolute -top-12 -right-12 w-24 h-24 bg-gradient-to-br from-yellow-400 to-orange-500 rounded-2xl opacity-20 blur-2xl"
                    />
                    <motion.div
                        animate={{
                            y: [0, 20, 0],
                            rotate: [0, -5, 0]
                        }}
                        transition={{ duration: 7, repeat: Infinity, ease: "easeInOut", delay: 1 }}
                        className="absolute -bottom-12 -left-12 w-32 h-32 bg-gradient-to-br from-blue-400 to-cyan-500 rounded-full opacity-20 blur-2xl"
                    />

                    <LandingLoginForm />
                </div>

            </SectionContainer>
        </div>
    )
}
