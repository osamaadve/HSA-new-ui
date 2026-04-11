import {
  LayoutDashboard,
  Building2,
  Users,
  Ticket,
  Upload,
  // Settings,
  Shield,
  // ShieldCheck,
  BarChart3,
  Users2,
  ClipboardList,
  LayoutTemplate,
  // MessageSquare,
  // BookOpen,
  // Clock,
  // Timer,
  Megaphone,
  UserCircle,
  // TEMPORARILY HIDDEN: Social media icons - uncomment when re-enabling
  // MessageCircle,
  // Instagram,
  // Send,
  // Music2,
  Brain,
  Bot,
  Palette,
  Briefcase,
  Package,
  FileText,
  FileSpreadsheet,
  ImageIcon,
  ScrollText,
} from "lucide-react"
import type { NavigationItem } from "@/components/layout/sidebar"

// Navigation items now store component references (not JSX instances)
// This enables tree-shaking and prevents recreation on every import

export const systemAdminNavigation: NavigationItem[] = [
  {
    label: "لوحة التحكم",
    href: "/dashboard",
    icon: LayoutDashboard,
    // No permission required - always visible (Requirement 1.5)
  },
  {
    label: "المستأجرين",
    href: "/tenants",
    icon: Building2,
    permission: "tenants.view", // Requirement 1.2
  },
  {
    label: "المستخدمين",
    href: "/global-users",
    icon: Users,
    permission: "global_users.view", // Requirement 1.3
  },
  {
    label: "مسؤولي النظام",
    href: "/system-admins",
    icon: Shield,
    permission: "system_admins.view", // Requirement 1.4
  },
  {
    label: "القوالب",
    href: "/templates",
    icon: LayoutTemplate,
    permission: "templates.view",
  },
  {
    label: "التحليلات",
    href: "/analytics",
    icon: BarChart3,
    permission: "analytics.view",
  },
  {
    label: "إعدادات الذكاء الاصطناعي",
    href: "/settings/ai-settings",
    icon: Brain,
    permission: "ai_settings.view",
  },
  {
    label: "الهوية البصرية",
    href: "/settings/branding",
    icon: Palette,
    permission: "settings.view",
  },
  {
    label: "سجلات التدقيق",
    href: "/audit-logs",
    icon: ScrollText,
    permission: "audit_logs.view",
  },
]

export const supportManagerNavigation: NavigationItem[] = [
  {
    label: "لوحة التحكم",
    href: "/manager-dashboard",
    icon: LayoutDashboard,
  },
  {
    label: "التذاكر",
    href: "/manager-tickets",
    icon: Ticket,
  },
  // {
  //   label: "قاعدة المعرفة",
  //   href: "/knowledge-base",
  //   icon: BookOpen,
  // },
  {
    label: "محادثات الذكاء الاصطناعي",
    href: "/manager-ai-conversations",
    icon: Bot,
    status: "experimental",
  },
  {
    label: "إدارة العملاء",
    href: "/manager-customers",
    icon: UserCircle,
  },
  {
    label: "الرسائل الجماعية",
    href: "/manager-broadcasts",
    icon: Megaphone,
  },
  {
    label: "قوالب واتساب",
    href: "/manager-whatsapp-templates",
    icon: FileText,
    status: "new",
  },
  {
    label: "الفريق",
    href: "/manager-team",
    icon: Users2,
  },
  {
    label: "كتالوج الخدمات",
    href: "/manager-services",
    icon: Briefcase,
  },
  {
    label: "كتالوج المنتجات",
    href: "/manager-products",
    icon: Package,
  },
  {
    label: "إدخال منتجات جماعي",
    href: "/manager-bulk-products",
    icon: FileSpreadsheet,
    status: "new",
  },
  {
    label: "معلومات الشركة",
    href: "/manager-company-profile",
    icon: Building2,
    status: "new",
  },
  {
    label: "مكتبة الوسائط",
    href: "/manager-media",
    icon: ImageIcon,
    status: "new",
  },
  // {
  //   label: "التصعيدات",
  //   href: "/manager-escalations",
  //   icon: Shield,
  // },
  // {
  //   label: "إعدادات التصعيد",
  //   href: "/manager-escalation-settings",
  //   icon: Settings,
  // },
  // {
  //   label: "صلاحيات الفريق",
  //   href: "/manager-team-permissions",
  //   icon: ShieldCheck,
  // },
  // {
  //   label: "إعدادات SLA",
  //   href: "/manager-sla-settings",
  //   icon: Clock,
  // },
  // {
  //   label: "تحليلات SLA",
  //   href: "/manager-sla-analytics",
  //   icon: Timer,
  // },
  // {
  //   label: "التحليلات",
  //   href: "/manager-analytics",
  //   icon: BarChart3,
  // },
  // TEMPORARILY HIDDEN: Social media integrations until production ready
  // {
  //   label: "واتساب",
  //   href: "/manager-whatsapp-settings",
  //   icon: MessageCircle,
  // },
  // {
  //   label: "ماسنجر",
  //   href: "/manager-messenger-settings",
  //   icon: MessageSquare,
  // },
  // {
  //   label: "انستجرام",
  //   href: "/manager-instagram-settings",
  //   icon: Instagram,
  // },
  // {
  //   label: "تليجرام",
  //   href: "/manager-telegram-settings",
  //   icon: Send,
  // },
  // {
  //   label: "تيك توك",
  //   href: "/manager-tiktok-settings",
  //   icon: Music2,
  //   status: "new",
  // },
]

export const supportAgentNavigation: NavigationItem[] = [
  {
    label: "لوحة التحكم",
    href: "/agent-dashboard",
    icon: LayoutDashboard,
  },
  {
    label: "الطابور",
    href: "/agent-queue",
    icon: ClipboardList,
  },
  {
    label: "تذاكري",
    href: "/agent-tickets",
    icon: Ticket,
  },
  {
    label: "محادثات الذكاء الاصطناعي",
    href: "/agent-ai-conversations",
    icon: Bot,
    status: "experimental",
  },
  // {
  //   label: "طلبات التمديد",
  //   href: "/agent-extension-requests",
  //   icon: Clock,
  // },
  // {
  //   label: "قاعدة المعرفة",
  //   href: "/agent-knowledge",
  //   icon: ClipboardList,
  // },
]

export const customerNavigation: NavigationItem[] = [
  {
    label: "تذاكري",
    href: "/my-tickets",
    icon: Ticket,
  },
  {
    label: "طلب جديد",
    href: "/my-tickets/new",
    icon: Upload,
  },
  {
    label: "الملف الشخصي",
    href: "/my-profile",
    icon: Users,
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
