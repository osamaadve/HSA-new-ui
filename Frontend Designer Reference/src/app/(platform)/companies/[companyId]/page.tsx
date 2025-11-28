"use client"

import { notFound } from "next/navigation"
import { useRouter } from "next/navigation"
import { Building2, Users2, Users, Ticket, Activity, Settings, Pencil } from "lucide-react"

import { AppShell } from "@/components/layout/app-shell"
import { StatCard } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { companies } from "@/data/companies"

export default function CompanyDetailsPage({ params }: { params: { companyId: string } }) {
    const router = useRouter()
    const company = companies.find((c) => c.id === params.companyId)

    if (!company) {
        notFound()
    }

    return (
        <AppShell
            title={company.name}
            description={`معلومات تفصيلية عن ${company.name}`}
            breadcrumbs={[
                { label: "الرئيسية", href: "/dashboard" },
                { label: "إدارة الشركات", href: "/companies" },
                { label: company.name },
            ]}
            activeHref="/companies"
            actions={
                <div className="flex flex-wrap justify-end gap-2">
                    <Button
                        variant="outline"
                        size="sm"
                        onClick={() => router.push(`/companies/${company.id}/edit`)}
                    >
                        <Pencil className="h-4 w-4" />
                        تعديل
                    </Button>
                    <Button
                        size="sm"
                        onClick={() => router.push(`/companies/${company.id}/settings`)}
                    >
                        <Settings className="h-4 w-4" />
                        الإعدادات
                    </Button>
                </div>
            }
        >
            {/* Company Info Card */}
            <section className="rounded-2xl border border-border bg-card p-6 shadow-card-soft">
                <div className="flex items-start justify-between">
                    <div className="flex items-center gap-4">
                        <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-primary-100">
                            <Building2 className="h-8 w-8 text-primary-600" />
                        </div>
                        <div>
                            <h2 className="text-2xl font-semibold">{company.name}</h2>
                            <p className="text-sm text-muted-foreground" dir="ltr">{company.domain}</p>
                            <div className="mt-2 flex items-center gap-2">
                                <Badge variant={company.status === "نشطة" ? "success" : "warning"}>
                                    {company.status}
                                </Badge>
                                <Badge variant="outline">مستوى الاشتراك: احترافي</Badge>
                            </div>
                        </div>
                    </div>
                </div>

                <div className="mt-6 grid gap-4 border-t border-border pt-6 md:grid-cols-2">
                    <div>
                        <p className="text-sm text-muted-foreground">تاريخ الإنشاء</p>
                        <p className="font-semibold">{company.createdAt}</p>
                    </div>
                    <div>
                        <p className="text-sm text-muted-foreground">آخر تحديث</p>
                        <p className="font-semibold">{company.createdAt}</p>
                    </div>
                    <div>
                        <p className="text-sm text-muted-foreground">الحد الأقصى للمستخدمين</p>
                        <p className="font-semibold">100 مستخدم</p>
                    </div>
                    <div>
                        <p className="text-sm text-muted-foreground">قاعدة البيانات</p>
                        <p className="font-mono text-sm">tenant_{company.id}_hsa</p>
                    </div>
                </div>
            </section>

            {/* Statistics */}
            <section className="mt-6 grid gap-4 lg:grid-cols-4">
                <StatCard
                    title="إجمالي المستخدمين"
                    value={company.users.toString()}
                    description="مستخدم نشط"
                    icon={<Users className="h-5 w-5" />}
                    color="blue"
                />
                <StatCard
                    title="عدد الفرق"
                    value={company.teams.toString()}
                    description="فريق دعم"
                    icon={<Users2 className="h-5 w-5" />}
                    color="green"
                />
                <StatCard
                    title="التذاكر النشطة"
                    value="24"
                    description="تذكرة مفتوحة"
                    icon={<Ticket className="h-5 w-5" />}
                    color="orange"
                />
                <StatCard
                    title="الوكلاء المتاحون"
                    value="8"
                    description="وكيل متصل"
                    icon={<Activity className="h-5 w-5" />}
                    color="violet"
                />
            </section>

            {/* Recent Activity */}
            <section className="mt-6 rounded-2xl border border-border bg-card p-6 shadow-card-soft">
                <h3 className="mb-4 text-lg font-semibold">النشاط الأخير</h3>
                <div className="space-y-4">
                    {[
                        { action: "تم إنشاء تذكرة جديدة", user: "أحمد محمد", time: "منذ 5 دقائق" },
                        { action: "تم تعيين وكيل جديد", user: "سارة علي", time: "منذ 15 دقيقة" },
                        { action: "تم حل تذكرة", user: "محمد خالد", time: "منذ ساعة" },
                        { action: "تم إضافة مستخدم جديد", user: "فاطمة أحمد", time: "منذ ساعتين" },
                    ].map((activity, index) => (
                        <div key={index} className="flex items-center justify-between border-b border-border pb-4 last:border-0 last:pb-0">
                            <div>
                                <p className="font-medium">{activity.action}</p>
                                <p className="text-sm text-muted-foreground">{activity.user}</p>
                            </div>
                            <p className="text-sm text-muted-foreground">{activity.time}</p>
                        </div>
                    ))}
                </div>
            </section>

            {/* Teams List */}
            <section className="mt-6 rounded-2xl border border-border bg-card p-6 shadow-card-soft">
                <h3 className="mb-4 text-lg font-semibold">الفرق</h3>
                <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                    {[
                        { name: "الدعم الفني", members: 12, tickets: 45 },
                        { name: "المبيعات", members: 8, tickets: 23 },
                        { name: "الفوترة", members: 5, tickets: 12 },
                    ].map((team, index) => (
                        <div key={index} className="rounded-xl border border-border p-4">
                            <h4 className="font-semibold">{team.name}</h4>
                            <div className="mt-2 flex items-center gap-4 text-sm text-muted-foreground">
                                <span>{team.members} أعضاء</span>
                                <span>{team.tickets} تذكرة</span>
                            </div>
                        </div>
                    ))}
                </div>
            </section>
        </AppShell>
    )
}
