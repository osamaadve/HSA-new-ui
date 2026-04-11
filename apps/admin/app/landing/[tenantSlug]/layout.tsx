import type { Metadata } from 'next'

interface LayoutProps {
    children: React.ReactNode
    params: Promise<{ tenantSlug: string }>
}

/**
 * Generate SEO metadata for landing pages
 * Fetches config from API and applies page_title, meta_description, meta_keywords
 */
export async function generateMetadata({ params }: LayoutProps): Promise<Metadata> {
    const { tenantSlug } = await params
    
    try {
        // Fetch landing page config for SEO data
        const baseUrl = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000'
        const res = await fetch(`${baseUrl}/api/public/landing-page/${tenantSlug}`, {
            next: { revalidate: 60 }, // Cache for 60 seconds
        })
        
        if (!res.ok) {
            return {
                title: 'Landing Page',
                description: '',
            }
        }
        
        const data = await res.json()
        const config = data?.config
        
        if (!config) {
            return {
                title: 'Landing Page',
                description: '',
            }
        }
        
        // Build metadata from config
        const title = config.page_title || config.business_name || 'Landing Page'
        const description = config.meta_description || ''
        const keywords = config.meta_keywords?.join(', ') || ''
        const logoUrl = config.logo_url || ''
        
        // Use custom domain for canonical URL if available (§20.7)
        // Path-based routing: platformdomain.com/{tenantSlug} for tenants without custom domain
        const customDomain = config.tenant_custom_domain
        const canonicalUrl = customDomain
            ? `https://${customDomain}`
            : `${baseUrl}/${tenantSlug}`
        
        return {
            title,
            description,
            keywords: keywords || undefined,
            openGraph: {
                title,
                description,
                images: logoUrl ? [{ url: logoUrl, alt: title }] : [],
                type: 'website',
                locale: 'ar_SA',
                url: canonicalUrl,
            },
            twitter: {
                card: 'summary_large_image',
                title,
                description,
                images: logoUrl ? [logoUrl] : [],
            },
            robots: {
                index: config.status === 'published',
                follow: config.status === 'published',
            },
            alternates: {
                canonical: canonicalUrl,
            },
        }
    } catch (error) {
        console.error('Error fetching landing page metadata:', error)
        return {
            title: 'Landing Page',
            description: '',
        }
    }
}

export default async function TenantLandingLayout({ children, params }: LayoutProps) {
    // Generate JSON-LD structured data (§8.6)
    let jsonLd: Record<string, unknown> | null = null
    try {
        const { tenantSlug } = await params
        const baseUrl = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000'
        const res = await fetch(`${baseUrl}/api/public/landing-page/${tenantSlug}`, {
            next: { revalidate: 60 },
        })
        if (res.ok) {
            const data = await res.json()
            const config = data?.config
            const sections = data?.sections || []
            if (config) {
                const customDomain = config.tenant_custom_domain
                const siteUrl = customDomain ? `https://${customDomain}` : `${baseUrl}/${tenantSlug}`
                
                // Organization/LocalBusiness schema
                jsonLd = {
                    '@context': 'https://schema.org',
                    '@type': 'Organization',
                    name: config.page_title || config.tenant_name || tenantSlug,
                    url: siteUrl,
                    ...(config.logo_url ? { logo: config.logo_url } : {}),
                    ...(config.meta_description ? { description: config.meta_description } : {}),
                }

                // Add FAQ schema if FAQ section exists
                const faqSection = sections.find((s: { section_type: string; is_visible: boolean }) => s.section_type === 'faq' && s.is_visible)
                if (faqSection?.content?.items?.length > 0) {
                    jsonLd = {
                        '@context': 'https://schema.org',
                        '@graph': [
                            jsonLd,
                            {
                                '@type': 'FAQPage',
                                mainEntity: faqSection.content.items.map((item: { question: string; answer: string }) => ({
                                    '@type': 'Question',
                                    name: item.question,
                                    acceptedAnswer: {
                                        '@type': 'Answer',
                                        text: item.answer,
                                    },
                                })),
                            },
                        ],
                    }
                }
            }
        }
    } catch {
        // Non-critical — skip JSON-LD on error
    }

    return (
        <>
            {jsonLd && (
                <script
                    type="application/ld+json"
                    dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
                />
            )}
            {children}
        </>
    )
}
