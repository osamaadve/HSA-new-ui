import './globals.css'
import type { Metadata } from 'next'
import { headers } from 'next/headers'
import { Readex_Pro } from 'next/font/google'
import { Providers } from './providers'
import { TenantProvider } from '@/lib/tenant-context'
import { NotificationPermissionBanner } from '@/components/notifications/notification-permission-banner'
import { PerformanceMonitorDisplay } from '@/components/shared/performance-monitor-display'

const readexPro = Readex_Pro({
  subsets: ['arabic', 'latin'],
  variable: '--font-readex',
  display: 'swap',
})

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

  // Dynamic metadata based on tenant
  if (tenantData) {
    metadata.title = `${tenantData.name} - HSA Dashboard`
    if (tenantData.settings?.branding?.favicon) {
      // @ts-ignore - Dynamic metadata assignment
      metadata.icons = {
        icon: tenantData.settings.branding.favicon,
      }
    }
  }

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


        {/* Google Fonts for landing page editor preview */}
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link 
          href="https://fonts.googleapis.com/css2?family=Cairo:wght@300;400;500;600;700;800&family=Tajawal:wght@300;400;500;700&family=Almarai:wght@300;400;700;800&family=Noto+Sans+Arabic:wght@300;400;500;600;700&family=Inter:wght@300;400;500;600;700&family=Poppins:wght@300;400;500;600;700&family=Open+Sans:wght@300;400;500;600;700&family=Roboto:wght@300;400;500;700&display=swap" 
          rel="stylesheet" 
        />

        {/* Security headers via meta tags */}
        <meta httpEquiv="X-Content-Type-Options" content="nosniff" />
        <meta httpEquiv="Referrer-Policy" content="strict-origin-when-cross-origin" />

        {/* PWA meta tags */}
        <meta name="theme-color" content="#3b82f6" />
        <meta name="mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-status-bar-style" content="default" />
      </head>
      <body className={`font-sans antialiased ${readexPro.variable}`}>
        <Providers>
          <TenantProvider initialTenant={tenantData}>
            {children}
            <div data-notification-banner>
              <NotificationPermissionBanner />
            </div>
            <div data-performance-monitor>
              <PerformanceMonitorDisplay />
            </div>
          </TenantProvider>
        </Providers>
      </body>
    </html>
  )
}
