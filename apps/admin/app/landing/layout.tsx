/**
 * Landing Page Layout
 * 
 * Isolates public-facing landing pages from the admin UI.
 * Resets admin theme, forces light mode, hides admin-only components,
 * and provides a clean rendering context for tenant landing pages.
 */

const landingLayoutStyles = `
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
    -webkit-font-smoothing: antialiased;
    -moz-osx-font-smoothing: grayscale;
    text-rendering: optimizeLegibility;
    overflow-x: hidden;
}
/* Allow landing page to control its own fonts */
.lp-root {
    font-family: var(--lp-body-font, 'Cairo', sans-serif) !important;
}
.lp-root * {
    font-family: inherit !important;
}
.lp-root h1, .lp-root h2, .lp-root h3, .lp-root h4, .lp-root h5, .lp-root h6 {
    font-family: var(--lp-heading-font, 'Cairo', sans-serif) !important;
}
/* Hide admin-only components */
[data-notification-banner],
[data-performance-monitor] {
    display: none !important;
}
/* Reset dark mode overrides */
.dark .dark\\:bg-background { background-color: #ffffff !important; }
.dark .dark\\:text-foreground { color: #1a1a1a !important; }
.dark .bg-background { background-color: rgb(249 250 251) !important; }
.dark .bg-muted { background-color: rgb(243 244 246) !important; }
.dark .text-muted-foreground { color: rgb(75 85 99) !important; }
.dark .text-muted-foreground { color: rgb(107 114 128) !important; }
.dark .text-foreground { color: rgb(55 65 81) !important; }
.dark .text-foreground { color: rgb(31 41 55) !important; }
.dark .text-primary { color: rgb(37 99 235) !important; }
.dark .text-warning { color: rgb(234 179 8) !important; }
.dark .bg-card text-card-foreground { background-color: #ffffff !important; }
.dark .border-border { border-color: rgb(229 231 235) !important; }
.dark .bg-black\\/60 { background-color: rgb(0 0 0 / 0.6) !important; }
/* Landing page selection color */
::selection {
    background-color: var(--lp-primary, #7038BE);
    color: #ffffff;
}
`

export default function LandingLayout({
    children,
}: {
    children: React.ReactNode
}) {
    return (
        <>
            <style suppressHydrationWarning>{landingLayoutStyles}</style>
            {children}
        </>
    )
}
