'use client'

import { SectionContainer, FadeIn } from './shared-ui'
import { Layers, Zap, Heart } from 'lucide-react'

export function AboutSection() {
    return (
        <SectionContainer id="about" className="text-center py-20 lg:py-32" >
            <div dir="rtl">
                <FadeIn>
                    <span className="text-sm font-semibold text-primary uppercase tracking-wider font-sans">
                        عن المنصة
                    </span>
                    <h2 className="mt-3 text-3xl font-bold tracking-tight sm:text-4xl lg:text-5xl font-sans">
                        أكثر من مجرد تذاكر. <br />
                        <span className="text-muted-foreground">إنها عناية ذكية.</span>
                    </h2>
                </FadeIn>

                <FadeIn delay={0.2} className="mt-8 max-w-3xl mx-auto">
                    <p className="text-lg text-muted-foreground leading-relaxed font-sans">
                        مدد ليست مجرد منصة؛ إنها نبض عمليات الدعم الخاصة بك.
                        نحن نؤمن بأن الكفاءة الحقيقية تأتي من التناغم المثالي بين التعاطف البشري
                        والذكاء الاصطناعي.
                    </p>
                    <p className="text-lg text-muted-foreground leading-relaxed mt-4 font-sans">
                        من خلال دمج تقنية RAG، ومراقبة واتفاقيات مستوى الخدمة في الوقت الفعلي، والتواصل السلس عبر القنوات،
                        قمنا ببناء نظام بيئي حيث تصنف الأولويات نفسها، وتتبع الفرق نموها الخاص،
                        وينام المدراء بسلام وهم يعلمون أن الجودة لا يتم التنازل عنها أبداً.
                    </p>
                </FadeIn>

                <div className="mt-16 grid grid-cols-1 md:grid-cols-3 gap-8">
                    {[
                        {
                            icon: <Layers className="h-10 w-10 text-blue-500" />,
                            title: "نظرة شاملة",
                            desc: "لوحة تحكم موحدة تجلب الوضوح للفوضى، وتوفر رؤية 360 درجة لكل عملية."
                        },
                        {
                            icon: <Zap className="h-10 w-10 text-yellow-500" />,
                            title: "سرعة البرق",
                            desc: "مبني للسرعة. من إنشاء التذكرة إلى حلها، تم تحسين كل تفاعل لزيادة الأداء."
                        },
                        {
                            icon: <Heart className="h-10 w-10 text-red-500" />,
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
