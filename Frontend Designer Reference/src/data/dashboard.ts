export const dashboardMetrics = [
  { title: "إجمالي الشركات", value: "128", change: "+5% هذا الشهر", positive: true, trendValue: 5 },
  { title: "الشركات النشطة", value: "96", change: "+2 شركة", positive: true, trendValue: 2 },
  { title: "الشركات غير النشطة", value: "32", change: "-1 شركة", positive: false, trendValue: -1 },
  { title: "إجمالي التذاكر", value: "18,240", change: "+320 خلال 24 ساعة", positive: true, trendValue: 3 },
  { title: "إحصائيات الذكاء الاصطناعي", value: "68%", change: "حل ذاتي", positive: true, trendValue: 4 },
  { title: "اتجاه التذاكر الشهرية", value: "↑ 12%", change: "مقارنة بالشهر السابق", positive: true, trendValue: 12 },
]

export const ticketsTrend = [
  { label: "يناير", value: 820 },
  { label: "فبراير", value: 760 },
  { label: "مارس", value: 910 },
  { label: "أبريل", value: 880 },
  { label: "مايو", value: 1020 },
  { label: "يونيو", value: 970 },
]

export const quickActions = [
  { label: "إضافة شركة", description: "إنشاء مستأجر جديد وربط صلاحياته", action: "/companies?create=true" },
  { label: "دعوة مدير", description: "إرسال دعوة لإدارة الشركة", action: "/companies" },
  { label: "إعداد قواعد SLA", description: "تحديث أوقات الاستجابة الحرجة", action: "/companies/hsa/settings" },
]

export const aiInsights = [
  {
    title: "مخاطر SLA",
    detail: "42 تذكرة معرضة للتأخير خلال ساعة",
  },
  {
    title: "اقتراحات تلقائية",
    detail: "12 تذكرة مقترحة للتحويل إلى فريق الذكاء الاصطناعي",
  },
  {
    title: "دقة التصنيف",
    detail: "94% من التصنيفات تمت بشكل صحيح",
  },
]

export const recentCompanies = [
  {
    id: "cmp-1",
    name: "شركة بيان الرقمية",
    domain: "bayan.io",
    users: 58,
    teams: 5,
    status: "نشطة",
    createdAt: "2025-05-18",
  },
  {
    id: "cmp-2",
    name: "مستشفيات النور",
    domain: "alnoor.health",
    users: 132,
    teams: 8,
    status: "نشطة",
    createdAt: "2025-05-11",
  },
  {
    id: "cmp-3",
    name: "حلول الشرق",
    domain: "east-solutions.com",
    users: 25,
    teams: 3,
    status: "متوقفة",
    createdAt: "2025-04-28",
  },
  {
    id: "cmp-4",
    name: "مصرف الأمان",
    domain: "amanbank.sa",
    users: 210,
    teams: 10,
    status: "نشطة",
    createdAt: "2025-04-21",
  },
]

