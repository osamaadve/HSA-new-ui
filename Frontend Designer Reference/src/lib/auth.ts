export type UserRole = "system_admin" | "manager" | "agent" | "end_user"

type AccountDirectory = Record<
  string,
  {
    role: UserRole
    name: string
  }
>

const accounts: AccountDirectory = {
  "admin@hsa.com": { role: "system_admin", name: "مدير النظام" },
  "manager@hsa.com": { role: "manager", name: "مدير العمليات" },
  "agent@hsa.com": { role: "agent", name: "وكيل الدعم" },
  "user@hsa.com": { role: "end_user", name: "مستخدم نهائي" },
}

export const roleRoutes: Record<UserRole, string> = {
  system_admin: "/dashboard",
  manager: "/manager",
  agent: "/agent",
  end_user: "/end-user",
}

export interface AuthResult {
  email: string
  role: UserRole
  name: string
  redirectTo: string
}

export function authenticate(email: string, password: string): AuthResult {
  const normalized = email.toLowerCase().trim()
  const account = accounts[normalized]

  if (!account || password.trim().length < 4) {
    throw new Error("بيانات الاعتماد غير صحيحة")
  }

  return {
    email: normalized,
    role: account.role,
    name: account.name,
    redirectTo: roleRoutes[account.role],
  }
}

export const availableAccounts = Object.entries(accounts).map(([email, info]) => ({
  email,
  role: info.role,
  name: info.name,
  redirectTo: roleRoutes[info.role],
}))

