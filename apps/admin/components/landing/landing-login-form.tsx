'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { MotionDiv } from '@/components/lazy'
import { LogIn, ArrowLeft } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useAuth } from '@/app/providers'
import { useToast } from '@/app/providers'

export function LandingLoginForm() {
    const [email, setEmail] = useState('')
    const [password, setPassword] = useState('')
    const [loading, setLoading] = useState(false)
    const router = useRouter()
    const { signIn } = useAuth()
    const { showToast } = useToast()

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault()
        if (!email || !password) {
            showToast('يرجى إدخال البريد الإلكتروني وكلمة المرور', 'error')
            return
        }

        setLoading(true)
        try {
            const result = await signIn(email, password, false)

            if (result.error) {
                showToast(result.error, 'error')
            } else {
                showToast('تم تسجيل الدخول بنجاح', 'success')
                router.push('/dashboard')
            }
        } catch (error) {
            console.error(error)
            showToast('حدث خطأ غير متوقع', 'error')
        } finally {
            setLoading(false)
        }
    }

    return (
        <MotionDiv
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.2 }}
            className="w-full max-w-md bg-background/60 backdrop-blur-xl border border-white/20 dark:border-white/10 rounded-2xl shadow-2xl overflow-hidden p-8 text-right"
            dir="rtl"
        >
            <div className="mb-6 text-center">
                <h3 className="text-xl font-semibold bg-clip-text text-transparent bg-gradient-to-r from-primary to-purple-600 font-sans">
                    مرحباً بعودتك
                </h3>
                <p className="text-sm text-muted-foreground mt-2 font-sans">
                    سجل دخولك للوصول إلى لوحة التحكم
                </p>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
                <div className="space-y-2">
                    <Input
                        type="email"
                        placeholder="البريد الإلكتروني"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        className="bg-background/50 border-white/20 focus:border-primary/50 text-right"
                        required
                    />
                </div>
                <div className="space-y-2">
                    <Input
                        type="password"
                        placeholder="كلمة المرور"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        className="bg-background/50 border-white/20 focus:border-primary/50 text-right"
                        required
                    />
                </div>

                <Button
                    type="submit"
                    className="w-full bg-gradient-to-r from-primary to-purple-600 hover:opacity-90 transition-opacity font-sans"
                    loading={loading}
                >
                    {loading ? 'جاري الدخول...' : 'تسجيل الدخول'}
                    {!loading && <ArrowLeft className="mr-2 h-4 w-4" />}
                </Button>
            </form>

            <div className="mt-6 text-center text-xs text-muted-foreground font-sans">
                <p>محمي بواسطة أنظمة أمان متقدمة.</p>
            </div>
        </MotionDiv>
    )
}
