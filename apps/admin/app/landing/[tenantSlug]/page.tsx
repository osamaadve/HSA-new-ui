'use client'

import { useEffect, useState } from 'react'
import { useParams } from 'next/navigation'
import type { LandingPageData } from '@/lib/types/landing-page'
import { Loader2 } from 'lucide-react'
import { DynamicServicesSection } from '@/components/landing/dynamic-services-section'
import { DynamicProductsSection } from '@/components/landing/dynamic-products-section'
import { MessagingButtons } from '@/components/landing/messaging-buttons'

// ─────────────────────────────────────────────────────────────
// CSS Animations & Variables (injected as <style>)
// ─────────────────────────────────────────────────────────────
const landingStyles = `
  :root {
    --lp-primary: #3B82F6;
    --lp-secondary: #1E40AF;
    --lp-accent: #F59E0B;
    --lp-bg: #FFFFFF;
  }

  @keyframes fadeInUp {
    from { opacity: 0; transform: translateY(30px); }
    to { opacity: 1; transform: translateY(0); }
  }
  @keyframes fadeIn {
    from { opacity: 0; }
    to { opacity: 1; }
  }
  @keyframes slideInRight {
    from { opacity: 0; transform: translateX(-30px); }
    to { opacity: 1; transform: translateX(0); }
  }
  @keyframes float {
    0%, 100% { transform: translateY(0px); }
    50% { transform: translateY(-10px); }
  }
  @keyframes pulse-glow {
    0%, 100% { box-shadow: 0 0 20px rgba(var(--lp-primary-rgb, 59, 130, 246), 0.3); }
    50% { box-shadow: 0 0 40px rgba(var(--lp-primary-rgb, 59, 130, 246), 0.6); }
  }
  @keyframes gradient-shift {
    0% { background-position: 0% 50%; }
    50% { background-position: 100% 50%; }
    100% { background-position: 0% 50%; }
  }
  @keyframes blob {
    0%, 100% { border-radius: 60% 40% 30% 70% / 60% 30% 70% 40%; }
    50% { border-radius: 30% 60% 70% 40% / 50% 60% 30% 60%; }
  }

  .lp-animate { animation: fadeInUp 0.6s ease-out forwards; opacity: 0; }
  .lp-animate-delay-1 { animation-delay: 0.1s; }
  .lp-animate-delay-2 { animation-delay: 0.2s; }
  .lp-animate-delay-3 { animation-delay: 0.3s; }
  .lp-animate-delay-4 { animation-delay: 0.4s; }
  .lp-animate-delay-5 { animation-delay: 0.5s; }

  .lp-glass {
    background: rgba(255, 255, 255, 0.85);
    backdrop-filter: blur(12px);
    -webkit-backdrop-filter: blur(12px);
    border: 1px solid rgba(255, 255, 255, 0.3);
  }
  .lp-glass-dark {
    background: rgba(0, 0, 0, 0.15);
    backdrop-filter: blur(12px);
    -webkit-backdrop-filter: blur(12px);
    border: 1px solid rgba(255, 255, 255, 0.1);
  }

  .lp-card {
    background: #ffffff;
    border: 1px solid rgba(0, 0, 0, 0.06);
    border-radius: 16px;
    transition: all 0.35s cubic-bezier(0.25, 0.46, 0.45, 0.94);
  }
  .lp-card:hover {
    transform: translateY(-6px);
    box-shadow: 0 20px 60px rgba(0, 0, 0, 0.08), 0 8px 20px rgba(0, 0, 0, 0.04);
  }

  .lp-section {
    position: relative;
    overflow: hidden;
  }

  .lp-hero-bg-pattern {
    position: absolute;
    inset: 0;
    opacity: 0.06;
    background-image: radial-gradient(circle at 25px 25px, currentColor 2px, transparent 0);
    background-size: 50px 50px;
  }

  .lp-blob {
    position: absolute;
    filter: blur(80px);
    opacity: 0.15;
    animation: blob 8s ease-in-out infinite;
    border-radius: 60% 40% 30% 70% / 60% 30% 70% 40%;
  }

  .lp-cta-btn {
    position: relative;
    overflow: hidden;
    transition: all 0.3s ease;
  }
  .lp-cta-btn::before {
    content: '';
    position: absolute;
    inset: 0;
    background: linear-gradient(135deg, rgba(255,255,255,0.2) 0%, transparent 50%, rgba(255,255,255,0.1) 100%);
    opacity: 0;
    transition: opacity 0.3s;
  }
  .lp-cta-btn:hover::before { opacity: 1; }
  .lp-cta-btn:hover { transform: translateY(-2px) scale(1.02); }

  .lp-gradient-text {
    background-clip: text;
    -webkit-background-clip: text;
    -webkit-text-fill-color: transparent;
  }

  .lp-section-divider {
    height: 1px;
    background: linear-gradient(90deg, transparent, rgba(0,0,0,0.08), transparent);
    margin: 0 auto;
    max-width: 80%;
  }

  .lp-accordion-content {
    display: grid;
    grid-template-rows: 0fr;
    transition: grid-template-rows 0.35s ease, padding 0.35s ease;
  }
  .lp-accordion-content.open {
    grid-template-rows: 1fr;
  }
  .lp-accordion-inner {
    overflow: hidden;
  }

  @media (max-width: 768px) {
    .lp-hero-title { font-size: 2.25rem !important; }
    .lp-section-title { font-size: 1.75rem !important; }
  }
`

// ─────────────────────────────────────────────────────────────
// Helper: convert hex to rgb values
// ─────────────────────────────────────────────────────────────
function hexToRgb(hex: string): string {
    const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex)
    return result
        ? `${parseInt(result[1], 16)}, ${parseInt(result[2], 16)}, ${parseInt(result[3], 16)}`
        : '59, 130, 246'
}

// ─────────────────────────────────────────────────────────────
// FAQ Accordion Item Component
// ─────────────────────────────────────────────────────────────
function FaqItem({ item, index, colorSecondary }: { item: any; index: number; colorSecondary: string }) {
    const [open, setOpen] = useState(false)
    return (
        <div
            className={`lp-animate lp-animate-delay-${Math.min(index + 1, 5)}`}
            style={{
                borderRadius: 12,
                border: '1px solid rgba(0,0,0,0.06)',
                overflow: 'hidden',
                transition: 'all 0.3s ease',
                borderRight: `4px solid ${open ? colorSecondary : 'transparent'}`,
            }}
        >
            <button
                onClick={() => setOpen(!open)}
                className="w-full text-right px-6 py-5 flex justify-between items-center gap-4 hover:bg-gray-50/50 transition-colors"
                style={{ cursor: 'pointer', background: 'transparent', border: 'none' }}
            >
                <span className="font-semibold text-lg" style={{ color: colorSecondary }}>
                    {item.question}
                </span>
                <span
                    className="text-sm flex-shrink-0 transition-transform duration-300"
                    style={{
                        transform: open ? 'rotate(180deg)' : 'rotate(0)',
                        color: colorSecondary,
                    }}
                >
                    ▼
                </span>
            </button>
            <div className={`lp-accordion-content ${open ? 'open' : ''}`}>
                <div className="lp-accordion-inner">
                    <p className="px-6 pb-5 text-gray-600 leading-relaxed">
                        {item.answer}
                    </p>
                </div>
            </div>
        </div>
    )
}


// ─────────────────────────────────────────────────────────────
// Main Landing Page Component
// ─────────────────────────────────────────────────────────────
export default function LandingPagePreview() {
    const params = useParams()
    const tenantSlug = params.tenantSlug as string
    const [data, setData] = useState<LandingPageData | null>(null)
    const [loading, setLoading] = useState(true)
    const [error, setError] = useState<string | null>(null)

    useEffect(() => {
        const fetchLandingPage = async () => {
            try {
                const queryString = typeof window !== 'undefined' ? window.location.search : ''
                const apiUrl = `/api/public/landing-page/${tenantSlug}${queryString}`
                
                const res = await fetch(apiUrl)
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

    // Dynamic Google Fonts loading
    useEffect(() => {
        if (!data?.config?.font_family) return
        const font = data.config.font_family
        const systemFonts = ['system-ui', 'sans-serif', 'serif', 'monospace', 'Arial', 'Helvetica']
        if (systemFonts.some(sf => font.toLowerCase().includes(sf.toLowerCase()))) return

        const linkId = 'dynamic-google-font'
        if (document.getElementById(linkId)) {
            const existing = document.getElementById(linkId) as HTMLLinkElement
            existing.href = `https://fonts.googleapis.com/css2?family=${encodeURIComponent(font)}:wght@300;400;500;600;700&display=swap`
            return
        }

        const link = document.createElement('link')
        link.id = linkId
        link.rel = 'stylesheet'
        link.href = `https://fonts.googleapis.com/css2?family=${encodeURIComponent(font)}:wght@300;400;500;600;700&display=swap`
        document.head.appendChild(link)

        return () => {
            const el = document.getElementById(linkId)
            if (el) el.remove()
        }
    }, [data?.config?.font_family])

    // ─── Loading State ───
    if (loading) {
        return (
            <div className="min-h-screen flex items-center justify-center" style={{ background: 'linear-gradient(135deg, #f8fafc 0%, #e2e8f0 100%)' }}>
                <div className="text-center lp-animate">
                    <Loader2 className="h-12 w-12 animate-spin mx-auto mb-4" style={{ color: '#3B82F6' }} />
                    <p className="text-gray-500 text-sm">جاري التحميل...</p>
                </div>
            </div>
        )
    }

    // ─── Error State ───
    if (error) {
        return (
            <div className="min-h-screen flex items-center justify-center" style={{ background: 'linear-gradient(135deg, #fef2f2 0%, #fee2e2 100%)' }}>
                <div className="text-center lp-animate p-8 rounded-2xl bg-white shadow-xl max-w-md">
                    <div className="w-16 h-16 rounded-full bg-red-50 flex items-center justify-center mx-auto mb-4">
                        <span className="text-3xl">⚠️</span>
                    </div>
                    <h1 className="text-2xl font-bold text-gray-800 mb-2">الصفحة غير متوفرة</h1>
                    <p className="text-gray-500">{error}</p>
                </div>
            </div>
        )
    }

    // ─── Not Published State ───
    if (!data || !data.config) {
        return (
            <div className="min-h-screen flex items-center justify-center" style={{ background: 'linear-gradient(135deg, #f8fafc 0%, #e2e8f0 100%)' }}>
                <div className="text-center lp-animate p-8 rounded-2xl bg-white shadow-xl max-w-md">
                    <div className="w-16 h-16 rounded-full bg-blue-50 flex items-center justify-center mx-auto mb-4">
                        <span className="text-3xl">🚧</span>
                    </div>
                    <h1 className="text-2xl font-bold text-gray-800 mb-2">لم يتم نشر الصفحة بعد</h1>
                    <p className="text-gray-500">الصفحة المقصودة لم يتم نشرها بعد</p>
                </div>
            </div>
        )
    }

    const { config, sections } = data
    const primary = config.color_primary || '#3B82F6'
    const secondary = config.color_secondary || '#1E40AF'
    const accent = config.color_accent || '#F59E0B'
    const bg = config.color_background || '#FFFFFF'
    const primaryRgb = hexToRgb(primary)
    const secondaryRgb = hexToRgb(secondary)

    // Inject CSS variables
    const cssVars = `
        :root {
            --lp-primary: ${primary};
            --lp-secondary: ${secondary};
            --lp-accent: ${accent};
            --lp-bg: ${bg};
            --lp-primary-rgb: ${primaryRgb};
            --lp-secondary-rgb: ${secondaryRgb};
        }
    `

    return (
        <div
            dir="rtl"
            className="min-h-screen"
            style={{
                fontFamily: config.font_family || 'Inter, sans-serif',
                backgroundColor: bg,
                color: '#1f2937',
            }}
        >
            <style>{landingStyles}</style>
            <style>{cssVars}</style>

            {/* ═══════════════ HEADER ═══════════════ */}
            <header
                className="lp-glass sticky top-0 z-50"
                style={{
                    borderBottom: '1px solid rgba(0,0,0,0.06)',
                }}
            >
                <div className="max-w-7xl mx-auto px-6 py-3 flex items-center justify-between">
                    {config.logo_url && config.logo_position === 'header' ? (
                        <img
                            src={config.logo_url}
                            alt="Logo"
                            className="h-10 object-contain"
                        />
                    ) : (
                        <div className="h-10 flex items-center">
                            <span className="text-xl font-bold lp-gradient-text"
                                style={{ backgroundImage: `linear-gradient(135deg, ${primary}, ${secondary})` }}>
                                {config.page_title || tenantSlug}
                            </span>
                        </div>
                    )}
                    {config.cta_enabled && config.cta_text && (
                        <a
                            href={config.cta_url || '#'}
                            className="lp-cta-btn px-5 py-2 rounded-full text-sm font-semibold text-white"
                            style={{
                                background: `linear-gradient(135deg, ${primary}, ${secondary})`,
                                boxShadow: `0 4px 15px rgba(${primaryRgb}, 0.3)`,
                            }}
                        >
                            {config.cta_text}
                        </a>
                    )}
                </div>
            </header>

            {/* ═══════════════ SECTIONS ═══════════════ */}
            {sections.map((section, sectionIndex) => (
                <div key={section.id}>
                    {/* Divider between sections (skip before first) */}
                    {sectionIndex > 0 && section.section_type !== 'hero' && (
                        <div className="lp-section-divider" />
                    )}

                    {/* ──── HERO ──── */}
                    {section.section_type === 'hero' && (
                        <section
                            className="lp-section relative"
                            style={{
                                minHeight: '85vh',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                background: `linear-gradient(135deg, ${primary} 0%, ${secondary} 50%, ${primary} 100%)`,
                                backgroundSize: '200% 200%',
                                animation: 'gradient-shift 8s ease infinite',
                                ...section.style_overrides,
                            }}
                        >
                            {/* Decorative blobs */}
                            <div className="lp-blob" style={{ width: 500, height: 500, top: -100, right: -100, background: accent, animationDelay: '0s' }} />
                            <div className="lp-blob" style={{ width: 400, height: 400, bottom: -80, left: -80, background: '#ffffff', animationDelay: '4s' }} />
                            {/* Dot pattern */}
                            <div className="lp-hero-bg-pattern" style={{ color: '#ffffff' }} />

                            <div className="relative z-10 text-center px-6 max-w-4xl mx-auto">
                                {/* Logo in Hero */}
                                {config.logo_url && config.logo_position === 'hero' && (
                                    <img
                                        src={config.logo_url}
                                        alt="Logo"
                                        className="h-24 mx-auto mb-8 object-contain lp-animate"
                                        style={{ filter: 'drop-shadow(0 4px 20px rgba(0,0,0,0.2))' }}
                                    />
                                )}
                                <h1
                                    className="lp-hero-title lp-animate"
                                    style={{
                                        fontSize: '3.5rem',
                                        fontWeight: 800,
                                        color: '#ffffff',
                                        lineHeight: 1.2,
                                        marginBottom: '1.5rem',
                                        textShadow: '0 2px 30px rgba(0,0,0,0.15)',
                                    }}
                                >
                                    {section.content?.heading || 'مرحباً بك'}
                                </h1>
                                {section.content?.subheading && (
                                    <p className="lp-animate lp-animate-delay-1" style={{
                                        fontSize: '1.25rem',
                                        color: 'rgba(255,255,255,0.85)',
                                        marginBottom: '2.5rem',
                                        maxWidth: '600px',
                                        marginLeft: 'auto',
                                        marginRight: 'auto',
                                        lineHeight: 1.7,
                                    }}>
                                        {section.content.subheading}
                                    </p>
                                )}
                                {config.cta_enabled && config.cta_text && (
                                    <div className="lp-animate lp-animate-delay-2">
                                        <a
                                            href={config.cta_url || '#'}
                                            className="lp-cta-btn inline-block px-10 py-4 rounded-full font-bold text-lg transition-all"
                                            style={{
                                                backgroundColor: '#ffffff',
                                                color: primary,
                                                boxShadow: '0 8px 30px rgba(0,0,0,0.2), 0 2px 8px rgba(0,0,0,0.1)',
                                            }}
                                        >
                                            {config.cta_text}
                                        </a>
                                    </div>
                                )}
                            </div>

                            {/* Bottom wave */}
                            <div style={{ position: 'absolute', bottom: -1, left: 0, right: 0 }}>
                                <svg viewBox="0 0 1440 100" fill="none" xmlns="http://www.w3.org/2000/svg" style={{ display: 'block', width: '100%' }}>
                                    <path d="M0 40C360 80 720 0 1080 40C1260 60 1380 80 1440 40V100H0V40Z" fill={bg} />
                                </svg>
                            </div>
                        </section>
                    )}

                    {/* ──── FEATURES ──── */}
                    {section.section_type === 'features' && (
                        <section className="lp-section py-24 px-6" style={section.style_overrides || {}}>
                            <div className="max-w-6xl mx-auto text-center">
                                <h2 className="lp-section-title lp-animate" style={{
                                    fontSize: '2.25rem', fontWeight: 700, marginBottom: '1rem',
                                    background: `linear-gradient(135deg, ${primary}, ${secondary})`,
                                    backgroundClip: 'text', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent',
                                }}>
                                    {section.content?.heading || 'مميزاتنا'}
                                </h2>
                                {section.content?.description && (
                                    <p className="text-gray-500 mb-16 max-w-2xl mx-auto lp-animate lp-animate-delay-1" style={{ fontSize: '1.1rem', lineHeight: 1.8 }}>
                                        {section.content.description}
                                    </p>
                                )}
                                {section.content?.items && (
                                    <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-8">
                                        {section.content.items.map((item: any, index: number) => (
                                            <div key={index} className={`lp-card p-8 text-center lp-animate lp-animate-delay-${Math.min(index + 1, 5)}`}>
                                                {item.icon && (
                                                    <div className="mx-auto mb-5 w-16 h-16 rounded-2xl flex items-center justify-center text-3xl"
                                                        style={{
                                                            background: `linear-gradient(135deg, ${primary}15, ${secondary}15)`,
                                                            color: primary,
                                                        }}>
                                                        {item.icon}
                                                    </div>
                                                )}
                                                <h3 className="text-lg font-bold mb-3" style={{ color: secondary }}>
                                                    {item.title}
                                                </h3>
                                                <p className="text-gray-500 leading-relaxed text-sm">{item.description}</p>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>
                        </section>
                    )}

                    {/* ──── SERVICES ──── */}
                    {section.section_type === 'services' && (
                        <section className="lp-section py-24 px-6" style={{
                            background: `linear-gradient(180deg, ${bg} 0%, ${primary}08 100%)`,
                            ...section.style_overrides,
                        }}>
                            <div className="max-w-6xl mx-auto">
                                {section.content?.data_source === 'catalog' ? (
                                    <DynamicServicesSection
                                        tenantSlug={tenantSlug}
                                        heading={section.content?.heading || 'خدماتنا'}
                                        description={section.content?.description}
                                        sectionCode={section.content?.section_code}
                                        featuredOnly={section.content?.featured_only}
                                        maxItems={section.content?.max_items || 6}
                                        displayStyle={section.content?.display_style || 'grid'}
                                        colorPrimary={primary}
                                        colorSecondary={secondary}
                                    />
                                ) : (
                                    <div className="text-center">
                                        <h2 className="lp-section-title lp-animate" style={{
                                            fontSize: '2.25rem', fontWeight: 700, marginBottom: '1rem',
                                            background: `linear-gradient(135deg, ${primary}, ${secondary})`,
                                            backgroundClip: 'text', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent',
                                        }}>
                                            {section.content?.heading || 'خدماتنا'}
                                        </h2>
                                        {section.content?.description && (
                                            <p className="text-gray-500 mb-16 max-w-2xl mx-auto lp-animate lp-animate-delay-1" style={{ lineHeight: 1.8 }}>
                                                {section.content.description}
                                            </p>
                                        )}
                                        {section.content?.items && (
                                            <div className="grid md:grid-cols-3 gap-8">
                                                {section.content.items.map((item: any, index: number) => (
                                                    <div key={index} className={`lp-card p-8 text-center lp-animate lp-animate-delay-${Math.min(index + 1, 5)}`}>
                                                        {item.icon && (
                                                            <div className="mx-auto mb-5 w-14 h-14 rounded-xl flex items-center justify-center text-2xl"
                                                                style={{ background: `linear-gradient(135deg, ${primary}15, ${secondary}15)`, color: primary }}>
                                                                {item.icon}
                                                            </div>
                                                        )}
                                                        <h3 className="text-lg font-bold mb-2" style={{ color: secondary }}>{item.title}</h3>
                                                        <p className="text-gray-500 text-sm leading-relaxed">{item.description}</p>
                                                    </div>
                                                ))}
                                            </div>
                                        )}
                                    </div>
                                )}
                            </div>
                        </section>
                    )}

                    {/* ──── PRODUCTS ──── */}
                    {section.section_type === 'products' && (
                        <section className="lp-section py-24 px-6" style={section.style_overrides || {}}>
                            <div className="max-w-6xl mx-auto">
                                <DynamicProductsSection
                                    tenantSlug={tenantSlug}
                                    heading={section.content?.heading || 'منتجاتنا'}
                                    description={section.content?.description}
                                    categoryId={section.content?.category_id}
                                    featuredOnly={section.content?.featured_only}
                                    maxItems={section.content?.max_items || 6}
                                    displayStyle={section.content?.display_style || 'grid'}
                                    colorPrimary={primary}
                                    colorSecondary={secondary}
                                    colorAccent={accent}
                                />
                            </div>
                        </section>
                    )}

                    {/* ──── ABOUT ──── */}
                    {section.section_type === 'about' && (
                        <section className="lp-section py-24 px-6" style={section.style_overrides || {}}>
                            <div className="max-w-4xl mx-auto text-center">
                                <div className="lp-animate">
                                    <div className="mx-auto mb-6 w-20 h-1 rounded-full" style={{ background: `linear-gradient(90deg, ${primary}, ${accent})` }} />
                                    <h2 className="lp-section-title" style={{
                                        fontSize: '2.25rem', fontWeight: 700, marginBottom: '1.5rem',
                                        background: `linear-gradient(135deg, ${primary}, ${secondary})`,
                                        backgroundClip: 'text', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent',
                                    }}>
                                        {section.content?.heading || 'من نحن'}
                                    </h2>
                                </div>
                                {section.content?.description && (
                                    <p className="text-gray-500 leading-loose text-lg lp-animate lp-animate-delay-1" style={{ lineHeight: 2 }}>
                                        {section.content.description}
                                    </p>
                                )}
                            </div>
                        </section>
                    )}

                    {/* ──── STATISTICS ──── */}
                    {section.section_type === 'statistics' && (
                        <section className="lp-section py-24 px-6" style={{
                            background: `linear-gradient(135deg, ${primary} 0%, ${secondary} 100%)`,
                            ...section.style_overrides,
                        }}>
                            <div className="max-w-6xl mx-auto text-center">
                                {section.content?.heading && (
                                    <h2 className="lp-section-title lp-animate" style={{
                                        fontSize: '2.25rem', fontWeight: 700, marginBottom: '3rem', color: '#ffffff',
                                    }}>
                                        {section.content.heading}
                                    </h2>
                                )}
                                {section.content?.items && (
                                    <div className="grid grid-cols-2 md:grid-cols-4 gap-6">
                                        {section.content.items.map((item: any, index: number) => (
                                            <div key={index}
                                                className={`lp-glass-dark rounded-2xl p-8 text-center lp-animate lp-animate-delay-${Math.min(index + 1, 5)}`}>
                                                {item.icon && (
                                                    <div className="text-3xl mb-3" style={{ color: accent }}>
                                                        {item.icon}
                                                    </div>
                                                )}
                                                <div className="text-4xl font-extrabold mb-2 text-white">
                                                    {item.value}
                                                </div>
                                                <div style={{ color: 'rgba(255,255,255,0.75)' }} className="text-sm font-medium">
                                                    {item.label}
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>
                        </section>
                    )}

                    {/* ──── TESTIMONIALS ──── */}
                    {section.section_type === 'testimonials' && (
                        <section className="lp-section py-24 px-6" style={section.style_overrides || {}}>
                            <div className="max-w-6xl mx-auto text-center">
                                <h2 className="lp-section-title lp-animate" style={{
                                    fontSize: '2.25rem', fontWeight: 700, marginBottom: '3rem',
                                    background: `linear-gradient(135deg, ${primary}, ${secondary})`,
                                    backgroundClip: 'text', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent',
                                }}>
                                    {section.content?.heading || 'آراء العملاء'}
                                </h2>
                                {section.content?.items && (
                                    <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-8">
                                        {section.content.items.map((item: any, index: number) => (
                                            <div key={index}
                                                className={`lp-card p-8 text-right relative lp-animate lp-animate-delay-${Math.min(index + 1, 5)}`}>
                                                {/* Quote mark */}
                                                <div className="absolute top-4 left-4 text-5xl font-serif leading-none lp-gradient-text"
                                                    style={{ backgroundImage: `linear-gradient(135deg, ${primary}40, ${secondary}40)` }}>
                                                    "
                                                </div>
                                                <p className="text-gray-600 mb-6 leading-relaxed relative z-10 pt-4">
                                                    {item.content}
                                                </p>
                                                <div className="flex items-center gap-3">
                                                    {item.avatar_url ? (
                                                        <img
                                                            src={item.avatar_url}
                                                            alt={item.name}
                                                            className="w-12 h-12 rounded-full object-cover"
                                                            style={{
                                                                border: `3px solid ${primary}`,
                                                                boxShadow: `0 0 0 3px ${primary}20`,
                                                            }}
                                                        />
                                                    ) : (
                                                        <div
                                                            className="w-12 h-12 rounded-full flex items-center justify-center text-white font-bold text-lg"
                                                            style={{
                                                                background: `linear-gradient(135deg, ${primary}, ${secondary})`,
                                                                boxShadow: `0 0 0 3px ${primary}20`,
                                                            }}
                                                        >
                                                            {item.name?.charAt(0) || '؟'}
                                                        </div>
                                                    )}
                                                    <div>
                                                        <div className="font-bold text-gray-800">{item.name}</div>
                                                        {item.role && (
                                                            <div className="text-sm text-gray-400">{item.role}</div>
                                                        )}
                                                    </div>
                                                </div>
                                                {item.rating && (
                                                    <div className="mt-4 flex gap-0.5">
                                                        {Array.from({ length: 5 }).map((_, i) => (
                                                            <span key={i} style={{
                                                                color: i < item.rating ? accent : '#e5e7eb',
                                                                fontSize: '1.1rem',
                                                            }}>★</span>
                                                        ))}
                                                    </div>
                                                )}
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>
                        </section>
                    )}

                    {/* ──── FAQ ──── */}
                    {section.section_type === 'faq' && (
                        <section className="lp-section py-24 px-6" style={{
                            background: `linear-gradient(180deg, ${bg} 0%, ${primary}05 100%)`,
                            ...section.style_overrides,
                        }}>
                            <div className="max-w-3xl mx-auto">
                                <h2 className="lp-section-title lp-animate text-center" style={{
                                    fontSize: '2.25rem', fontWeight: 700, marginBottom: '3rem',
                                    background: `linear-gradient(135deg, ${primary}, ${secondary})`,
                                    backgroundClip: 'text', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent',
                                }}>
                                    {section.content?.heading || 'الأسئلة الشائعة'}
                                </h2>
                                {section.content?.items && (
                                    <div className="space-y-3">
                                        {section.content.items.map((item: any, index: number) => (
                                            <FaqItem key={index} item={item} index={index} colorSecondary={secondary} />
                                        ))}
                                    </div>
                                )}
                            </div>
                        </section>
                    )}

                    {/* ──── CONTACT ──── */}
                    {section.section_type === 'contact' && (
                        <section className="lp-section py-24 px-6" style={section.style_overrides || {}}>
                            <div className="max-w-4xl mx-auto text-center">
                                <h2 className="lp-section-title lp-animate" style={{
                                    fontSize: '2.25rem', fontWeight: 700, marginBottom: '1rem',
                                    background: `linear-gradient(135deg, ${primary}, ${secondary})`,
                                    backgroundClip: 'text', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent',
                                }}>
                                    {section.content?.heading || 'تواصل معنا'}
                                </h2>
                                {section.content?.description && (
                                    <p className="text-gray-500 mb-12 max-w-xl mx-auto lp-animate lp-animate-delay-1" style={{ lineHeight: 1.8 }}>
                                        {section.content.description}
                                    </p>
                                )}
                                <div className="grid md:grid-cols-3 gap-6 mb-10">
                                    {section.content?.email && (
                                        <div className="lp-card p-6 text-center lp-animate lp-animate-delay-1">
                                            <div className="w-12 h-12 rounded-full mx-auto mb-4 flex items-center justify-center text-xl"
                                                style={{ background: `linear-gradient(135deg, ${primary}15, ${secondary}15)`, color: primary }}>
                                                ✉️
                                            </div>
                                            <div className="text-sm text-gray-400 mb-1">البريد الإلكتروني</div>
                                            <a href={`mailto:${section.content.email}`} className="font-semibold text-gray-700 hover:underline" style={{ textDecoration: 'none' }}>
                                                {section.content.email}
                                            </a>
                                        </div>
                                    )}
                                    {section.content?.phone && (
                                        <div className="lp-card p-6 text-center lp-animate lp-animate-delay-2">
                                            <div className="w-12 h-12 rounded-full mx-auto mb-4 flex items-center justify-center text-xl"
                                                style={{ background: `linear-gradient(135deg, ${primary}15, ${secondary}15)`, color: primary }}>
                                                📞
                                            </div>
                                            <div className="text-sm text-gray-400 mb-1">الهاتف</div>
                                            <a href={`tel:${section.content.phone}`} className="font-semibold text-gray-700 hover:underline" style={{ textDecoration: 'none' }}>
                                                {section.content.phone}
                                            </a>
                                        </div>
                                    )}
                                    {section.content?.address && (
                                        <div className="lp-card p-6 text-center lp-animate lp-animate-delay-3">
                                            <div className="w-12 h-12 rounded-full mx-auto mb-4 flex items-center justify-center text-xl"
                                                style={{ background: `linear-gradient(135deg, ${primary}15, ${secondary}15)`, color: primary }}>
                                                📍
                                            </div>
                                            <div className="text-sm text-gray-400 mb-1">العنوان</div>
                                            <span className="font-semibold text-gray-700">{section.content.address}</span>
                                        </div>
                                    )}
                                </div>
                                {/* Auto Messaging Channels */}
                                {section.content?.auto_channels && (
                                    <div className="lp-animate lp-animate-delay-4">
                                        <MessagingButtons
                                            tenantSlug={tenantSlug}
                                            channels={section.content?.channels}
                                            layout="horizontal"
                                            size="md"
                                            showLabels={true}
                                        />
                                    </div>
                                )}
                            </div>
                        </section>
                    )}

                    {/* ──── GALLERY ──── */}
                    {section.section_type === 'gallery' && (
                        <section className="lp-section py-24 px-6" style={section.style_overrides || {}}>
                            <div className="max-w-6xl mx-auto text-center">
                                {section.content?.heading && (
                                    <h2 className="lp-section-title lp-animate" style={{
                                        fontSize: '2.25rem', fontWeight: 700, marginBottom: '1rem',
                                        background: `linear-gradient(135deg, ${primary}, ${secondary})`,
                                        backgroundClip: 'text', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent',
                                    }}>
                                        {section.content.heading}
                                    </h2>
                                )}
                                {section.content?.description && (
                                    <p className="text-gray-500 mb-12 max-w-2xl mx-auto lp-animate lp-animate-delay-1">
                                        {section.content.description}
                                    </p>
                                )}
                                {section.content?.items && (
                                    <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
                                        {section.content.items.map((item: any, index: number) => (
                                            <div
                                                key={index}
                                                className={`relative group overflow-hidden rounded-2xl aspect-square bg-gray-100 lp-animate lp-animate-delay-${Math.min(index + 1, 5)}`}
                                                style={{ boxShadow: '0 4px 20px rgba(0,0,0,0.06)' }}
                                            >
                                                <img
                                                    src={item.image_url || item.url}
                                                    alt={item.caption || item.title || `صورة ${index + 1}`}
                                                    className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-110"
                                                />
                                                <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300" />
                                                {(item.caption || item.title) && (
                                                    <div className="absolute inset-x-0 bottom-0 p-4 translate-y-full group-hover:translate-y-0 transition-transform duration-300">
                                                        <p className="text-white text-sm font-medium">{item.caption || item.title}</p>
                                                    </div>
                                                )}
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>
                        </section>
                    )}

                    {/* ──── PRICING ──── */}
                    {section.section_type === 'pricing' && (
                        <section className="lp-section py-24 px-6" style={{
                            background: `linear-gradient(180deg, ${primary}05 0%, ${bg} 100%)`,
                            ...section.style_overrides,
                        }}>
                            <div className="max-w-6xl mx-auto text-center">
                                {section.content?.heading && (
                                    <h2 className="lp-section-title lp-animate" style={{
                                        fontSize: '2.25rem', fontWeight: 700, marginBottom: '1rem',
                                        background: `linear-gradient(135deg, ${primary}, ${secondary})`,
                                        backgroundClip: 'text', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent',
                                    }}>
                                        {section.content.heading}
                                    </h2>
                                )}
                                {section.content?.description && (
                                    <p className="text-gray-500 mb-16 max-w-2xl mx-auto lp-animate lp-animate-delay-1">
                                        {section.content.description}
                                    </p>
                                )}
                                {section.content?.items && (
                                    <div className={`grid gap-8 ${section.content.items.length <= 3 ? `md:grid-cols-${section.content.items.length}` : 'md:grid-cols-3'}`}>
                                        {section.content.items.map((item: any, index: number) => (
                                            <div
                                                key={index}
                                                className={`lp-card overflow-hidden lp-animate lp-animate-delay-${Math.min(index + 1, 5)} ${item.recommended ? 'relative' : ''}`}
                                                style={{
                                                    transform: item.recommended ? 'scale(1.05)' : 'none',
                                                    border: item.recommended ? `2px solid ${primary}` : '1px solid rgba(0,0,0,0.06)',
                                                    boxShadow: item.recommended ? `0 20px 60px rgba(${primaryRgb}, 0.15)` : undefined,
                                                }}
                                            >
                                                {/* Gradient header for recommended */}
                                                {item.recommended && (
                                                    <div className="py-2 text-center text-white text-sm font-bold"
                                                        style={{ background: `linear-gradient(135deg, ${primary}, ${secondary})` }}>
                                                        الأكثر طلباً
                                                    </div>
                                                )}
                                                <div className="p-8">
                                                    <h3 className="text-xl font-bold mb-2" style={{ color: secondary }}>
                                                        {item.name || item.title}
                                                    </h3>
                                                    <div className="mb-6">
                                                        <span className="text-4xl font-extrabold lp-gradient-text"
                                                            style={{ backgroundImage: `linear-gradient(135deg, ${primary}, ${secondary})` }}>
                                                            {item.price}
                                                        </span>
                                                        {item.period && (
                                                            <span className="text-gray-400 text-sm mr-1"> / {item.period}</span>
                                                        )}
                                                    </div>
                                                    {item.features && (
                                                        <ul className="space-y-3 text-right mb-8">
                                                            {item.features.map((feature: string, fIndex: number) => (
                                                                <li key={fIndex} className="flex items-center gap-2 text-gray-600 text-sm">
                                                                    <span className="flex-shrink-0 w-5 h-5 rounded-full flex items-center justify-center text-xs text-white"
                                                                        style={{ background: `linear-gradient(135deg, ${primary}, ${accent})` }}>
                                                                        ✓
                                                                    </span>
                                                                    {feature}
                                                                </li>
                                                            ))}
                                                        </ul>
                                                    )}
                                                    {item.cta_text && (
                                                        <a
                                                            href={item.cta_url || '#'}
                                                            className="lp-cta-btn block w-full py-3 rounded-xl font-semibold text-center transition-all"
                                                            style={{
                                                                background: item.recommended ? `linear-gradient(135deg, ${primary}, ${secondary})` : 'transparent',
                                                                color: item.recommended ? '#ffffff' : primary,
                                                                border: item.recommended ? 'none' : `2px solid ${primary}`,
                                                                textDecoration: 'none',
                                                            }}
                                                        >
                                                            {item.cta_text}
                                                        </a>
                                                    )}
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>
                        </section>
                    )}

                    {/* ──── CUSTOM ──── */}
                    {section.section_type === 'custom' && (
                        <section className="lp-section py-24 px-6" style={section.style_overrides || {}}>
                            <div className="max-w-4xl mx-auto text-center">
                                <h2 className="lp-section-title lp-animate" style={{
                                    fontSize: '2.25rem', fontWeight: 700, marginBottom: '1.5rem',
                                    background: `linear-gradient(135deg, ${primary}, ${secondary})`,
                                    backgroundClip: 'text', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent',
                                }}>
                                    {section.content?.heading || section.section_key}
                                </h2>
                                {section.content?.description && (
                                    <p className="text-gray-500 leading-relaxed text-lg lp-animate lp-animate-delay-1">
                                        {section.content.description}
                                    </p>
                                )}
                            </div>
                        </section>
                    )}
                </div>
            ))}

            {/* ═══════════════ FOOTER ═══════════════ */}
            <footer style={{
                background: `linear-gradient(135deg, ${secondary} 0%, ${primary} 100%)`,
                color: '#ffffff',
            }}>
                {/* Gradient top border */}
                <div style={{ height: 3, background: `linear-gradient(90deg, ${accent}, ${primary}, ${accent})` }} />
                <div className="max-w-6xl mx-auto px-6 py-12">
                    <div className="flex flex-col md:flex-row items-center justify-between gap-6">
                        {/* Logo or Title */}
                        <div className="flex items-center gap-3">
                            {config.logo_url && config.logo_position === 'footer' && (
                                <img
                                    src={config.logo_url}
                                    alt="Logo"
                                    className="h-10 object-contain"
                                    style={{ filter: 'brightness(0) invert(1)' }}
                                />
                            )}
                            <span className="font-bold text-lg">{config.page_title || ''}</span>
                        </div>
                        {/* Copyright */}
                        <p style={{ color: 'rgba(255,255,255,0.7)' }} className="text-sm">
                            © {new Date().getFullYear()} جميع الحقوق محفوظة
                        </p>
                    </div>
                </div>
            </footer>
        </div>
    )
}
