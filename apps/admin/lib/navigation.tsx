import {
  LayoutDashboard,
  Building2,
  Users,
  Ticket,
  Upload,
  Settings,
  Shield,
  ShieldCheck,
  BarChart3,
  Users2,
  ClipboardList,
  LayoutTemplate,
  MessageSquare,
  BookOpen,
  Clock,
  Timer,
  Megaphone,
  Contact2,
  MessageCircle,
  Instagram,
  Send,
  Music2,
} from "lucide-react"
import type { NavigationItem } from "@/components/layout/sidebar"

export const systemAdminNavigation: NavigationItem[] = [
  {
    label: "لوحة التحكم",
    href: "/dashboard",
    icon: <LayoutDashboard className="h-4 w-4" />,
  },
  {
    label: "المستأجرين",
    href: "/tenants",
    icon: <Building2 className="h-4 w-4" />,
  },
  // {
  //   label: "القوالب",
  //   href: "/templates",
  //   icon: <LayoutTemplate className="h-4 w-4" />,
  // },
  {
    label: "المستخدمين",
    href: "/global-users",
    icon: <Users className="h-4 w-4" />,
  },
  {
    label: "مسؤولي النظام",
    href: "/system-admins",
    icon: <Shield className="h-4 w-4" />,
  },
]

export const supportManagerNavigation: NavigationItem[] = [
  {
    label: "لوحة التحكم",
    href: "/manager-dashboard",
    icon: <LayoutDashboard className="h-4 w-4" />,
  },
  {
    label: "التذاكر",
    href: "/manager-tickets",
    icon: <Ticket className="h-4 w-4" />,
  },
  {
    label: "الفريق",
    href: "/manager-team",
    icon: <Users2 className="h-4 w-4" />,
  },
  {
    label: "قاعدة المعرفة",
    href: "/knowledge-base",
    icon: <BookOpen className="h-4 w-4" />,
  },
  {
    label: "المحادثات",
    href: "/manager-conversations",
    icon: <MessageSquare className="h-4 w-4" />,
  },
  {
    label: "البث",
    href: "/manager-broadcasts",
    icon: <Megaphone className="h-4 w-4" />,
  },
  {
    label: "قوائم الاتصال",
    href: "/manager-contact-lists",
    icon: <Contact2 className="h-4 w-4" />,
  },
  {
    label: "التصعيدات",
    href: "/manager-escalations",
    icon: <Shield className="h-4 w-4" />,
  },
  {
    label: "إعدادات التصعيد",
    href: "/manager-escalation-settings",
    icon: <Settings className="h-4 w-4" />,
  },
  {
    label: "صلاحيات الفريق",
    href: "/manager-team-permissions",
    icon: <ShieldCheck className="h-4 w-4" />,
  },
  {
    label: "إعدادات SLA",
    href: "/manager-sla-settings",
    icon: <Clock className="h-4 w-4" />,
  },
  {
    label: "تحليلات SLA",
    href: "/manager-sla-analytics",
    icon: <Timer className="h-4 w-4" />,
  },
  {
    label: "التحليلات",
    href: "/manager-analytics",
    icon: <BarChart3 className="h-4 w-4" />,
  },
  {
    label: "واتساب",
    href: "/manager-whatsapp-settings",
    icon: <MessageCircle className="h-4 w-4" />,
  },
  {
    label: "ماسنجر",
    href: "/manager-messenger-settings",
    icon: <MessageSquare className="h-4 w-4" />,
  },
  {
    label: "انستجرام",
    href: "/manager-instagram-settings",
    icon: <Instagram className="h-4 w-4" />,
  },
  {
    label: "تليجرام",
    href: "/manager-telegram-settings",
    icon: <Send className="h-4 w-4" />,
  },
  {
    label: "تيك توك",
    href: "/manager-tiktok-settings",
    icon: <Music2 className="h-4 w-4" />,
    status: "new",
  },
]

export const supportAgentNavigation: NavigationItem[] = [
  {
    label: "لوحة التحكم",
    href: "/agent-dashboard",
    icon: <LayoutDashboard className="h-4 w-4" />,
  },
  {
    label: "الطابور",
    href: "/agent-queue",
    icon: <ClipboardList className="h-4 w-4" />,
  },
  {
    label: "تذاكري",
    href: "/agent-tickets",
    icon: <Ticket className="h-4 w-4" />,
  },
  {
    label: "طلبات التمديد",
    href: "/agent-extension-requests",
    icon: <Clock className="h-4 w-4" />,
  },
  {
    label: "قاعدة المعرفة",
    href: "/agent-knowledge",
    icon: <ClipboardList className="h-4 w-4" />,
  },
]

export const customerNavigation: NavigationItem[] = [
  {
    label: "تذاكري",
    href: "/my-tickets",
    icon: <Ticket className="h-4 w-4" />,
  },
  {
    label: "طلب جديد",
    href: "/my-tickets/new",
    icon: <Upload className="h-4 w-4" />,
  },
  {
    label: "الملف الشخصي",
    href: "/my-profile",
    icon: <Users className="h-4 w-4" />,
  },
]

/**
 * Get navigation items based on user role
 */
export function getNavigationForRole(role: string): NavigationItem[] {
  switch (role) {
    case "system_admin":
      return systemAdminNavigation
    case "support_manager":
      return supportManagerNavigation
    case "support_agent":
      return supportAgentNavigation
    case "customer":
      return customerNavigation
    default:
      return systemAdminNavigation // Default to system admin
  }
}
