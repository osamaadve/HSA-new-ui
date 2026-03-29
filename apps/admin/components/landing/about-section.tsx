'use client'

import { SectionContainer, FadeIn } from './shared-ui'
import { Layers, Zap, Heart } from 'lucide-react'
import { useBranding } from '@/lib/branding/branding-context'

export function AboutSection() {
    const { branding } = useBranding()

    return (
        <SectionContainer id="about" className="text-center py-20 lg:py-32" >
            <div dir="rtl">
                <FadeIn>
                    <span className="text-sm font-semibold text-primary uppercase tracking-wider font-sans">
                        عن المنصة
                    </span>
                    <h2 className="mt-3 text-3xl font-heading font-bold tracking-tight sm:text-4xl lg:text-5xl font-sans">
                        {branding.landing_about_heading || 'أكثر من مجرد تذاكر.'} <br />
                        <span className="text-muted-foreground">{branding.landing_about_subheading || 'إنها عناية ذكية.'}</span>
                    </h2>
                </FadeIn>

                <FadeIn delay={0.2} className="mt-8 max-w-3xl mx-auto">
                    <p className="text-lg text-muted-foreground leading-relaxed font-sans">
                        {branding.landing_about_content || 'اينوفا ليست مجرد منصة؛ إنها نبض عمليات الدعم الخاصة بك.'}
                    </p>
                    {branding.landing_about_content_secondary && (
                        <p className="text-lg text-muted-foreground leading-relaxed mt-4 font-sans">
                            {branding.landing_about_content_secondary}
                        </p>
                    )}
                </FadeIn>

                <div className="mt-16 grid grid-cols-1 md:grid-cols-3 gap-8">
                    {[
                        {
                            icon: <Layers className="h-10 w-10 text-primary" />,
                            title: "نظرة شاملة",
                            desc: "لوحة تحكم موحدة تجلب الوضوح للفوضى، وتوفر رؤية 360 درجة لكل عملية."
                        },
                        {
                            icon: <Zap className="h-10 w-10 text-warning" />,
                            title: "سرعة البرق",
                            desc: "مبني للسرعة. من إنشاء التذكرة إلى حلها، تم تحسين كل تفاعل لزيادة الأداء."
                        },
                        {
                            icon: <Heart className="h-10 w-10 text-destructive" />,
                            title: "العميل أولاً",
                            desc: "تم تصميم كل ميزة بهدف واحد: إبهار عملائك وحل مشاكلهم بشكل أسرع."
                        }
                    ].map((item, idx) => (
                        <FadeIn key={idx} delay={0.4 + (idx * 0.1)} className="p-6 rounded-2xl bg-card border border-border/50 hover:border-primary/50 transition-colors">
                            <div className="flex justify-center mb-4">{item.icon}</div>
                            <h3 className="text-lg font-semibold mb-2 font-sans">{item.title}</h3>
                            <p className="text-sm text-muted-foreground font-sans">{item.desc}</p>
                        </FadeIn>
                    ))}
                </div>
            </div>
        </SectionContainer>
    )
}
