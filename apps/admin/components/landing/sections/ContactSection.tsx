'use client'

import { useState } from 'react'
import { Loader2, CheckCircle, AlertCircle, Send } from 'lucide-react'
import type { TenantSectionProps } from './types'
import { MessagingButtons } from '../messaging-buttons'
import { useScrollReveal } from './utils'
import { useLanguage } from './i18n'
import { getSectionStyles, getSectionContainerStyles, getSectionOverlayStyles, getSectionVisibilityClass, getSectionHeadingClass, getSectionAnimationClass, getSectionAnimationDelay } from './styles'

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
}: {
    tenantSlug: string
    colorPrimary: string
    colorSecondary: string
}) {
    const { t } = useLanguage()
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
            newErrors.name = t.nameRequired
        }

        if (!formData.email.trim()) {
            newErrors.email = t.emailRequired
        } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.email)) {
            newErrors.email = t.invalidEmail
        }

        if (!formData.message.trim()) {
            newErrors.message = t.messageRequired
        } else if (formData.message.trim().length < 10) {
            newErrors.message = t.messageTooShort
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
                setSubmitMessage(t.messageSent)
                setFormData({ name: '', email: '', phone: '', message: '' })
            } else {
                setSubmitStatus('error')
                setSubmitMessage(data.error || t.messageError)
            }
        } catch {
            setSubmitStatus('error')
            setSubmitMessage(t.connectionError)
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
        <form onSubmit={handleSubmit} className="space-y-4 text-end">
            {/* Name Field */}
            <div>
                <label htmlFor="contact-name" className="block text-sm font-medium text-foreground mb-1">
                    {t.name} <span className="text-destructive">*</span>
                </label>
                <input
                    type="text"
                    id="contact-name"
                    name="name"
                    value={formData.name}
                    onChange={handleChange}
                    className={`w-full px-4 py-3 rounded-xl border bg-card text-card-foreground transition-colors focus:outline-none focus:ring-2 ${
                        errors.name ? 'border-destructive/30 focus:ring-destructive/30' : 'border-border focus:ring-primary/30'
                    }`}
                    style={{ borderColor: errors.name ? undefined : 'hsl(var(--lp-primary) / 0.19)' }}
                    placeholder={t.namePlaceholder}
                />
                {errors.name && <p className="mt-1 text-sm text-destructive">{errors.name}</p>}
            </div>

            {/* Email Field */}
            <div>
                <label htmlFor="contact-email" className="block text-sm font-medium text-foreground mb-1">
                    {t.email} <span className="text-destructive">*</span>
                </label>
                <input
                    type="email"
                    id="contact-email"
                    name="email"
                    value={formData.email}
                    onChange={handleChange}
                    className={`w-full px-4 py-3 rounded-xl border bg-card text-card-foreground transition-colors focus:outline-none focus:ring-2 ${
                        errors.email ? 'border-destructive/30 focus:ring-destructive/30' : 'border-border focus:ring-primary/30'
                    }`}
                    style={{ borderColor: errors.email ? undefined : 'hsl(var(--lp-primary) / 0.19)' }}
                    placeholder={t.emailPlaceholder}
                    dir="ltr"
                />
                {errors.email && <p className="mt-1 text-sm text-destructive">{errors.email}</p>}
            </div>

            {/* Phone Field (Optional) */}
            <div>
                <label htmlFor="contact-phone" className="block text-sm font-medium text-foreground mb-1">
                    {t.phone}
                </label>
                <input
                    type="tel"
                    id="contact-phone"
                    name="phone"
                    value={formData.phone}
                    onChange={handleChange}
                    className="w-full px-4 py-3 rounded-xl border bg-card text-card-foreground transition-colors focus:outline-none focus:ring-2 border-border focus:ring-primary/30"
                    style={{ borderColor: 'hsl(var(--lp-primary) / 0.19)' }}
                    placeholder={t.phonePlaceholder}
                    dir="ltr"
                />
            </div>

            {/* Message Field */}
            <div>
                <label htmlFor="contact-message" className="block text-sm font-medium text-foreground mb-1">
                    {t.message} <span className="text-destructive">*</span>
                </label>
                <textarea
                    id="contact-message"
                    name="message"
                    value={formData.message}
                    onChange={handleChange}
                    rows={4}
                    className={`w-full px-4 py-3 rounded-xl border bg-card text-card-foreground transition-colors focus:outline-none focus:ring-2 resize-none ${
                        errors.message ? 'border-destructive/30 focus:ring-destructive/30' : 'border-border focus:ring-primary/30'
                    }`}
                    style={{ borderColor: errors.message ? undefined : 'hsl(var(--lp-primary) / 0.19)' }}
                    placeholder={t.messagePlaceholder}
                />
                {errors.message && <p className="mt-1 text-sm text-destructive">{errors.message}</p>}
            </div>

            {/* Submit Status */}
            {submitStatus !== 'idle' && (
                <div
                    className={`flex items-center gap-2 p-4 rounded-xl ${
                        submitStatus === 'success' ? 'bg-success/10 text-success' : 'bg-destructive/10 text-destructive'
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
                className="w-full lp-btn-premium font-semibold flex items-center justify-center gap-2 disabled:opacity-60"
            >
                {isSubmitting ? (
                    <>
                        <Loader2 className="h-5 w-5 animate-spin" />
                        {t.sending}
                    </>
                ) : (
                    <>
                        <Send className="h-5 w-5" />
                        {t.sendMessage}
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
    const { t } = useLanguage()

    const { ref, isRevealed } = useScrollReveal()
    const sectionStyles = getSectionStyles(section.style_overrides)
    const containerStyles = getSectionContainerStyles(section.style_overrides)
    const overlayStyles = getSectionOverlayStyles(section.style_overrides)
    const visibilityClass = getSectionVisibilityClass(section.style_overrides)

    return (
        <section ref={ref as React.RefObject<HTMLElement>} className={`lp-section lp-mesh-bg lp-grain px-6 relative lp-reveal ${isRevealed ? 'lp-revealed' : ''} ${visibilityClass} ${getSectionAnimationClass(section.style_overrides)}`} style={{ ...sectionStyles, ...getSectionAnimationDelay(section.style_overrides) }}>
            {overlayStyles && <div style={overlayStyles as React.CSSProperties} />}

            {/* Decorative elements */}
            <div className="lp-decoration-ring lp-float-slow" style={{ width: 110, height: 110, top: '6%', right: '5%' }} />
            <div className="lp-decoration-dot lp-float-medium" style={{ bottom: '8%', left: '4%', width: 8, height: 8 }} />

            <div className="lp-container relative z-10" style={{ ...containerStyles, maxWidth: containerStyles.maxWidth || '64rem' }}>
                {/* Heading */}
                <h2
                    className={`lp-section-title ${getSectionHeadingClass(section.style_overrides)} lp-title-accent lp-animate text-center`}
                    style={{ marginBottom: '1.5rem' }}
                >
                    {content?.heading || t.contactTitle}
                </h2>

                {/* Description */}
                {content?.description && (
                    <p
                        className="text-muted-foreground mb-12 max-w-xl mx-auto lp-animate lp-animate-delay-1 text-center"
                        style={{ lineHeight: 1.8 }}
                    >
                        {content.description}
                    </p>
                )}

                {/* Phase 2: Split layout — info left, form right */}
                <div className="lp-contact-grid lp-animate lp-animate-delay-2">
                    {/* Left side: Contact info cards */}
                    <div className="space-y-4">
                        {content?.email && (
                            <a href={`mailto:${content.email}`} className="lp-contact-info-card" style={{ textDecoration: 'none', color: 'inherit' }}>
                                <div className="lp-contact-info-icon">✉️</div>
                                <div>
                                    <div className="text-xs text-muted-foreground mb-0.5">{t.emailLabel}</div>
                                    <div className="font-semibold text-sm">{content.email}</div>
                                </div>
                            </a>
                        )}

                        {content?.phone && (
                            <a href={`tel:${content.phone}`} className="lp-contact-info-card" style={{ textDecoration: 'none', color: 'inherit' }}>
                                <div className="lp-contact-info-icon">📞</div>
                                <div>
                                    <div className="text-xs text-muted-foreground mb-0.5">{t.phoneLabel}</div>
                                    <div className="font-semibold text-sm">{content.phone}</div>
                                </div>
                            </a>
                        )}

                        {content?.address && (
                            <div className="lp-contact-info-card">
                                <div className="lp-contact-info-icon">📍</div>
                                <div>
                                    <div className="text-xs text-muted-foreground mb-0.5">{t.addressLabel}</div>
                                    <div className="font-semibold text-sm">{content.address}</div>
                                </div>
                            </div>
                        )}

                        {/* Auto Messaging Channels */}
                        {content?.auto_channels && (
                            <div className="pt-4">
                                <MessagingButtons
                                    tenantSlug={tenantSlug}
                                    channels={content?.channels}
                                    layout="horizontal"
                                    size="md"
                                    showLabels={true}
                                />
                            </div>
                        )}
                    </div>

                    {/* Right side: Contact form */}
                    {showForm && (
                        <div className="lp-card-glass-premium p-8">
                            <h3 className="text-xl font-bold mb-6 lp-text-secondary">
                                {t.sendUsMessage}
                            </h3>
                            <ContactForm
                                tenantSlug={tenantSlug}
                                colorPrimary={primary}
                                colorSecondary={secondary}
                            />
                        </div>
                    )}
                </div>
            </div>
        </section>
    )
}
