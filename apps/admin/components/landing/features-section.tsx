'use client'

import { SectionContainer, FadeIn, GradientText } from './shared-ui'
import {
    Bot,
    Settings,
    Clock,
    GitBranch,
    BarChart3,
    ShieldCheck
} from 'lucide-react'
import { useBranding } from '@/lib/branding/branding-context'

const features = [
    {
        title: "الذكاء الاصطناعي وتقنية RAG",
        description: "مدعوم بخوارزميات RAG المتقدمة للتعلم من بياناتك وتقديم استجابات دقيقة وسياقية تلقائيًا.",
        icon: <Bot className="h-8 w-8 text-primary" />,
        colSpan: "lg:col-span-2",
    },
    {
        title: "أولويات ديناميكية",
        description: "مصفوفة أولويات وتصنيف قابلة للتخصيص بالكامل لتتناسب مع منطق عملك.",
        icon: <Settings className="h-8 w-8 text-primary" />,
        colSpan: "lg:col-span-1",
    },
    {
        title: "إدارة SLA",
        description: "مراقبة دقيقة للجودة مع تتبع آلي لاتفاقيات مستوى الخدمة، وإشعارات بالمخالفات.",
        icon: <Clock className="h-8 w-8 text-primary" />,
        colSpan: "lg:col-span-1",
    },
    {
        title: "التوجيه الذكي",
        description: "توجيه ذكي للتذاكر بناءً على مهارات الوكيل، وتوافره، وعبء العمل الحالي.",
        icon: <GitBranch className="h-8 w-8 text-success" />,
        colSpan: "lg:col-span-2",
    },
    {
        title: "تحليلات تفصيلية",
        description: "شفافية شاملة مع تقارير لحظية عن أداء الفريق والعمليات.",
        icon: <BarChart3 className="h-8 w-8 text-warning" />,
        colSpan: "lg:col-span-1",
    },
    {
        title: "إدارة التصعيد",
        description: "إعدادات تصعيد قابلة للتخصيص لضمان عدم ترك أي تذكرة دون حل.",
        icon: <ShieldCheck className="h-8 w-8 text-primary" />,
        colSpan: "lg:col-span-2",
    },
]

export function FeaturesSection() {
    const { branding } = useBranding()

    return (
        <SectionContainer id="features" className="bg-background/50" >
            <div className="text-center max-w-3xl mx-auto mb-16" dir="rtl">
                <FadeIn>
                    <h2 className="text-3xl font-heading font-bold tracking-tight sm:text-4xl mb-4 font-sans">
                        {branding.landing_features_heading || 'صُمم لتحقيق'} <GradientText>{'التميز التشغيلي'}</GradientText>
                    </h2>
                    <p className="text-lg text-muted-foreground font-sans">
                        {branding.landing_features_description || 'مجموعة شاملة من الأدوات المصممة لتبسيط الدعم، تحسين الجودة، وتمكين فريقك.'}
                    </p>
                </FadeIn>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6" dir="rtl">
                {features.map((feature, index) => (
                    <FadeIn
                        key={index}
                        delay={index * 0.1}
                        className={`${feature.colSpan} group relative overflow-hidden rounded-3xl bg-card border border-border/50 p-8 shadow-sm transition-shadow hover:shadow-card-soft text-end`}
                    >
                        <div className="absolute inset-0 bg-gradient-to-br from-primary/5 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300" />

                        <div className="relative z-10 flex flex-col h-full">
                            <div className="mb-6 inline-flex items-center justify-center h-14 w-14 rounded-2xl bg-background border border-border/50 shadow-sm group-hover:scale-110 transition-transform duration-300">
                                {feature.icon}
                            </div>

                            <h3 className="text-xl font-semibold mb-3 font-sans">
                                {feature.title}
                            </h3>

                            <p className="text-muted-foreground leading-relaxed font-sans">
                                {feature.description}
                            </p>
                        </div>
                    </FadeIn>
                ))}
            </div>
        </SectionContainer>
    )
}
