import { z } from "zod"

export const loginSchema = z.object({
  email: z.string().min(1, "البريد الإلكتروني مطلوب").email("عنوان بريد إلكتروني غير صالح"),
  password: z.string().min(6, "كلمة المرور يجب ألا تقل عن 6 أحرف"),
  remember: z.boolean().optional(),
})
export type LoginFormValues = z.infer<typeof loginSchema>

export const ticketSettingsSchema = z.object({
  defaultPriority: z.string().min(1, "اختر أولوية افتراضية"),
  reopenWindowHours: z.string().min(1, "أدخل قيمة زمنية"),
  autoAssign: z.boolean().default(true),
  slaTemplate: z.string().min(1, "حدد قالب SLA"),
})
export type TicketSettingsFormValues = z.infer<typeof ticketSettingsSchema>

export const emailSettingsSchema = z.object({
  smtpHost: z.string().min(1, "مضيف SMTP مطلوب"),
  smtpPort: z.string().min(1, "منفذ SMTP مطلوب"),
  senderName: z.string().min(1, "اسم المرسل مطلوب"),
  senderAddress: z.string().email("عنوان بريد غير صالح"),
  templateName: z.string().min(1, "اسم القالب مطلوب"),
})
export type EmailSettingsFormValues = z.infer<typeof emailSettingsSchema>

