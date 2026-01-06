export const dashboardMetrics = [
  { title: "Total Tenants", value: "12", change: "+2 this month", positive: true, trendValue: 5 },
  { title: "Active Tenants", value: "10", change: "+1 tenant", positive: true, trendValue: 2 },
  { title: "Inactive Tenants", value: "2", change: "No change", positive: true, trendValue: 0 },
  { title: "Total Tickets", value: "1,240", change: "+45 last 24h", positive: true, trendValue: 3 },
  { title: "Total Users", value: "284", change: "+12 this week", positive: true, trendValue: 4 },
  { title: "Avg Response Time", value: "2.4h", change: "15% faster", positive: true, trendValue: 12 },
]

export const ticketsTrend = [
  { label: "Jan", value: 820 },
  { label: "Feb", value: 760 },
  { label: "Mar", value: 910 },
  { label: "Apr", value: 880 },
  { label: "May", value: 1020 },
  { label: "Jun", value: 970 },
]

export const quickActions = [
  { label: "Add Tenant", description: "Create a new tenant and configure permissions", action: "/tenants?create=true" },
  { label: "Invite Manager", description: "Send invitation to manage a tenant", action: "/tenants" },
  { label: "Configure SLA", description: "Update critical response times", action: "/settings/sla" },
]

export const aiInsights = [
  {
    title: "SLA Risks",
    detail: "5 tickets at risk of delay within 1 hour",
  },
  {
    title: "Auto Suggestions",
    detail: "3 tickets suggested for AI team transfer",
  },
  {
    title: "Classification Accuracy",
    detail: "94% of classifications were correct",
  },
]

export const recentTenants = [
  {
    id: "tenant-1",
    name: "Acme Corporation",
    domain: "acme.io",
    users: 58,
    teams: 5,
    status: "active",
    createdAt: "2025-05-18",
  },
  {
    id: "tenant-2",
    name: "Tech Solutions Inc",
    domain: "techsolutions.com",
    users: 132,
    teams: 8,
    status: "active",
    createdAt: "2025-05-11",
  },
  {
    id: "tenant-3",
    name: "Global Services Ltd",
    domain: "globalservices.net",
    users: 25,
    teams: 3,
    status: "inactive",
    createdAt: "2025-04-28",
  },
  {
    id: "tenant-4",
    name: "Enterprise Systems",
    domain: "enterprisesys.com",
    users: 210,
    teams: 10,
    status: "active",
    createdAt: "2025-04-21",
  },
]
