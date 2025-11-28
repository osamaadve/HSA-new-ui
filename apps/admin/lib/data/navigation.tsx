import {
  Activity,
  Building2,
  BarChart3,
  ClipboardList,
  LayoutDashboard,
  LifeBuoy,
  Settings,
  ShieldCheck,
  Users2,
  Ticket,
} from "lucide-react"

export interface NavigationItem {
  label: string
  href: string
  icon: React.ReactNode
  badge?: string
  status?: "beta" | "new"
  children?: Array<{
    label: string
    href: string
  }>
}

export const adminNavigation: NavigationItem[] = [
  {
    label: "Dashboard",
    href: "/dashboard",
    icon: <LayoutDashboard className="h-4 w-4" />,
  },
  {
    label: "Tenant Management",
    href: "/tenants",
    icon: <Building2 className="h-4 w-4" />,
    status: "new",
  },
  {
    label: "Tickets",
    href: "/tickets",
    icon: <Ticket className="h-4 w-4" />,
  },
  {
    label: "Users",
    href: "/users",
    icon: <Users2 className="h-4 w-4" />,
  },
  {
    label: "Teams",
    href: "/teams",
    icon: <Activity className="h-4 w-4" />,
  },
  {
    label: "Analytics",
    href: "/analytics",
    icon: <BarChart3 className="h-4 w-4" />,
  },
  {
    label: "Settings",
    href: "/settings",
    icon: <Settings className="h-4 w-4" />,
  },
]

export const managerNavigation: NavigationItem[] = [
  {
    label: "Dashboard",
    href: "/manager",
    icon: <LayoutDashboard className="h-4 w-4" />,
  },
  {
    label: "Teams",
    href: "/manager/teams",
    icon: <Users2 className="h-4 w-4" />,
  },
  {
    label: "Reports",
    href: "/manager/reports",
    icon: <ClipboardList className="h-4 w-4" />,
  },
]

export const agentNavigation: NavigationItem[] = [
  {
    label: "Ticket Queue",
    href: "/agent",
    icon: <ShieldCheck className="h-4 w-4" />,
  },
  {
    label: "Knowledge Base",
    href: "/agent/knowledge",
    icon: <LifeBuoy className="h-4 w-4" />,
  },
]

export const endUserNavigation: NavigationItem[] = [
  {
    label: "Help Center",
    href: "/end-user",
    icon: <LifeBuoy className="h-4 w-4" />,
  },
]
