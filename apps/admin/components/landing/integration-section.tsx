'use client'

import { motion } from 'framer-motion'
import { SectionContainer, FadeIn, GradientText } from './shared-ui'
import { MessageCircle, Zap } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useBranding } from '@/lib/branding/branding-context'

export function IntegrationSection() {
    const { branding } = useBranding()

    return (
        <div className="relative overflow-hidden bg-background py-20" dir="rtl">
            {/* Background decoration */}
            <div className="absolute top-1/2 start-0 w-full h-[500px] -translate-y-1/2 bg-gradient-to-r from-success/5 to-success/5 -skew-y-6 transform" />

            <SectionContainer id="integration" className="py-0">
                <div className="lg:grid lg:grid-cols-2 lg:gap-16 items-center">

                    <FadeIn direction="right" className="mb-12 lg:mb-0 text-end">
                        <h2 className="text-3xl md:text-5xl font-heading font-bold tracking-tight mb-6 font-sans">
                            تواصل عبر <span className="text-success">واتساب</span> <br />
                            <GradientText>بشكل فوري</GradientText>
                        </h2>
                        <p className="text-lg text-muted-foreground mb-8 leading-relaxed font-sans">
                            {branding.platform_name} تجلب الدعم الفني مباشرة إلى حيث يتواجد عملاؤك.
                            تكاملنا السلس مع واتساب والمقترن بتحليل الذكاء الاصطناعي يعني
                            أن التذاكر يتم إنشاؤها، وتوجيهها، وحتى حلها دون مغادرة تطبيق المحادثة.
                        </p>

                        <div className="space-y-4 mb-8 font-sans">
                            {[
                                'إنشاء تذاكر فوري من المحادثة',
                                'ردود آلية مدعومة بالذكاء الاصطناعي',
                                'دعم الوسائط المتعددة (صور/صوت)',
                                'تحديثات الحالة لحظياً'
                            ].map((item, i) => (
                                <div key={i} className="flex items-center gap-3">
                                    <div className="flex-shrink-0 w-6 h-6 rounded-full bg-success/10 flex items-center justify-center">
                                        <Zap className="w-3 h-3 text-success" />
                                    </div>
                                    <span className="font-medium">{item}</span>
                                </div>
                            ))}
                        </div>

                        <Button className="rounded-full bg-success hover:bg-success text-primary-foreground px-8 font-sans">
                            <MessageCircle className="ms-2 h-4 w-4" />
                            شاهد التكامل للعمل
                        </Button>
                    </FadeIn>

                    {/* Left Visual - Chat Mockup */}
                    <FadeIn direction="left" className="flex justify-center lg:justify-end">
                        <div className="relative w-full max-w-sm mx-auto lg:me-0">
                            {/* Phone Frame */}
                            <div className="relative bg-foreground border-foreground/80 border-[8px] rounded-[3rem] overflow-hidden shadow-elevated h-[600px] w-[320px]">
                                {/* Screen */}
                                <div className="h-full bg-background  flex flex-col font-sans" dir="ltr">
                                    {/* Chat Header */}
                                    <div className="bg-[#075E54] p-4 pt-8 flex items-center gap-3 text-primary-foreground">
                                        <div className="w-8 h-8 rounded-full bg-card text-card-foreground/20 flex items-center justify-center text-xs">م</div>
                                        <div>
                                            <p className="font-semibold text-sm">دعم اينوفا</p>
                                            <p className="text-[10px] opacity-80">متصل الآن</p>
                                        </div>
                                    </div>

                                    {/* Messages */}
                                    <div className="flex-1 p-4 space-y-4 overflow-y-auto bg-muted /50">
                                        <div className="flex justify-start">
                                            <div className="bg-card text-card-foreground  p-3 rounded-lg rounded-ss-none shadow-sm max-w-[80%]">
                                                <p className="text-xs text-foreground dark:text-muted-foreground/60" dir="rtl">مرحباً! لدي مشكلة في تسجيل الدخول.</p>
                                                <span className="text-[10px] text-muted-foreground block text-end mt-1">10:42 ص</span>
                                            </div>
                                        </div>

                                        <div className="flex justify-end">
                                            <div className="bg-[#DCF8C6] dark:bg-[#056162] p-3 rounded-lg rounded-se-none shadow-sm max-w-[80%]">
                                                <p className="text-xs text-foreground dark:text-primary-foreground" dir="rtl">تم إنشاء التذكرة #2049. يقوم الذكاء الاصطناعي بتحليل طلبك...</p>
                                                <span className="text-[10px] text-muted-foreground dark:text-muted-foreground/70 block text-end mt-1">10:43 ص</span>
                                            </div>
                                        </div>

                                        <motion.div
                                            initial={{ scale: 0 }}
                                            whileInView={{ scale: 1 }}
                                            transition={{ delay: 1, type: 'spring' }}
                                            className="flex justify-end"
                                        >
                                            <div className="bg-[#DCF8C6] dark:bg-[#056162] p-3 rounded-lg rounded-se-none shadow-sm max-w-[80%]">
                                                <p className="text-xs text-foreground dark:text-primary-foreground" dir="rtl">
                                                    تحققت من السجلات. يبدو أن حسابك مقفل مؤقتاً. يمكنني فتحه الآن.
                                                </p>
                                                <span className="text-[10px] text-muted-foreground dark:text-muted-foreground/70 block text-end mt-1">10:43 ص</span>
                                            </div>
                                        </motion.div>
                                    </div>
                                </div>
                            </div>

                            {/* Floating Badge */}
                            <motion.div
                                animate={{ y: [0, -10, 0] }}
                                transition={{ duration: 4, repeat: Infinity }}
                                className="absolute bottom-20 -end-12 bg-card p-4 rounded-xl shadow-elevated border border-border text-end"
                            >
                                <div className="flex items-center gap-3 flex-row-reverse">
                                    <div className="w-10 h-10 rounded-full bg-warning/20 flex items-center justify-center">
                                        <Zap className="h-5 w-5 text-warning" />
                                    </div>
                                    <div>
                                        <p className="text-xs font-semibold font-sans">وقت الاستجابة</p>
                                        <p className="text-lg font-bold text-success font-sans" dir="ltr">{"< 1min"}</p>
                                    </div>
                                </div>
                            </motion.div>
                        </div>
                    </FadeIn>

                </div>
            </SectionContainer>
        </div>
    )
}
