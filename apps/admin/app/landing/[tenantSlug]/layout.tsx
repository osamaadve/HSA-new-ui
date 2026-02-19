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
                canonical: `${baseUrl}/landing/${tenantSlug}`,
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

export default async function TenantLandingLayout({ children }: LayoutProps) {
    return <>{children}</>
}
