'use client'

import { useEffect, useState } from 'react'
import { useParams } from 'next/navigation'
import type { LandingPageData } from '@/lib/types/landing-page'
import { Loader2 } from 'lucide-react'

export default function LandingPagePreview() {
    const params = useParams()
    const tenantSlug = params.tenantSlug as string
    const [data, setData] = useState<LandingPageData | null>(null)
    const [loading, setLoading] = useState(true)
    const [error, setError] = useState<string | null>(null)

    useEffect(() => {
        const fetchLandingPage = async () => {
            try {
                const res = await fetch(`/api/public/landing-page/${tenantSlug}`)
                if (!res.ok) {
                    const err = await res.json()
                    throw new Error(err.error || 'Failed to load')
                }
                const landingData = await res.json()
                setData(landingData)
            } catch (err) {
                setError(err instanceof Error ? err.message : 'An error occurred')
            } finally {
                setLoading(false)
            }
        }

        if (tenantSlug) {
            fetchLandingPage()
        }
    }, [tenantSlug])

    if (loading) {
        return (
            <div className="min-h-screen flex items-center justify-center bg-gray-50">
                <Loader2 className="h-12 w-12 animate-spin text-blue-600" />
            </div>
        )
    }

    if (error) {
        return (
            <div className="min-h-screen flex items-center justify-center bg-gray-50">
                <div className="text-center">
                    <h1 className="text-2xl font-bold text-gray-800 mb-2">الصفحة غير متوفرة</h1>
                    <p className="text-gray-600">{error}</p>
                </div>
            </div>
        )
    }

    if (!data || !data.config) {
        return (
            <div className="min-h-screen flex items-center justify-center bg-gray-50">
                <div className="text-center">
                    <h1 className="text-2xl font-bold text-gray-800 mb-2">لم يتم نشر الصفحة بعد</h1>
                    <p className="text-gray-600">الصفحة المقصودة لم يتم نشرها بعد</p>
                </div>
            </div>
        )
    }

    const { config, sections } = data

    return (
        <div
            className="min-h-screen"
            style={{
                fontFamily: config.font_family || 'Inter, sans-serif',
                backgroundColor: config.color_background || '#FFFFFF'
            }}
        >
            {/* Header with Logo */}
            {config.logo_url && config.logo_position === 'header' && (
                <header className="py-4 px-6 flex justify-center border-b">
                    <img
                        src={config.logo_url}
                        alt="Logo"
                        className="h-12 object-contain"
                    />
                </header>
            )}

            {/* Sections */}
            {sections.map((section) => (
                <section
                    key={section.id}
                    className="py-16 px-6"
                    style={section.style_overrides || {}}
                >
                    <div className="max-w-6xl mx-auto">
                        {/* Hero Section */}
                        {section.section_type === 'hero' && (
                            <div className="text-center py-20">
                                <h1
                                    className="text-5xl font-bold mb-6"
                                    style={{ color: config.color_primary }}
                                >
                                    {section.content?.heading || 'مرحباً بك'}
                                </h1>
                                {section.content?.subheading && (
                                    <p className="text-xl text-gray-600 mb-8">
                                        {section.content.subheading}
                                    </p>
                                )}
                                {config.cta_enabled && config.cta_text && (
                                    <a
                                        href={config.cta_url || '#'}
                                        className="inline-block px-8 py-4 rounded-lg font-semibold text-lg transition-all hover:opacity-90"
                                        style={{
                                            backgroundColor: config.color_primary,
                                            color: '#FFFFFF'
                                        }}
                                    >
                                        {config.cta_text}
                                    </a>
                                )}
                            </div>
                        )}

                        {/* Features Section */}
                        {section.section_type === 'features' && (
                            <div className="text-center">
                                <h2
                                    className="text-3xl font-bold mb-12"
                                    style={{ color: config.color_primary }}
                                >
                                    {section.content?.heading || 'مميزاتنا'}
                                </h2>
                                {section.content?.description && (
                                    <p className="text-gray-600 mb-12 max-w-2xl mx-auto">
                                        {section.content.description}
                                    </p>
                                )}
                                {section.content?.items && (
                                    <div className="grid md:grid-cols-3 gap-8">
                                        {section.content.items.map((item: any, index: number) => (
                                            <div key={index} className="p-6 rounded-lg bg-gray-50">
                                                {item.icon && (
                                                    <div className="text-4xl mb-4">{item.icon}</div>
                                                )}
                                                <h3 className="text-xl font-semibold mb-2" style={{ color: config.color_secondary }}>
                                                    {item.title}
                                                </h3>
                                                <p className="text-gray-600">{item.description}</p>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>
                        )}

                        {/* Contact Section */}
                        {section.section_type === 'contact' && (
                            <div className="text-center">
                                <h2
                                    className="text-3xl font-bold mb-6"
                                    style={{ color: config.color_primary }}
                                >
                                    {section.content?.heading || 'تواصل معنا'}
                                </h2>
                                {section.content?.description && (
                                    <p className="text-gray-600 mb-8">{section.content.description}</p>
                                )}
                                <div className="space-y-4 text-gray-700">
                                    {section.content?.email && (
                                        <p>البريد: {section.content.email}</p>
                                    )}
                                    {section.content?.phone && (
                                        <p>الهاتف: {section.content.phone}</p>
                                    )}
                                    {section.content?.address && (
                                        <p>العنوان: {section.content.address}</p>
                                    )}
                                </div>
                            </div>
                        )}

                        {/* Custom Section (fallback) */}
                        {section.section_type === 'custom' && (
                            <div className="text-center">
                                <h2
                                    className="text-3xl font-bold mb-6"
                                    style={{ color: config.color_primary }}
                                >
                                    {section.content?.heading || section.section_key}
                                </h2>
                                {section.content?.description && (
                                    <p className="text-gray-600">{section.content.description}</p>
                                )}
                            </div>
                        )}
                    </div>
                </section>
            ))}

            {/* Footer */}
            <footer
                className="py-8 text-center text-sm"
                style={{ backgroundColor: config.color_secondary, color: '#FFFFFF' }}
            >
                {config.logo_url && config.logo_position === 'footer' && (
                    <img
                        src={config.logo_url}
                        alt="Logo"
                        className="h-8 mx-auto mb-4"
                    />
                )}
                <p>© {new Date().getFullYear()} جميع الحقوق محفوظة</p>
            </footer>
        </div>
    )
}
