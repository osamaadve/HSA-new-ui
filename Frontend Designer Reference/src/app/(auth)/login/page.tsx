"use client"

import Link from "next/link"
import { useRouter } from "next/navigation"
import { useState } from "react"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { LogIn } from "lucide-react"

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { availableAccounts, authenticate } from "@/lib/auth"
import { loginSchema, type LoginFormValues } from "@/lib/schemas"

export default function LoginPage() {
  const router = useRouter()
  const [authError, setAuthError] = useState<string | null>(null)
  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      email: "",
      password: "",
      remember: true,
    },
  })

  const onSubmit = async (values: LoginFormValues) => {
    setAuthError(null)
    try {
      const result = authenticate(values.email, values.password)
      router.push(result.redirectTo)
    } catch (error) {
      console.error(error)
      setAuthError("البريد الإلكتروني أو كلمة المرور غير صحيحة")
    }
  }

  return (
    <div className="relative flex min-h-screen items-center justify-center bg-gradient-to-b from-primary-50/60 via-background to-background px-4 py-16">
      <Card className="w-full max-w-3xl border border-border/80 shadow-card-soft">
        <CardHeader className="space-y-2 text-right">
          <CardTitle className="text-2xl font-bold">تسجيل الدخول</CardTitle>
          <CardDescription className="text-base">
            مرحبًا بعودتك إلى نظام إدارة التذاكر المتعدد الشركات.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-8 md:grid-cols-2">
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            <Input
              label="البريد الإلكتروني"
              placeholder="example@hsa.com"
              error={errors.email?.message}
              {...register("email")}
              dir="ltr"
            />
            <Input
              label="كلمة المرور"
              type="password"
              placeholder="••••••••"
              error={errors.password?.message}
              {...register("password")}
            />
            <div className="flex items-center justify-between gap-3 text-sm">
              <label className="flex items-center gap-2">
                <Checkbox id="remember" {...register("remember")} />
                <span className="text-muted-foreground">تذكرني</span>
              </label>
              <Link href="#" className="text-primary hover:underline">
                هل نسيت كلمة المرور؟
              </Link>
            </div>
            {authError ? <p className="text-sm font-medium text-error-600">{authError}</p> : null}
            <Button type="submit" className="w-full" loading={isSubmitting}>
              <LogIn className="h-4 w-4" />
              تسجيل الدخول
            </Button>
          </form>

          <div className="space-y-4 rounded-2xl border border-dashed border-primary/40 bg-primary-50/40 p-4 text-sm">
            <p className="font-semibold text-primary-900">الحسابات المتاحة للاختبار</p>
            <div className="grid gap-3">
              {availableAccounts.map((account) => (
                <button
                  key={account.email}
                  type="button"
                  onClick={() => {
                    setValue("email", account.email)
                    setValue("password", "password")
                  }}
                  className="flex flex-col rounded-xl border border-primary/30 bg-white/70 p-3 text-right transition hover:border-primary hover:shadow"
                >
                  <span className="text-sm font-semibold text-foreground">{account.name}</span>
                  <span className="text-xs text-muted-foreground">{account.email}</span>
                  <span className="text-xs text-primary-700">الدور: {roleLabel(account.role)}</span>
                </button>
              ))}
            </div>
            <p className="text-xs text-muted-foreground">
              يتم توجيه كل دور إلى الواجهة المناسبة بعد تسجيل الدخول.
            </p>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}

const roleLabel = (role: string) => {
  switch (role) {
    case "system_admin":
      return "مدير النظام"
    case "manager":
      return "مدير"
    case "agent":
      return "وكيل دعم"
    default:
      return "مستخدم نهائي"
  }
}

