import './globals.css'
import type { Metadata } from 'next'
import { headers } from 'next/headers'
import { Providers } from './providers'
import { TenantProvider } from '@/lib/tenant-context'
import { BrandingProvider } from '@/lib/branding/branding-context'
import { BrandingCssInjector } from '@/lib/branding/branding-css-injector'
import { NotificationPermissionBanner } from '@/components/notifications/notification-permission-banner'
import { PerformanceMonitorDisplay } from '@/components/shared/performance-monitor-display'

// FONTS: Using system fonts to avoid build-time network dependency on Google Fonts
// Google Fonts loaded via CSS @import in globals.css for runtime loading

// SECURITY: Static metadata - dynamic metadata handled via generateMetadata() if needed
export const metadata: Metadata = {
  title: 'منصة اينوفا | الادارة الذكية',
  description: 'منصة دعم متعددة المستأجرين مدعومة بالذكاء الاصطناعي',
  keywords: 'support, helpdesk, multi-tenant, admin, dashboard, اينوفا, دعم',
  authors: [{ name: 'Enova Platform' }],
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
  const tenantSlug = headersList.get('x-tenant-slug')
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
    slug: tenantSlug || '',
    schema_name: tenantSchema || '',
    mode: tenantMode as 'single' | 'multi' || 'single',
    subscription_tier: tenantTier || 'basic',
    settings: tenantSettings ? JSON.parse(decodeURIComponent(tenantSettings)) : {},
    features: tenantFeatures ? JSON.parse(decodeURIComponent(tenantFeatures)) : {},
    limits: tenantLimits ? JSON.parse(decodeURIComponent(tenantLimits)) : {},
  } : null

  // SECURITY FIX: Removed metadata mutation - favicon handled via <link> tag below
  // Dynamic title is set via document.title in client components if needed

  // Determine language and direction from branding defaults
  // These will be overridden by BrandingCssInjector on client side
  const defaultLang = 'ar' // Arabic by default based on platform
  const defaultDir = 'rtl' // RTL by default based on platform

  return (
    <html lang={defaultLang} dir={defaultDir} suppressHydrationWarning>
      <head>
        {/* Prevent flash of light mode - MUST run before any rendering */}
        <script
          dangerouslySetInnerHTML={{
            __html: `
              (function() {
                try {
                  // Theme initialization
                  var theme = localStorage.getItem('theme') || 'system';
                  var isDark = theme === 'dark' || (theme === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
                  if (isDark) {
                    document.documentElement.classList.add('dark');
                  } else {
                    document.documentElement.classList.remove('dark');
                  }
                  
                  // RTL/LTR initialization - prevent flash
                  var savedLang = localStorage.getItem('preferred-language') || 'ar';
                  var savedDir = localStorage.getItem('preferred-direction') || 'rtl';
                  var browserLang = navigator.language || 'en';
                  
                  // Auto-detect if Arabic browser
                  if (browserLang.startsWith('ar') && !localStorage.getItem('preferred-direction')) {
                    savedDir = 'rtl';
                    savedLang = 'ar';
                  }
                  
                  // Set initial direction and language on documentElement (always available)
                  document.documentElement.dir = savedDir;
                  document.documentElement.lang = savedLang;
                  
                  // Set body direction when body is available
                  if (document.body) {
                    document.body.dir = savedDir;
                  } else {
                    // Wait for DOM to be ready
                    document.addEventListener('DOMContentLoaded', function() {
                      if (document.body) {
                        document.body.dir = savedDir;
                      }
                    });
                  }
                } catch (e) {
                  console.error('Theme/RTL initialization error:', e);
                  // Fallback to RTL for Arabic platform
                  document.documentElement.dir = 'rtl';
                  document.documentElement.lang = 'ar';
                  if (document.body) {
                    document.body.dir = 'rtl';
                  }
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
        <meta name="theme-color" content="#7038BE" />
        <meta name="mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-status-bar-style" content="default" />
      </head>
      <body className="font-sans antialiased">
        <Providers>
          <BrandingProvider>
            <BrandingCssInjector />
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
          </BrandingProvider>
        </Providers>
      </body>
    </html>
  )
}
