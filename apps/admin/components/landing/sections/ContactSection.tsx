'use client'

import { useState } from 'react'
import { Loader2, CheckCircle, AlertCircle, Send } from 'lucide-react'
import type { TenantSectionProps } from './types'
import { MessagingButtons } from '../messaging-buttons'

interface ContactFormData {
    name: string
    email: string
    phone: string
    message: string
}

interface FormErrors {
    name?: string
    email?: string
    phone?: string
    message?: string
}

/**
 * Contact Form Component
 */
function ContactForm({
    tenantSlug,
    colorPrimary,
    colorSecondary,
}: {
    tenantSlug: string
    colorPrimary: string
    colorSecondary: string
}) {
    const [formData, setFormData] = useState<ContactFormData>({
        name: '',
        email: '',
        phone: '',
        message: '',
    })
    const [errors, setErrors] = useState<FormErrors>({})
    const [isSubmitting, setIsSubmitting] = useState(false)
    const [submitStatus, setSubmitStatus] = useState<'idle' | 'success' | 'error'>('idle')
    const [submitMessage, setSubmitMessage] = useState('')

    const validateForm = (): boolean => {
        const newErrors: FormErrors = {}

        if (!formData.name.trim()) {
            newErrors.name = 'الاسم مطلوب'
        }

        if (!formData.email.trim()) {
            newErrors.email = 'البريد الإلكتروني مطلوب'
        } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.email)) {
            newErrors.email = 'البريد الإلكتروني غير صالح'
        }

        if (!formData.message.trim()) {
            newErrors.message = 'الرسالة مطلوبة'
        } else if (formData.message.trim().length < 10) {
            newErrors.message = 'الرسالة قصيرة جداً'
        }

        setErrors(newErrors)
        return Object.keys(newErrors).length === 0
    }

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault()

        if (!validateForm()) return

        setIsSubmitting(true)
        setSubmitStatus('idle')

        try {
            const res = await fetch(`/api/public/contact/${tenantSlug}`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(formData),
            })

            const data = await res.json()

            if (res.ok && data.success) {
                setSubmitStatus('success')
                setSubmitMessage('تم إرسال رسالتك بنجاح! سنتواصل معك قريباً.')
                setFormData({ name: '', email: '', phone: '', message: '' })
            } else {
                setSubmitStatus('error')
                setSubmitMessage(data.error || 'حدث خطأ أثناء إرسال الرسالة. حاول مرة أخرى.')
            }
        } catch {
            setSubmitStatus('error')
            setSubmitMessage('حدث خطأ في الاتصال. حاول مرة أخرى.')
        } finally {
            setIsSubmitting(false)
        }
    }

    const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
        const { name, value } = e.target
        setFormData(prev => ({ ...prev, [name]: value }))
        if (errors[name as keyof FormErrors]) {
            setErrors(prev => ({ ...prev, [name]: undefined }))
        }
    }

    return (
        <form onSubmit={handleSubmit} className="space-y-4 text-right">
            {/* Name Field */}
            <div>
                <label htmlFor="contact-name" className="block text-sm font-medium text-gray-700 mb-1">
                    الاسم <span className="text-red-500">*</span>
                </label>
                <input
                    type="text"
                    id="contact-name"
                    name="name"
                    value={formData.name}
                    onChange={handleChange}
                    className={`w-full px-4 py-3 rounded-xl border bg-white transition-colors focus:outline-none focus:ring-2 ${
                        errors.name ? 'border-red-300 focus:ring-red-200' : 'border-gray-200 focus:ring-blue-200'
                    }`}
                    style={{ borderColor: errors.name ? undefined : `${colorPrimary}30` }}
                    placeholder="أدخل اسمك"
                />
                {errors.name && <p className="mt-1 text-sm text-red-500">{errors.name}</p>}
            </div>

            {/* Email Field */}
            <div>
                <label htmlFor="contact-email" className="block text-sm font-medium text-gray-700 mb-1">
                    البريد الإلكتروني <span className="text-red-500">*</span>
                </label>
                <input
                    type="email"
                    id="contact-email"
                    name="email"
                    value={formData.email}
                    onChange={handleChange}
                    className={`w-full px-4 py-3 rounded-xl border bg-white transition-colors focus:outline-none focus:ring-2 ${
                        errors.email ? 'border-red-300 focus:ring-red-200' : 'border-gray-200 focus:ring-blue-200'
                    }`}
                    style={{ borderColor: errors.email ? undefined : `${colorPrimary}30` }}
                    placeholder="example@email.com"
                    dir="ltr"
                />
                {errors.email && <p className="mt-1 text-sm text-red-500">{errors.email}</p>}
            </div>

            {/* Phone Field (Optional) */}
            <div>
                <label htmlFor="contact-phone" className="block text-sm font-medium text-gray-700 mb-1">
                    رقم الهاتف
                </label>
                <input
                    type="tel"
                    id="contact-phone"
                    name="phone"
                    value={formData.phone}
                    onChange={handleChange}
                    className="w-full px-4 py-3 rounded-xl border bg-white transition-colors focus:outline-none focus:ring-2 border-gray-200 focus:ring-blue-200"
                    style={{ borderColor: `${colorPrimary}30` }}
                    placeholder="+966 5XX XXX XXXX"
                    dir="ltr"
                />
            </div>

            {/* Message Field */}
            <div>
                <label htmlFor="contact-message" className="block text-sm font-medium text-gray-700 mb-1">
                    الرسالة <span className="text-red-500">*</span>
                </label>
                <textarea
                    id="contact-message"
                    name="message"
                    value={formData.message}
                    onChange={handleChange}
                    rows={4}
                    className={`w-full px-4 py-3 rounded-xl border bg-white transition-colors focus:outline-none focus:ring-2 resize-none ${
                        errors.message ? 'border-red-300 focus:ring-red-200' : 'border-gray-200 focus:ring-blue-200'
                    }`}
                    style={{ borderColor: errors.message ? undefined : `${colorPrimary}30` }}
                    placeholder="اكتب رسالتك هنا..."
                />
                {errors.message && <p className="mt-1 text-sm text-red-500">{errors.message}</p>}
            </div>

            {/* Submit Status */}
            {submitStatus !== 'idle' && (
                <div
                    className={`flex items-center gap-2 p-4 rounded-xl ${
                        submitStatus === 'success' ? 'bg-green-50 text-green-700' : 'bg-red-50 text-red-700'
                    }`}
                >
                    {submitStatus === 'success' ? (
                        <CheckCircle className="h-5 w-5 flex-shrink-0" />
                    ) : (
                        <AlertCircle className="h-5 w-5 flex-shrink-0" />
                    )}
                    <span className="text-sm">{submitMessage}</span>
                </div>
            )}

            {/* Submit Button */}
            <button
                type="submit"
                disabled={isSubmitting}
                className="w-full py-3 px-6 rounded-xl font-semibold text-white transition-all flex items-center justify-center gap-2 disabled:opacity-60"
                style={{
                    background: `linear-gradient(135deg, ${colorPrimary}, ${colorSecondary})`,
                }}
            >
                {isSubmitting ? (
                    <>
                        <Loader2 className="h-5 w-5 animate-spin" />
                        جاري الإرسال...
                    </>
                ) : (
                    <>
                        <Send className="h-5 w-5" />
                        إرسال الرسالة
                    </>
                )}
            </button>
        </form>
    )
}

/**
 * Contact Section Component
 * Card grid with contact info, messaging buttons, and optional contact form
 */
export function ContactSection({ section, theme, tenantSlug }: TenantSectionProps) {
    const { primary, secondary } = theme
    const content = section.content
    const showForm = content?.show_form !== false // Default to true

    return (
        <section className="lp-section py-24 px-6" style={section.style_overrides || {}}>
            <div className="max-w-4xl mx-auto text-center">
                {/* Heading */}
                <h2
                    className="lp-section-title lp-animate"
                    style={{
                        fontSize: '2.25rem',
                        fontWeight: 700,
                        marginBottom: '1rem',
                        background: `linear-gradient(135deg, ${primary}, ${secondary})`,
                        backgroundClip: 'text',
                        WebkitBackgroundClip: 'text',
                        WebkitTextFillColor: 'transparent',
                    }}
                >
                    {content?.heading || 'تواصل معنا'}
                </h2>

                {/* Description */}
                {content?.description && (
                    <p
                        className="text-gray-500 mb-12 max-w-xl mx-auto lp-animate lp-animate-delay-1"
                        style={{ lineHeight: 1.8 }}
                    >
                        {content.description}
                    </p>
                )}

                {/* Contact Cards */}
                <div className="grid md:grid-cols-3 gap-6 mb-10">
                    {content?.email && (
                        <div className="lp-card p-6 text-center lp-animate lp-animate-delay-1">
                            <div
                                className="w-12 h-12 rounded-full mx-auto mb-4 flex items-center justify-center text-xl"
                                style={{
                                    background: `linear-gradient(135deg, ${primary}15, ${secondary}15)`,
                                    color: primary,
                                }}
                            >
                                ✉️
                            </div>
                            <div className="text-sm text-gray-400 mb-1">البريد الإلكتروني</div>
                            <a
                                href={`mailto:${content.email}`}
                                className="font-semibold text-gray-700 hover:underline"
                                style={{ textDecoration: 'none' }}
                            >
                                {content.email}
                            </a>
                        </div>
                    )}

                    {content?.phone && (
                        <div className="lp-card p-6 text-center lp-animate lp-animate-delay-2">
                            <div
                                className="w-12 h-12 rounded-full mx-auto mb-4 flex items-center justify-center text-xl"
                                style={{
                                    background: `linear-gradient(135deg, ${primary}15, ${secondary}15)`,
                                    color: primary,
                                }}
                            >
                                📞
                            </div>
                            <div className="text-sm text-gray-400 mb-1">الهاتف</div>
                            <a
                                href={`tel:${content.phone}`}
                                className="font-semibold text-gray-700 hover:underline"
                                style={{ textDecoration: 'none' }}
                            >
                                {content.phone}
                            </a>
                        </div>
                    )}

                    {content?.address && (
                        <div className="lp-card p-6 text-center lp-animate lp-animate-delay-3">
                            <div
                                className="w-12 h-12 rounded-full mx-auto mb-4 flex items-center justify-center text-xl"
                                style={{
                                    background: `linear-gradient(135deg, ${primary}15, ${secondary}15)`,
                                    color: primary,
                                }}
                            >
                                📍
                            </div>
                            <div className="text-sm text-gray-400 mb-1">العنوان</div>
                            <span className="font-semibold text-gray-700">{content.address}</span>
                        </div>
                    )}
                </div>

                {/* Auto Messaging Channels */}
                {content?.auto_channels && (
                    <div className="lp-animate lp-animate-delay-4 mb-10">
                        <MessagingButtons
                            tenantSlug={tenantSlug}
                            channels={content?.channels}
                            layout="horizontal"
                            size="md"
                            showLabels={true}
                        />
                    </div>
                )}

                {/* Contact Form */}
                {showForm && (
                    <div className="lp-card p-8 max-w-xl mx-auto lp-animate lp-animate-delay-5">
                        <h3
                            className="text-xl font-bold mb-6 text-center"
                            style={{ color: secondary }}
                        >
                            أرسل لنا رسالة
                        </h3>
                        <ContactForm
                            tenantSlug={tenantSlug}
                            colorPrimary={primary}
                            colorSecondary={secondary}
                        />
                    </div>
                )}
            </div>
        </section>
    )
}
