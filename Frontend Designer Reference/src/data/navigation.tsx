import {
  Activity,
  Building2,
  ChartNoAxesCombined,
  ClipboardList,
  LayoutDashboard,
  LifeBuoy,
  Settings,
  ShieldCheck,
  Users2,
} from "lucide-react"
import type { NavigationItem } from "@/components/layout/sidebar"

export const adminNavigation: NavigationItem[] = [
  {
    label: "الرئيسية",
    href: "/dashboard",
    icon: <LayoutDashboard className="h-4 w-4" />,
  },
  {
    label: "إدارة الشركات",
    href: "/companies",
    icon: <Building2 className="h-4 w-4" />,
  },
  {
    label: "إعداد التقارير",
    href: "/reports",
    icon: <ChartNoAxesCombined className="h-4 w-4" />,
  },
  {
    label: "أداء الفرق",
    href: "/teams-performance",
    icon: <Activity className="h-4 w-4" />,
  },
  {
    label: "المعرفة والدعم",
    href: "/knowledge",
    icon: <LifeBuoy className="h-4 w-4" />,
  },
  {
    label: "الإعدادات العامة",
    href: "/settings",
    icon: <Settings className="h-4 w-4" />,
  },
]

export const managerNavigation: NavigationItem[] = [
  {
    label: "الرئيسية",
    href: "/manager",
    icon: <LayoutDashboard className="h-4 w-4" />,
  },
  {
    label: "الفرق",
    href: "/manager/teams",
    icon: <Users2 className="h-4 w-4" />,
  },
  {
    label: "التقارير",
    href: "/manager/reports",
    icon: <ClipboardList className="h-4 w-4" />,
  },
]

export const agentNavigation: NavigationItem[] = [
  {
    label: "طابور التذاكر",
    href: "/agent",
    icon: <ShieldCheck className="h-4 w-4" />,
  },
  {
    label: "قاعدة المعرفة",
    href: "/agent/knowledge",
    icon: <LifeBuoy className="h-4 w-4" />,
  },
]

export const endUserNavigation: NavigationItem[] = [
  {
    label: "مركز المساعدة",
    href: "/end-user",
    icon: <LifeBuoy className="h-4 w-4" />,
  },
]

