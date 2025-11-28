export const companyStats = [
  { title: "عدد الشركات", value: "128", delta: "+6 خلال 30 يومًا" },
  { title: "عدد العملاء", value: "4,820", delta: "+240" },
  { title: "التذاكر المفتوحة", value: "1,204", delta: "+32" },
  { title: "التذاكر المغلقة", value: "17,036", delta: "+410" },
]

export type Company = {
  id: string
  name: string
  domain: string
  users: number
  teams: number
  status: "نشطة" | "متوقفة"
  createdAt: string
}

export const companies: Company[] = [
  {
    id: "cmp-1",
    name: "شركة بيان الرقمية",
    domain: "bayan.io",
    users: 58,
    teams: 5,
    status: "نشطة",
    createdAt: "14 مايو 2025",
  },
  {
    id: "cmp-2",
    name: "مستشفيات النور",
    domain: "alnoor.health",
    users: 132,
    teams: 8,
    status: "نشطة",
    createdAt: "02 مايو 2025",
  },
  {
    id: "cmp-3",
    name: "حلول الشرق",
    domain: "east-solutions.com",
    users: 25,
    teams: 3,
    status: "متوقفة",
    createdAt: "25 أبريل 2025",
  },
  {
    id: "cmp-4",
    name: "مصرف الأمان",
    domain: "amanbank.sa",
    users: 210,
    teams: 10,
    status: "نشطة",
    createdAt: "18 أبريل 2025",
  },
]

