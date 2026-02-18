'use client'

/**
 * Landing Page Layout
 * 
 * Isolates public-facing landing pages from the admin UI.
 * Resets admin theme, forces light mode, hides admin-only components,
 * and provides a clean rendering context for tenant landing pages.
 */
export default function LandingLayout({
    children,
}: {
    children: React.ReactNode
}) {
    return (
        <>
            <style>{`
                /* Force light mode */
                html.dark { color-scheme: light !important; }
                html.dark body {
                    background-color: #ffffff !important;
                    color: #1a1a1a !important;
                }
                html {
                    scroll-behavior: smooth;
                }
                body {
                    background-color: #ffffff !important;
                    color: #1a1a1a !important;
                    font-family: inherit;
                    -webkit-font-smoothing: antialiased;
                    -moz-osx-font-smoothing: grayscale;
                    text-rendering: optimizeLegibility;
                    overflow-x: hidden;
                }
                /* Hide admin-only components */
                [data-notification-banner],
                [data-performance-monitor] {
                    display: none !important;
                }
                /* Reset dark mode overrides */
                .dark .dark\\:bg-background { background-color: #ffffff !important; }
                .dark .dark\\:text-foreground { color: #1a1a1a !important; }
                .dark .bg-gray-50 { background-color: rgb(249 250 251) !important; }
                .dark .bg-gray-100 { background-color: rgb(243 244 246) !important; }
                .dark .text-gray-600 { color: rgb(75 85 99) !important; }
                .dark .text-gray-500 { color: rgb(107 114 128) !important; }
                .dark .text-gray-700 { color: rgb(55 65 81) !important; }
                .dark .text-gray-800 { color: rgb(31 41 55) !important; }
                .dark .text-blue-600 { color: rgb(37 99 235) !important; }
                .dark .text-yellow-500 { color: rgb(234 179 8) !important; }
                .dark .bg-white { background-color: #ffffff !important; }
                .dark .border-gray-200 { border-color: rgb(229 231 235) !important; }
                .dark .bg-black\\/60 { background-color: rgb(0 0 0 / 0.6) !important; }

                /* Landing page selection color */
                ::selection {
                    background-color: var(--lp-primary, #3B82F6);
                    color: #ffffff;
                }
            `}</style>
            <div className="landing-page-root" style={{ isolation: 'isolate' }}>
                {children}
            </div>
        </>
    )
}
