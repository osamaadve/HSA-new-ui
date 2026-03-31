import { Metadata } from "next"
import { CompanyProfileForm } from "./company-profile-form"

export const metadata: Metadata = {
  title: "معلومات الشركة - مدير الدعم",
  description: "إدارة معلومات الشركة وفروعها والروابط الخاصة بها",
}

export default function CompanyProfilePage() {
  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold tracking-tight">معلومات الشركة</h2>
          <p className="text-muted-foreground mt-1">
            إدارة تفاصيل الشركة، الفروع، روابط السوشيال ميديا، وأرقام التواصل.
          </p>
        </div>
      </div>
      
      <CompanyProfileForm />
    </div>
  )
}
