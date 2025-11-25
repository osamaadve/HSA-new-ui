import './globals.css'
import type { Metadata } from 'next'
import { Inter } from 'next/font/google'
import { headers } from 'next/headers'
import { Providers } from './providers'
import { TenantProvider } from '@/lib/tenant-context'

const inter = Inter({ subsets: ['latin'] })

export const metadata: Metadata = {
  title: 'HSA Admin Dashboard',
  description: 'Multi-tenant Help Support Assistant Admin Dashboard',
  keywords: 'support, helpdesk, multi-tenant, admin, dashboard',
  authors: [{ name: 'HSA Team' }],
  viewport: 'width=device-width, initial-scale=1, maximum-scale=1',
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

  // Parse tenant data
  const tenantData = tenantId ? {
    id: tenantId,
    name: tenantName || '',
    schema_name: tenantSchema || '',
    mode: tenantMode as 'single' | 'multi' || 'single',
    subscription_tier: tenantTier || 'basic',
    settings: tenantSettings ? JSON.parse(tenantSettings) : {},
    features: tenantFeatures ? JSON.parse(tenantFeatures) : {},
    limits: tenantLimits ? JSON.parse(tenantLimits) : {},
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
        
        {/* Preload critical resources */}
        <link rel="preload" href="/fonts/inter.woff2" as="font" type="font/woff2" crossOrigin="anonymous" />
        
        {/* Security headers via meta tags */}
        <meta httpEquiv="X-Content-Type-Options" content="nosniff" />
        <meta httpEquiv="Referrer-Policy" content="strict-origin-when-cross-origin" />
        
        {/* PWA meta tags */}
        <meta name="theme-color" content="#3b82f6" />
        <meta name="mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-status-bar-style" content="default" />
        
        {/* Analytics and tracking */}
        {process.env.NEXT_PUBLIC_ANALYTICS_ID && (
          <>
            <script
              async
              src={`https://www.googletagmanager.com/gtag/js?id=${process.env.NEXT_PUBLIC_ANALYTICS_ID}`}
            />
            <script
              dangerouslySetInnerHTML={{
                __html: `
                  window.dataLayer = window.dataLayer || [];
                  function gtag(){dataLayer.push(arguments);}
                  gtag('js', new Date());
                  gtag('config', '${process.env.NEXT_PUBLIC_ANALYTICS_ID}', {
                    tenant_id: '${tenantData?.id || 'unknown'}',
                    tenant_name: '${tenantData?.name || 'unknown'}',
                  });
                `,
              }}
            />
          </>
        )}
      </head>
      <body className={`${inter.className} antialiased`}>
        <Providers>
          <TenantProvider initialTenant={tenantData}>
            {/* Main application content */}
            <div id="root" className="min-h-screen bg-background">
              {children}
            </div>
            
            {/* Toast notifications container */}
            <div id="toast-container" className="fixed top-4 right-4 z-50 space-y-2" />
            
            {/* Modal container */}
            <div id="modal-container" />
            
            {/* Loading overlay container */}
            <div id="loading-overlay" />
          </TenantProvider>
        </Providers>
        
        {/* Global error boundary and dev tools */}
        {process.env.NODE_ENV === 'development' && (
          <div id="dev-tools" className="fixed bottom-4 left-4 z-50">
            <details className="bg-black text-white p-2 rounded text-xs max-w-xs">
              <summary className="cursor-pointer">Debug Info</summary>
              <div className="mt-2 space-y-1">
                <div>Tenant: {tenantData?.name || 'None'}</div>
                <div>Schema: {tenantData?.schema_name || 'None'}</div>
                <div>Mode: {tenantData?.mode || 'None'}</div>
                <div>Tier: {tenantData?.subscription_tier || 'None'}</div>
                <div>Environment: {process.env.NODE_ENV}</div>
              </div>
            </details>
          </div>
        )}
        
        {/* Service worker registration */}
        <script
          dangerouslySetInnerHTML={{
            __html: `
              if ('serviceWorker' in navigator) {
                window.addEventListener('load', function() {
                  navigator.serviceWorker.register('/sw.js');
                });
              }
            `,
          }}
        />
      </body>
    </html>
  )
}
