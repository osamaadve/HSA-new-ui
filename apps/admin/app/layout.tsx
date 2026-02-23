import './globals.css'
import type { Metadata } from 'next'
import { headers } from 'next/headers'
import { Readex_Pro, Cairo, Tajawal, Almarai, Noto_Sans_Arabic, Inter, Poppins, Open_Sans, Roboto } from 'next/font/google'
import { Providers } from './providers'
import { TenantProvider } from '@/lib/tenant-context'
import { NotificationPermissionBanner } from '@/components/notifications/notification-permission-banner'
import { PerformanceMonitorDisplay } from '@/components/shared/performance-monitor-display'

// PERFORMANCE: Using next/font/google for all fonts instead of <link> tags
const readexPro = Readex_Pro({
  subsets: ['arabic', 'latin'],
  variable: '--font-readex',
  display: 'swap',
})

// Landing page fonts - loaded via next/font for optimization
const cairo = Cairo({
  subsets: ['arabic', 'latin'],
  variable: '--font-cairo',
  display: 'swap',
})

const tajawal = Tajawal({
  subsets: ['arabic', 'latin'],
  weight: ['300', '400', '500', '700'],
  variable: '--font-tajawal',
  display: 'swap',
})

const almarai = Almarai({
  subsets: ['arabic'],
  weight: ['300', '400', '700', '800'],
  variable: '--font-almarai',
  display: 'swap',
})

const notoSansArabic = Noto_Sans_Arabic({
  subsets: ['arabic'],
  variable: '--font-noto-arabic',
  display: 'swap',
})

const inter = Inter({
  subsets: ['latin'],
  variable: '--font-inter',
  display: 'swap',
})

const poppins = Poppins({
  subsets: ['latin'],
  weight: ['300', '400', '500', '600', '700'],
  variable: '--font-poppins',
  display: 'swap',
})

const openSans = Open_Sans({
  subsets: ['latin'],
  variable: '--font-open-sans',
  display: 'swap',
})

const roboto = Roboto({
  subsets: ['latin'],
  weight: ['300', '400', '500', '700'],
  variable: '--font-roboto',
  display: 'swap',
})

// SECURITY: Static metadata - dynamic metadata handled via generateMetadata() if needed
export const metadata: Metadata = {
  title: 'HSA Admin Dashboard',
  description: 'Multi-tenant Help Support Assistant Admin Dashboard',
  keywords: 'support, helpdesk, multi-tenant, admin, dashboard',
  authors: [{ name: 'HSA Team' }],
}

export const viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  // Get tenant information from middleware headers
  const headersList = headers()
  const tenantId = headersList.get('x-tenant-id')
  const tenantName = headersList.get('x-tenant-name')
  const tenantSchema = headersList.get('x-tenant-schema')
  const tenantMode = headersList.get('x-tenant-mode')
  const tenantTier = headersList.get('x-tenant-tier')
  const tenantSettings = headersList.get('x-tenant-settings')
  const tenantFeatures = headersList.get('x-tenant-features')
  const tenantLimits = headersList.get('x-tenant-limits')

  // Parse tenant data (headers are URL-encoded to support non-ASCII characters)
  const tenantData = tenantId ? {
    id: tenantId,
    name: tenantName ? decodeURIComponent(tenantName) : '',
    schema_name: tenantSchema || '',
    mode: tenantMode as 'single' | 'multi' || 'single',
    subscription_tier: tenantTier || 'basic',
    settings: tenantSettings ? JSON.parse(decodeURIComponent(tenantSettings)) : {},
    features: tenantFeatures ? JSON.parse(decodeURIComponent(tenantFeatures)) : {},
    limits: tenantLimits ? JSON.parse(decodeURIComponent(tenantLimits)) : {},
  } : null

  // SECURITY FIX: Removed metadata mutation - favicon handled via <link> tag below
  // Dynamic title is set via document.title in client components if needed

  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        {/* Prevent flash of light mode - MUST run before any rendering */}
        <script
          dangerouslySetInnerHTML={{
            __html: `
              (function() {
                try {
                  var theme = localStorage.getItem('theme') || 'system';
                  var isDark = theme === 'dark' || (theme === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
                  if (isDark) {
                    document.documentElement.classList.add('dark');
                  } else {
                    document.documentElement.classList.remove('dark');
                  }
                } catch (e) {
                  console.error('Theme initialization error:', e);
                }
              })();
            `,
          }}
        />

        {/* Dynamic favicon based on tenant branding */}
        {tenantData?.settings?.branding?.favicon && (
          <link rel="icon" href={tenantData.settings.branding.favicon} />
        )}

        {/* Custom CSS variables for tenant branding */}
        {tenantData?.settings?.branding?.primaryColor && (
          <style>{`
            :root {
              --tenant-primary: ${tenantData.settings.branding.primaryColor};
              --tenant-secondary: ${tenantData.settings.branding.secondaryColor || tenantData.settings.branding.primaryColor};
            }
          `}</style>
        )}

        {/* Prevent flash of unstyled content */}
        <style>{`
          /* Smooth transition for theme changes */
          html {
            color-scheme: light dark;
          }
          
          /* Prevent layout shift during hydration */
          body {
            visibility: visible;
            opacity: 1;
            transition: opacity 0.1s ease-in-out;
          }
          
          /* Show content after hydration */
          body:not(.hydrated) {
            opacity: 0.99;
          }
        `}</style>


        {/* PERFORMANCE: Google Fonts now loaded via next/font/google - no render-blocking <link> */}

        {/* Security headers via meta tags */}
        <meta httpEquiv="X-Content-Type-Options" content="nosniff" />
        <meta httpEquiv="Referrer-Policy" content="strict-origin-when-cross-origin" />

        {/* PWA meta tags */}
        <meta name="theme-color" content="#3b82f6" />
        <meta name="mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-status-bar-style" content="default" />
      </head>
      <body className={`font-sans antialiased ${readexPro.variable} ${cairo.variable} ${tajawal.variable} ${almarai.variable} ${notoSansArabic.variable} ${inter.variable} ${poppins.variable} ${openSans.variable} ${roboto.variable}`}>
        <Providers>
          <TenantProvider initialTenant={tenantData}>
            {children}
            <div data-notification-banner>
              <NotificationPermissionBanner />
            </div>
            {/* SECURITY: Only render performance monitor in development */}
            {process.env.NODE_ENV === 'development' && (
              <div data-performance-monitor>
                <PerformanceMonitorDisplay />
              </div>
            )}
          </TenantProvider>
        </Providers>
      </body>
    </html>
  )
}
