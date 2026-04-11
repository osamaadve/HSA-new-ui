/**
 * Landing Page Global Styles
 * CSS animations, utilities, and keyframes for tenant landing pages
 */

export const landingStyles = `
  /* Base light-mode fallbacks (overridden by generateLandingCssVariables) */
  .lp-root {
    --lp-primary: 267 55% 48%;
    --lp-primary-hex: #7038BE;
    --lp-primary-rgb: 112, 56, 190;
    --lp-secondary: 177 52% 50%;
    --lp-secondary-hex: #42C4BE;
    --lp-secondary-rgb: 66, 196, 190;
    --lp-accent: 234 64% 57%;
    --lp-accent-hex: #4F5BD5;
    --lp-bg: #FAFAFA;
    --lp-text: #0A0A0A;
    --lp-text-muted: #737373;
    --lp-card-bg: #FFFFFF;
    --lp-border: 0 0% 90%;
    --lp-border-hex: #E5E5E5;
    --lp-border-color: #E5E5E5;
    --lp-shadow-subtle: 0 1px 3px hsl(267 55% 48% / 0.04), 0 4px 12px hsl(267 55% 48% / 0.06);
    --lp-shadow-medium: 0 4px 6px -2px hsl(267 55% 48% / 0.04), 0 12px 40px -8px hsl(267 55% 48% / 0.08), 0 24px 64px -16px hsl(267 55% 48% / 0.06);
    --lp-shadow-strong: 0 4px 6px -2px hsl(267 55% 48% / 0.06), 0 20px 60px -8px hsl(267 55% 48% / 0.12), 0 8px 20px -4px hsl(267 55% 48% / 0.08);
  }

  /* Dark mode base styles — uses CSS variable overrides from generateLandingCssVariables */
  .lp-dark {
    background-color: var(--lp-bg);
    color: var(--lp-text);
  }
  .lp-dark .lp-card {
    background: var(--lp-card-bg);
    border-color: var(--lp-border-hex);
  }
  .lp-dark .lp-glass {
    background: hsl(var(--lp-surface, 0 0% 10%) / 0.85);
    backdrop-filter: blur(16px) saturate(180%);
    -webkit-backdrop-filter: blur(16px) saturate(180%);
    border-color: hsl(0 0% 100% / 0.1);
  }
  .lp-dark .text-muted-foreground {
    color: var(--lp-text-muted);
  }
  .lp-dark .text-foreground {
    color: var(--lp-text);
  }
  .lp-dark .bg-card,
  .lp-dark .bg-card.text-card-foreground {
    background-color: var(--lp-card-bg);
  }
  .lp-dark .bg-background,
  .lp-dark .bg-muted {
    background-color: var(--lp-background-hex, #0A0A0A);
  }
  .lp-dark .border-border-subtle,
  .lp-dark .border-border {
    border-color: var(--lp-border-hex);
  }
  .lp-dark .lp-section-divider {
    background: linear-gradient(90deg, transparent, hsl(var(--lp-primary) / 0.15), transparent);
  }
  .lp-dark .hover\\:bg-muted:hover {
    background-color: var(--lp-background-hex, #141414);
  }
  .lp-dark .hover\\:bg-background:hover {
    background-color: var(--lp-background-hex, #0A0A0A);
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

  .lp-animate { animation: fadeInUp 0.4s cubic-bezier(0.16, 1, 0.3, 1) forwards; opacity: 0; }
  .lp-animate-delay-1 { animation-delay: 0.1s; }
  .lp-animate-delay-2 { animation-delay: 0.2s; }
  .lp-animate-delay-3 { animation-delay: 0.3s; }
  .lp-animate-delay-4 { animation-delay: 0.4s; }
  .lp-animate-delay-5 { animation-delay: 0.5s; }

  /* Slide-right animation variant */
  .lp-slide-right { animation-name: slideInRight; }

  /* Scale animation variant */
  @keyframes scaleIn {
    from { opacity: 0; transform: scale(0.9); }
    to { opacity: 1; transform: scale(1); }
  }
  .lp-scale { animation-name: scaleIn; }

  /* ═══ Preview focus highlight ═══ */
  @keyframes lpFocusRing {
    0% { box-shadow: 0 0 0 0 hsl(var(--lp-primary) / 0.5); }
    40% { box-shadow: 0 0 0 6px hsl(var(--lp-primary) / 0.25); }
    100% { box-shadow: 0 0 0 0 hsl(var(--lp-primary) / 0); }
  }
  .lp-preview-focus {
    animation: lpFocusRing 1.2s ease-out;
    border-radius: var(--lp-border-radius, 0.5rem);
  }

  /* ═══ Phase 2: Scroll-reveal system ═══ */
  .lp-reveal {
    opacity: 0;
    transform: translateY(32px);
    transition: opacity 0.7s cubic-bezier(0.16, 1, 0.3, 1), transform 0.7s cubic-bezier(0.16, 1, 0.3, 1);
  }
  .lp-reveal.lp-revealed {
    opacity: 1;
    transform: translateY(0);
  }

  /* Stagger children inside a revealed section */
  .lp-stagger > * {
    opacity: 0;
    transform: translateY(24px);
    transition: opacity 0.5s cubic-bezier(0.16, 1, 0.3, 1), transform 0.5s cubic-bezier(0.16, 1, 0.3, 1);
  }
  .lp-revealed .lp-stagger > *:nth-child(1) { transition-delay: 0.05s; }
  .lp-revealed .lp-stagger > *:nth-child(2) { transition-delay: 0.1s; }
  .lp-revealed .lp-stagger > *:nth-child(3) { transition-delay: 0.15s; }
  .lp-revealed .lp-stagger > *:nth-child(4) { transition-delay: 0.2s; }
  .lp-revealed .lp-stagger > *:nth-child(5) { transition-delay: 0.25s; }
  .lp-revealed .lp-stagger > *:nth-child(6) { transition-delay: 0.3s; }
  .lp-revealed .lp-stagger > *:nth-child(7) { transition-delay: 0.35s; }
  .lp-revealed .lp-stagger > *:nth-child(8) { transition-delay: 0.4s; }
  .lp-revealed .lp-stagger > *:nth-child(9) { transition-delay: 0.45s; }
  .lp-revealed .lp-stagger > * {
    opacity: 1;
    transform: translateY(0);
  }
  /* Only apply stagger when parent is NOT revealed yet */
  .lp-reveal:not(.lp-revealed) .lp-stagger > * {
    opacity: 0;
    transform: translateY(24px);
  }

  /* Shimmer effect for CTA buttons */
  @keyframes shimmer {
    0% { background-position: -200% center; }
    100% { background-position: 200% center; }
  }
  .lp-cta-shimmer {
    position: relative;
    overflow: hidden;
  }
  .lp-cta-shimmer::after {
    content: '';
    position: absolute;
    inset: 0;
    background: linear-gradient(
      90deg,
      transparent 0%,
      hsla(0, 0%, 100%, 0.15) 50%,
      transparent 100%
    );
    background-size: 200% 100%;
    animation: shimmer 3s ease-in-out infinite;
    pointer-events: none;
  }

  /* Glow ring on hover for primary buttons */
  .lp-glow-hover {
    transition: box-shadow 0.3s ease, transform 0.3s ease;
  }
  .lp-glow-hover:hover {
    box-shadow: 0 0 20px hsl(var(--lp-primary) / 0.3), 0 0 60px hsl(var(--lp-primary) / 0.15);
    transform: translateY(-2px);
  }

  /* Header scroll transition classes */
  .lp-header-scrolled {
    background: var(--lp-card-bg) !important;
    border-bottom: 1px solid var(--lp-border-hex) !important;
    box-shadow: var(--lp-shadow-subtle) !important;
  }
  .lp-dark .lp-header-scrolled {
    background: var(--lp-card-bg) !important;
    border-bottom: 1px solid var(--lp-border-hex) !important;
  }

  .lp-glass {
    background: hsl(var(--lp-surface, 0 0% 100%) / 0.7);
    backdrop-filter: blur(16px) saturate(180%);
    -webkit-backdrop-filter: blur(16px) saturate(180%);
    border: 1px solid hsl(0 0% 100% / 0.3);
  }
  .lp-glass-strong {
    background: hsl(var(--lp-surface, 0 0% 100%) / 0.85);
    backdrop-filter: blur(24px) saturate(200%);
    -webkit-backdrop-filter: blur(24px) saturate(200%);
    border: 1px solid hsl(0 0% 100% / 0.4);
  }
  .lp-glass-subtle {
    background: hsl(var(--lp-background, 0 0% 98%) / 0.5);
    backdrop-filter: blur(8px);
    -webkit-backdrop-filter: blur(8px);
    border: 1px solid hsl(0 0% 100% / 0.2);
  }

  .lp-card {
    background: var(--lp-card-bg, #ffffff);
    border: 1px solid var(--lp-border-hex, #E5E5E5);
    border-radius: var(--lp-card-radius, 0.5rem);
    box-shadow: var(--lp-shadow-medium);
    transition: all 0.4s cubic-bezier(0.16, 1, 0.3, 1);
  }
  .lp-card:hover {
    transform: translateY(-3px);
    box-shadow: var(--lp-shadow-strong);
  }

  .lp-section {
    position: relative;
    overflow: hidden;
    padding-top: var(--lp-section-padding, 6rem);
    padding-bottom: var(--lp-section-padding, 6rem);
  }

  .lp-container {
    max-width: var(--lp-container-width, 72rem);
    margin-inline: auto;
  }

  /* Glass dark variant — for sections with gradient/dark backgrounds */
  .lp-glass-dark {
    background: hsla(0, 0%, 0%, 0.25);
    backdrop-filter: blur(16px) saturate(180%);
    -webkit-backdrop-filter: blur(16px) saturate(180%);
    border: 1px solid hsla(0, 0%, 100%, 0.12);
    border-radius: var(--lp-card-radius, 0.5rem);
  }

  /* Badge utility — for product/pricing badges */
  .lp-badge {
    display: inline-flex;
    align-items: center;
    padding: 0.125rem 0.5rem;
    font-size: 0.75rem;
    font-weight: 600;
    border-radius: 9999px;
    background: linear-gradient(135deg, var(--lp-primary-hex, #7038BE), var(--lp-secondary-hex, #42C4BE));
    color: #fff;
  }

  /* Border-radius utilities driven by theme */
  .lp-rounded { border-radius: var(--lp-border-radius, 0.5rem); }
  .lp-rounded-lg { border-radius: calc(var(--lp-border-radius, 0.5rem) * 2); }
  .lp-rounded-full { border-radius: 9999px; }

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
    background: linear-gradient(90deg, transparent, hsl(var(--lp-primary) / 0.15), transparent);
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

  /* ═══ Dark-mode-aware utility classes (§7.5) ═══ */

  /* Gradient heading text — uses theme colors, stays visible in dark mode */
  .lp-heading-gradient {
    background: linear-gradient(135deg, var(--lp-primary-hex), var(--lp-secondary-hex));
    background-clip: text;
    -webkit-background-clip: text;
    -webkit-text-fill-color: transparent;
  }

  /* Solid heading — single primary color, no gradient */
  .lp-heading-solid {
    color: var(--lp-primary-hex);
    -webkit-text-fill-color: var(--lp-primary-hex);
  }

  /* Underline heading accent — decorative underline below heading */
  .lp-heading-underline {
    padding-bottom: 1rem;
    position: relative;
  }
  .lp-heading-underline::after {
    content: '';
    position: absolute;
    bottom: 0;
    left: 50%;
    transform: translateX(-50%);
    width: 60px;
    height: 3px;
    background: linear-gradient(90deg, var(--lp-primary-hex), var(--lp-secondary-hex));
    border-radius: 2px;
  }

  /* Per-section column override — applied via --lp-section-columns CSS var */
  .lp-container[style*="--lp-section-columns"] .grid {
    grid-template-columns: repeat(var(--lp-section-columns), minmax(0, 1fr)) !important;
  }

  /* Card variant overrides — per-section */
  .lp-card-flat {
    background: var(--lp-card-bg);
    border: none;
    box-shadow: none;
    border-radius: var(--lp-card-radius);
  }
  .lp-card-outlined {
    background: var(--lp-card-bg);
    border: 1px solid var(--lp-border-hex);
    box-shadow: none;
    border-radius: var(--lp-card-radius);
  }

  /* Text colored with theme secondary — auto-adjusts in dark mode */
  .lp-text-primary { color: var(--lp-primary-hex); }
  .lp-text-secondary { color: var(--lp-secondary-hex); }
  .lp-text-accent { color: var(--lp-accent-hex); }
  .lp-text-body { color: var(--lp-text); }
  .lp-text-body-muted { color: var(--lp-text-muted); }

  /* Icon container with subtle theme background */
  .lp-icon-bg {
    background: linear-gradient(135deg, rgba(var(--lp-primary-rgb, 59, 130, 246), 0.08), rgba(var(--lp-secondary-rgb, 30, 64, 175), 0.08));
    color: var(--lp-primary-hex);
  }
  .lp-dark .lp-icon-bg {
    background: linear-gradient(135deg, rgba(var(--lp-primary-rgb, 59, 130, 246), 0.2), rgba(var(--lp-secondary-rgb, 30, 64, 175), 0.2));
  }

  /* Interactive icon — inherits theme color with hover effect */
  .lp-icon-interactive {
    color: var(--lp-text, currentColor);
    transition: color 0.3s ease, transform 0.3s cubic-bezier(0.16, 1, 0.3, 1);
  }
  .lp-icon-interactive:hover {
    color: var(--lp-primary-hex);
    transform: scale(1.1);
  }
  .lp-dark .lp-icon-interactive {
    color: var(--lp-text, #E5E5E5);
  }
  .lp-dark .lp-icon-interactive:hover {
    color: var(--lp-secondary-hex);
  }

  /* Section with light gradient background */
  .lp-section-bg-light {
    background: linear-gradient(180deg, var(--lp-bg) 0%, rgba(var(--lp-primary-rgb, 59, 130, 246), 0.03) 100%);
  }
  .lp-dark .lp-section-bg-light {
    background: linear-gradient(180deg, var(--lp-bg) 0%, rgba(var(--lp-primary-rgb, 59, 130, 246), 0.08) 100%);
  }

  /* Card subtext — muted in light, slightly brighter in dark */
  .lp-dark .text-gray-400 { color: var(--lp-text-muted); }
  .lp-dark .text-gray-300 { color: var(--lp-text); }

  /* FAQ accordion in dark mode */
  .lp-dark .lp-accordion-content p { color: var(--lp-text-muted); }

  /* Contact form — tenant-isolated styles (override platform theme) */
  .lp-root input,
  .lp-root textarea {
    background-color: var(--lp-card-bg, #FFFFFF);
    color: var(--lp-text, #0A0A0A);
    border-color: var(--lp-border-hex, #E5E5E5);
  }
  .lp-root input::placeholder,
  .lp-root textarea::placeholder {
    color: var(--lp-text-muted, #737373);
  }
  .lp-root label {
    color: var(--lp-text, #0A0A0A);
  }
  .lp-root input:focus,
  .lp-root textarea:focus {
    border-color: var(--lp-primary-hex);
    box-shadow: 0 0 0 3px hsl(var(--lp-primary) / 0.15);
  }

  /* Contact form — dark mode overrides */
  .lp-dark input, .lp-dark textarea {
    background-color: var(--lp-card-bg);
    color: var(--lp-text);
    border-color: var(--lp-border-hex);
  }
  .lp-dark label { color: var(--lp-text); }

  /* Focus ring for interactive elements (§P7) */
  .lp-root button:focus-visible,
  .lp-root a:focus-visible,
  .lp-root input:focus-visible,
  .lp-root textarea:focus-visible {
    outline: 2px solid hsl(var(--lp-primary) / 0.8);
    outline-offset: 2px;
    border-radius: 4px;
  }

  /* Gradient CTA button — uses theme vars */
  .lp-btn-gradient {
    background: linear-gradient(135deg, var(--lp-primary-hex), var(--lp-secondary-hex));
    color: var(--lp-primary-foreground, #ffffff);
  }

  @media (max-width: 768px) {
    .lp-hero-title { font-size: 2.25rem !important; }
    .lp-section-title { font-size: 1.75rem !important; }
  }

  /* ═══════════════════════════════════════════════════════════
     PREMIUM DESIGN SYSTEM — Phase 1
     Gradient borders, spotlight hover, grain, mesh gradients,
     animated icons, magnetic buttons, premium cards
     ═══════════════════════════════════════════════════════════ */

  /* ── Animated gradient border card ── */
  @property --lp-border-angle {
    syntax: '<angle>';
    initial-value: 0deg;
    inherits: false;
  }
  @keyframes lp-border-spin {
    to { --lp-border-angle: 360deg; }
  }

  .lp-card-premium {
    position: relative;
    background: var(--lp-card-bg, #ffffff);
    border: none !important;
    border-radius: var(--lp-card-radius, 0.75rem);
    padding: 2rem;
    overflow: hidden;
    transition: transform 0.5s cubic-bezier(0.16, 1, 0.3, 1), box-shadow 0.5s cubic-bezier(0.16, 1, 0.3, 1);
  }
  .lp-card-premium::before {
    content: '';
    position: absolute;
    inset: 0;
    border-radius: inherit;
    padding: 1.5px;
    background: conic-gradient(
      from var(--lp-border-angle, 0deg),
      transparent 25%,
      var(--lp-primary-hex) 50%,
      var(--lp-secondary-hex) 75%,
      transparent 100%
    );
    -webkit-mask: linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0);
    -webkit-mask-composite: xor;
    mask-composite: exclude;
    animation: lp-border-spin 4s linear infinite;
    opacity: 0;
    transition: opacity 0.5s ease;
  }
  .lp-card-premium:hover::before {
    opacity: 1;
  }
  .lp-card-premium:hover {
    transform: translateY(-6px);
    box-shadow: 0 20px 60px -12px hsl(var(--lp-primary) / 0.15), 0 8px 24px -8px hsl(var(--lp-primary) / 0.1);
  }

  /* ── Spotlight / cursor glow effect ── */
  .lp-card-spotlight {
    position: relative;
    overflow: hidden;
  }
  .lp-card-spotlight::after {
    content: '';
    position: absolute;
    width: 300px;
    height: 300px;
    border-radius: 50%;
    background: radial-gradient(circle, hsl(var(--lp-primary) / 0.08) 0%, transparent 70%);
    pointer-events: none;
    transform: translate(-50%, -50%);
    left: var(--lp-mouse-x, 50%);
    top: var(--lp-mouse-y, 50%);
    opacity: 0;
    transition: opacity 0.4s ease;
  }
  .lp-card-spotlight:hover::after {
    opacity: 1;
  }

  /* ── Card hover effect variants ── */
  .lp-hover-lift:hover { transform: translateY(-8px); box-shadow: 0 24px 64px -12px hsl(var(--lp-primary) / 0.18); }
  .lp-hover-glow:hover { box-shadow: 0 0 32px hsl(var(--lp-primary) / 0.25), 0 0 64px hsl(var(--lp-secondary) / 0.1); }
  .lp-hover-tilt { transition: transform 0.5s cubic-bezier(0.16, 1, 0.3, 1), box-shadow 0.5s ease; }
  .lp-hover-tilt:hover { transform: perspective(800px) rotateY(-4deg) rotateX(2deg) translateY(-4px); box-shadow: 0 20px 40px -12px hsl(var(--lp-primary) / 0.12); }
  .lp-hover-border-glow { position: relative; }
  .lp-hover-border-glow::before {
    content: '';
    position: absolute;
    inset: -2px;
    border-radius: inherit;
    background: linear-gradient(135deg, var(--lp-primary-hex), var(--lp-secondary-hex), var(--lp-accent-hex));
    z-index: -1;
    opacity: 0;
    transition: opacity 0.4s ease;
  }
  .lp-hover-border-glow:hover::before { opacity: 1; }
  .lp-hover-border-glow:hover { border-color: transparent !important; }

  /* ── Icon style variants ── */
  .lp-icon-circle {
    border-radius: 50% !important;
  }
  .lp-icon-square {
    border-radius: calc(var(--lp-border-radius, 0.5rem) * 0.5) !important;
  }
  .lp-icon-gradient {
    background: linear-gradient(135deg, var(--lp-primary-hex), var(--lp-secondary-hex)) !important;
    color: #fff !important;
  }
  .lp-icon-glow {
    box-shadow: 0 0 20px hsl(var(--lp-primary) / 0.3), 0 0 40px hsl(var(--lp-primary) / 0.1);
  }
  .lp-icon-outlined {
    background: transparent !important;
    border: 2px solid var(--lp-primary-hex);
    color: var(--lp-primary-hex);
  }

  /* ── List layout for services/products ── */
  .lp-list-layout {
    display: flex !important;
    flex-direction: column;
    gap: 1rem;
  }
  .lp-list-layout > * {
    display: grid;
    grid-template-columns: auto 1fr;
    text-align: start !important;
    gap: 1rem;
    align-items: center;
    padding: 1.25rem 1.5rem !important;
  }
  .lp-list-layout .lp-icon-premium {
    margin: 0 !important;
  }

  /* ── Gap size variants ── */
  .lp-gap-tight { gap: 1rem !important; }
  .lp-gap-normal { gap: 1.5rem !important; }
  .lp-gap-loose { gap: 2.5rem !important; }

  /* ── Card entrance keyframes ── */
  @keyframes lp-entrance-fade-up {
    from { opacity: 0; transform: translateY(32px); }
    to   { opacity: 1; transform: none; }
  }
  @keyframes lp-entrance-fade-left {
    from { opacity: 0; transform: translateX(-32px); }
    to   { opacity: 1; transform: none; }
  }
  @keyframes lp-entrance-fade-right {
    from { opacity: 0; transform: translateX(32px); }
    to   { opacity: 1; transform: none; }
  }
  @keyframes lp-entrance-scale {
    from { opacity: 0; transform: scale(0.85); }
    to   { opacity: 1; transform: none; }
  }
  @keyframes lp-entrance-flip {
    from { opacity: 0; transform: perspective(600px) rotateY(25deg); }
    to   { opacity: 1; transform: none; }
  }

  /* ── Card entrance animation variants ── */
  .lp-card-entrance-fade-up > *,
  .lp-card-entrance-fade-left > *,
  .lp-card-entrance-fade-right > *,
  .lp-card-entrance-scale > *,
  .lp-card-entrance-flip > * {
    opacity: 0;
  }

  /* Play entrance animation when section is revealed (animation + forwards is reliable in iframes) */
  .lp-revealed .lp-card-entrance-fade-up > * {
    animation: lp-entrance-fade-up 0.6s cubic-bezier(0.16, 1, 0.3, 1) forwards;
  }
  .lp-revealed .lp-card-entrance-fade-left > * {
    animation: lp-entrance-fade-left 0.6s cubic-bezier(0.16, 1, 0.3, 1) forwards;
  }
  .lp-revealed .lp-card-entrance-fade-right > * {
    animation: lp-entrance-fade-right 0.6s cubic-bezier(0.16, 1, 0.3, 1) forwards;
  }
  .lp-revealed .lp-card-entrance-scale > * {
    animation: lp-entrance-scale 0.6s cubic-bezier(0.16, 1, 0.3, 1) forwards;
  }
  .lp-revealed .lp-card-entrance-flip > * {
    animation: lp-entrance-flip 0.7s cubic-bezier(0.16, 1, 0.3, 1) forwards;
  }

  /* ── Stagger speed variants (animation-delay for card entrance, transition-delay kept for legacy) ── */
  .lp-stagger-fast > *:nth-child(1) { transition-delay: 0.03s; animation-delay: 0.03s; }
  .lp-stagger-fast > *:nth-child(2) { transition-delay: 0.06s; animation-delay: 0.06s; }
  .lp-stagger-fast > *:nth-child(3) { transition-delay: 0.09s; animation-delay: 0.09s; }
  .lp-stagger-fast > *:nth-child(4) { transition-delay: 0.12s; animation-delay: 0.12s; }
  .lp-stagger-fast > *:nth-child(5) { transition-delay: 0.15s; animation-delay: 0.15s; }
  .lp-stagger-fast > *:nth-child(6) { transition-delay: 0.18s; animation-delay: 0.18s; }
  .lp-stagger-fast > *:nth-child(7) { transition-delay: 0.21s; animation-delay: 0.21s; }
  .lp-stagger-fast > *:nth-child(8) { transition-delay: 0.24s; animation-delay: 0.24s; }
  .lp-stagger-fast > *:nth-child(9) { transition-delay: 0.27s; animation-delay: 0.27s; }

  .lp-stagger-normal > *:nth-child(1) { transition-delay: 0.05s; animation-delay: 0.05s; }
  .lp-stagger-normal > *:nth-child(2) { transition-delay: 0.12s; animation-delay: 0.12s; }
  .lp-stagger-normal > *:nth-child(3) { transition-delay: 0.19s; animation-delay: 0.19s; }
  .lp-stagger-normal > *:nth-child(4) { transition-delay: 0.26s; animation-delay: 0.26s; }
  .lp-stagger-normal > *:nth-child(5) { transition-delay: 0.33s; animation-delay: 0.33s; }
  .lp-stagger-normal > *:nth-child(6) { transition-delay: 0.4s; animation-delay: 0.4s; }
  .lp-stagger-normal > *:nth-child(7) { transition-delay: 0.47s; animation-delay: 0.47s; }
  .lp-stagger-normal > *:nth-child(8) { transition-delay: 0.54s; animation-delay: 0.54s; }
  .lp-stagger-normal > *:nth-child(9) { transition-delay: 0.61s; animation-delay: 0.61s; }

  .lp-stagger-slow > *:nth-child(1) { transition-delay: 0.1s; animation-delay: 0.1s; }
  .lp-stagger-slow > *:nth-child(2) { transition-delay: 0.25s; animation-delay: 0.25s; }
  .lp-stagger-slow > *:nth-child(3) { transition-delay: 0.4s; animation-delay: 0.4s; }
  .lp-stagger-slow > *:nth-child(4) { transition-delay: 0.55s; animation-delay: 0.55s; }
  .lp-stagger-slow > *:nth-child(5) { transition-delay: 0.7s; animation-delay: 0.7s; }
  .lp-stagger-slow > *:nth-child(6) { transition-delay: 0.85s; animation-delay: 0.85s; }
  .lp-stagger-slow > *:nth-child(7) { transition-delay: 1.0s; animation-delay: 1.0s; }
  .lp-stagger-slow > *:nth-child(8) { transition-delay: 1.15s; animation-delay: 1.15s; }
  .lp-stagger-slow > *:nth-child(9) { transition-delay: 1.3s; animation-delay: 1.3s; }

  /* Reset card entrance for unrevealed state */
  .lp-reveal:not(.lp-revealed) [class*="lp-card-entrance-"] > * {
    opacity: 0;
    animation: none;
  }

  /* ── Section intro badge ── */
  .lp-section-badge {
    display: inline-block;
    padding: 0.25rem 0.875rem;
    font-size: 0.75rem;
    font-weight: 600;
    letter-spacing: 0.05em;
    border-radius: 9999px;
    background: hsl(var(--lp-primary) / 0.08);
    color: var(--lp-primary-hex);
    border: 1px solid hsl(var(--lp-primary) / 0.15);
    margin-bottom: 0.75rem;
  }
  .lp-section-subtitle {
    font-size: 0.875rem;
    font-weight: 500;
    color: var(--lp-primary-hex);
    letter-spacing: 0.02em;
    text-transform: uppercase;
    margin-bottom: 0.5rem;
    opacity: 0.85;
  }

  /* ── Section outro CTA ── */
  .lp-section-cta {
    display: inline-flex;
    align-items: center;
    gap: 0.5rem;
    padding: 0.75rem 2rem;
    font-weight: 600;
    border-radius: var(--lp-border-radius, 0.5rem);
    background: hsl(var(--lp-primary) / 0.08);
    color: var(--lp-primary-hex);
    border: 1px solid hsl(var(--lp-primary) / 0.2);
    text-decoration: none;
    transition: all 0.3s ease;
    margin-top: 2.5rem;
  }
  .lp-section-cta:hover {
    background: hsl(var(--lp-primary) / 0.15);
    border-color: hsl(var(--lp-primary) / 0.35);
    transform: translateY(-2px);
    box-shadow: 0 8px 24px hsl(var(--lp-primary) / 0.12);
  }
  .lp-section-footer-note {
    font-size: 0.8rem;
    color: var(--lp-text-muted-hex, #737373);
    margin-top: 1.5rem;
    opacity: 0.7;
  }

  /* ── Glass card premium (frosted glass with gradient border) ── */
  .lp-card-glass-premium {
    background: hsl(var(--lp-surface, 0 0% 100%) / 0.6);
    backdrop-filter: blur(20px) saturate(200%);
    -webkit-backdrop-filter: blur(20px) saturate(200%);
    border: 1px solid hsl(0 0% 100% / 0.25);
    border-radius: var(--lp-card-radius, 0.75rem);
    box-shadow: 0 8px 32px hsl(var(--lp-primary) / 0.06), inset 0 1px 0 hsl(0 0% 100% / 0.4);
    transition: all 0.5s cubic-bezier(0.16, 1, 0.3, 1);
  }
  .lp-dark .lp-card-glass-premium {
    background: hsl(var(--lp-surface, 0 0% 10%) / 0.6);
    border-color: hsl(0 0% 100% / 0.08);
    box-shadow: 0 8px 32px hsl(var(--lp-primary) / 0.1), inset 0 1px 0 hsl(0 0% 100% / 0.05);
  }
  .lp-card-glass-premium:hover {
    transform: translateY(-4px);
    box-shadow: 0 20px 60px hsl(var(--lp-primary) / 0.12), inset 0 1px 0 hsl(0 0% 100% / 0.5);
    border-color: hsl(var(--lp-primary) / 0.3);
  }

  /* ── Grain texture overlay ── */
  .lp-grain::before {
    content: '';
    position: absolute;
    inset: 0;
    opacity: 0.035;
    pointer-events: none;
    z-index: 1;
    background-image: url("data:image/svg+xml,%3Csvg viewBox='0 0 256 256' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='noise'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='4' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23noise)'/%3E%3C/svg%3E");
    background-repeat: repeat;
    background-size: 256px 256px;
  }
  .lp-dark .lp-grain::before {
    opacity: 0.06;
  }

  /* ── Animated mesh gradient background ── */
  @keyframes lp-mesh-shift {
    0%, 100% {
      background-position: 0% 50%;
    }
    25% {
      background-position: 100% 0%;
    }
    50% {
      background-position: 100% 100%;
    }
    75% {
      background-position: 0% 100%;
    }
  }
  .lp-mesh-bg {
    position: relative;
  }
  .lp-mesh-bg::before {
    content: '';
    position: absolute;
    inset: 0;
    opacity: 0.04;
    pointer-events: none;
    background: radial-gradient(ellipse at 20% 50%, var(--lp-primary-hex) 0%, transparent 50%),
                radial-gradient(ellipse at 80% 20%, var(--lp-secondary-hex) 0%, transparent 50%),
                radial-gradient(ellipse at 40% 80%, var(--lp-accent-hex) 0%, transparent 50%);
    background-size: 200% 200%;
    animation: lp-mesh-shift 20s ease-in-out infinite;
  }
  .lp-dark .lp-mesh-bg::before {
    opacity: 0.08;
  }

  /* ── Icon container premium — animated on hover ── */
  .lp-icon-premium {
    position: relative;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 4rem;
    height: 4rem;
    border-radius: calc(var(--lp-border-radius, 0.5rem) * 1.5);
    background: linear-gradient(135deg, hsl(var(--lp-primary) / 0.08), hsl(var(--lp-secondary) / 0.08));
    color: var(--lp-primary-hex);
    font-size: 1.75rem;
    transition: all 0.5s cubic-bezier(0.16, 1, 0.3, 1);
  }
  .lp-dark .lp-icon-premium {
    background: linear-gradient(135deg, hsl(var(--lp-primary) / 0.2), hsl(var(--lp-secondary) / 0.2));
  }
  .lp-card-premium:hover .lp-icon-premium,
  .lp-card-glass-premium:hover .lp-icon-premium,
  .lp-card:hover .lp-icon-premium {
    transform: scale(1.1) rotate(-3deg);
    background: linear-gradient(135deg, hsl(var(--lp-primary) / 0.15), hsl(var(--lp-secondary) / 0.15));
    box-shadow: 0 8px 24px hsl(var(--lp-primary) / 0.15);
  }

  /* ── Premium button with animated gradient ── */
  @keyframes lp-btn-gradient-move {
    0% { background-position: 0% 50%; }
    50% { background-position: 100% 50%; }
    100% { background-position: 0% 50%; }
  }
  .lp-btn-premium {
    position: relative;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 0.5rem;
    padding: 0.875rem 2rem;
    border: none;
    border-radius: var(--lp-button-radius, 9999px);
    font-weight: 600;
    color: var(--lp-primary-foreground, #ffffff);
    background: linear-gradient(135deg, var(--lp-primary-hex), var(--lp-secondary-hex), var(--lp-accent-hex), var(--lp-primary-hex));
    background-size: 300% 300%;
    animation: lp-btn-gradient-move 6s ease infinite;
    box-shadow: 0 4px 20px hsl(var(--lp-primary) / 0.3);
    transition: all 0.4s cubic-bezier(0.16, 1, 0.3, 1);
    cursor: pointer;
    text-decoration: none;
    overflow: hidden;
  }
  .lp-btn-premium:hover {
    transform: translateY(-3px) scale(1.02);
    box-shadow: 0 12px 40px hsl(var(--lp-primary) / 0.4), 0 0 0 1px hsl(var(--lp-primary) / 0.2);
  }
  .lp-btn-premium::after {
    content: '';
    position: absolute;
    inset: 0;
    border-radius: inherit;
    background: linear-gradient(135deg, hsla(0,0%,100%,0.25) 0%, transparent 50%);
    pointer-events: none;
  }

  /* ── Outline premium button ── */
  .lp-btn-outline-premium {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 0.5rem;
    padding: 0.875rem 2rem;
    border: 2px solid hsl(var(--lp-primary) / 0.3);
    border-radius: var(--lp-button-radius, 9999px);
    font-weight: 600;
    color: var(--lp-primary-hex);
    background: transparent;
    transition: all 0.4s cubic-bezier(0.16, 1, 0.3, 1);
    cursor: pointer;
    text-decoration: none;
  }
  .lp-btn-outline-premium:hover {
    background: hsl(var(--lp-primary) / 0.05);
    border-color: var(--lp-primary-hex);
    transform: translateY(-2px);
    box-shadow: 0 8px 24px hsl(var(--lp-primary) / 0.1);
  }

  /* ── Floating decoration elements ── */
  @keyframes lp-float-slow {
    0%, 100% { transform: translateY(0) rotate(0deg); }
    33% { transform: translateY(-12px) rotate(2deg); }
    66% { transform: translateY(6px) rotate(-1deg); }
  }
  @keyframes lp-float-medium {
    0%, 100% { transform: translateY(0) rotate(0deg); }
    50% { transform: translateY(-20px) rotate(3deg); }
  }
  .lp-float-slow { animation: lp-float-slow 8s ease-in-out infinite; }
  .lp-float-medium { animation: lp-float-medium 6s ease-in-out infinite; }

  .lp-decoration-dot {
    position: absolute;
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: hsl(var(--lp-primary) / 0.15);
    pointer-events: none;
  }
  .lp-decoration-ring {
    position: absolute;
    border-radius: 50%;
    border: 2px solid hsl(var(--lp-primary) / 0.08);
    pointer-events: none;
  }

  /* ── Section title with underline accent ── */
  .lp-title-accent {
    position: relative;
    display: inline-block;
    padding-bottom: 1rem;
  }
  .lp-title-accent::after {
    content: '';
    position: absolute;
    bottom: 0;
    left: 50%;
    transform: translateX(-50%);
    width: 60px;
    height: 4px;
    border-radius: 2px;
    background: linear-gradient(90deg, var(--lp-primary-hex), var(--lp-secondary-hex));
  }

  /* ── Stagger reveal with scale (premium variant) ── */
  @keyframes lp-stagger-premium-in {
    from { opacity: 0; transform: translateY(32px) scale(0.95); }
    to   { opacity: 1; transform: none; }
  }
  .lp-stagger-premium > * {
    opacity: 0;
  }
  .lp-revealed .lp-stagger-premium > * {
    animation: lp-stagger-premium-in 0.6s cubic-bezier(0.16, 1, 0.3, 1) forwards;
  }
  .lp-revealed .lp-stagger-premium > *:nth-child(1) { animation-delay: 0.05s; }
  .lp-revealed .lp-stagger-premium > *:nth-child(2) { animation-delay: 0.12s; }
  .lp-revealed .lp-stagger-premium > *:nth-child(3) { animation-delay: 0.19s; }
  .lp-revealed .lp-stagger-premium > *:nth-child(4) { animation-delay: 0.26s; }
  .lp-revealed .lp-stagger-premium > *:nth-child(5) { animation-delay: 0.33s; }
  .lp-revealed .lp-stagger-premium > *:nth-child(6) { animation-delay: 0.4s; }
  .lp-revealed .lp-stagger-premium > *:nth-child(7) { animation-delay: 0.47s; }
  .lp-revealed .lp-stagger-premium > *:nth-child(8) { animation-delay: 0.54s; }
  .lp-revealed .lp-stagger-premium > *:nth-child(9) { animation-delay: 0.61s; }
  .lp-reveal:not(.lp-revealed) .lp-stagger-premium > * {
    opacity: 0;
    animation: none;
  }

  /* ── Divider with gradient glow ── */
  .lp-divider-glow {
    height: 1px;
    background: linear-gradient(90deg, transparent, hsl(var(--lp-primary) / 0.2), hsl(var(--lp-secondary) / 0.2), transparent);
    margin: 0 auto;
    max-width: 80%;
    position: relative;
  }
  .lp-divider-glow::after {
    content: '';
    position: absolute;
    inset: -4px 20% -4px 20%;
    background: linear-gradient(90deg, transparent, hsl(var(--lp-primary) / 0.06), transparent);
    filter: blur(8px);
    pointer-events: none;
  }

  /* ── Tooltip-style badge with glow ── */
  .lp-badge-premium {
    display: inline-flex;
    align-items: center;
    gap: 0.375rem;
    padding: 0.375rem 1rem;
    font-size: 0.8125rem;
    font-weight: 600;
    border-radius: 9999px;
    background: linear-gradient(135deg, var(--lp-primary-hex), var(--lp-secondary-hex));
    color: #fff;
    box-shadow: 0 4px 16px hsl(var(--lp-primary) / 0.25);
    letter-spacing: 0.02em;
  }

  /* ── Text shimmer effect ── */
  @keyframes lp-text-shimmer {
    0% { background-position: -200% center; }
    100% { background-position: 200% center; }
  }
  .lp-text-shimmer {
    background: linear-gradient(
      90deg,
      var(--lp-primary-hex) 0%,
      var(--lp-secondary-hex) 25%,
      var(--lp-accent-hex) 50%,
      var(--lp-secondary-hex) 75%,
      var(--lp-primary-hex) 100%
    );
    background-size: 200% auto;
    background-clip: text;
    -webkit-background-clip: text;
    -webkit-text-fill-color: transparent;
    animation: lp-text-shimmer 4s linear infinite;
  }

  /* ── Hover tilt subtle (for cards) ── */
  .lp-tilt-hover {
    transition: transform 0.4s cubic-bezier(0.16, 1, 0.3, 1);
  }
  .lp-tilt-hover:hover {
    transform: perspective(800px) rotateX(2deg) rotateY(-2deg) translateY(-4px);
  }

  /* ── Section number/step indicator ── */
  .lp-step-number {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 2.5rem;
    height: 2.5rem;
    border-radius: 50%;
    font-weight: 700;
    font-size: 1rem;
    background: linear-gradient(135deg, var(--lp-primary-hex), var(--lp-secondary-hex));
    color: var(--lp-primary-foreground, #ffffff);
    box-shadow: 0 4px 12px hsl(var(--lp-primary) / 0.2);
  }

  /* ═══════════════════════════════════════════════════
     PHASE 2 — Section Structure & UX Redesign Styles
     ═══════════════════════════════════════════════════ */

  /* ── Feature card with step number ── */
  .lp-feature-card {
    position: relative;
    background: var(--lp-card-bg, #ffffff);
    border-radius: var(--lp-card-radius, 0.75rem);
    padding: 2.5rem 2rem 2rem;
    transition: all 0.5s cubic-bezier(0.16, 1, 0.3, 1);
    border: 1px solid var(--lp-border-hex, #E5E5E5);
    overflow: visible;
    text-align: center;
  }
  .lp-feature-card:hover {
    transform: translateY(-8px);
    box-shadow: var(--lp-shadow-elevated);
    border-color: var(--lp-primary-hex);
  }
  .lp-feature-number {
    position: absolute;
    top: -18px;
    left: 50%;
    transform: translateX(-50%);
    width: 36px;
    height: 36px;
    border-radius: 50%;
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 0.875rem;
    font-weight: 700;
    color: var(--lp-primary-foreground, #ffffff);
    background: linear-gradient(135deg, var(--lp-primary-hex), var(--lp-secondary-hex));
    box-shadow: 0 4px 15px hsla(var(--lp-primary) / 0.3);
    z-index: 2;
  }
  .lp-feature-icon {
    width: 64px;
    height: 64px;
    border-radius: 1rem;
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 1.75rem;
    margin: 0 auto 1.25rem;
    background: linear-gradient(135deg, hsla(var(--lp-primary) / 0.1), hsla(var(--lp-secondary) / 0.1));
    color: var(--lp-primary-hex);
    transition: all 0.4s cubic-bezier(0.16, 1, 0.3, 1);
  }
  .lp-feature-card:hover .lp-feature-icon {
    background: linear-gradient(135deg, var(--lp-primary-hex), var(--lp-secondary-hex));
    color: var(--lp-primary-foreground, #ffffff);
    transform: scale(1.1) rotate(-5deg);
    box-shadow: 0 8px 25px hsla(var(--lp-primary) / 0.35);
  }
  .lp-feature-connector {
    position: absolute;
    top: 50%;
    right: -2rem;
    width: 2rem;
    height: 2px;
    background: linear-gradient(90deg, var(--lp-primary-hex), transparent);
    opacity: 0.2;
  }
  [dir="rtl"] .lp-feature-connector {
    right: auto;
    left: -2rem;
    background: linear-gradient(270deg, var(--lp-primary-hex), transparent);
  }

  /* ── Testimonial card redesign ── */
  .lp-testimonial-card {
    position: relative;
    background: var(--lp-card-bg, #ffffff);
    border-radius: var(--lp-card-radius, 0.75rem);
    padding: 2rem 2rem 1.5rem;
    border: 1px solid var(--lp-border-hex, #E5E5E5);
    transition: all 0.5s cubic-bezier(0.16, 1, 0.3, 1);
    text-align: start;
  }
  .lp-testimonial-card:hover {
    transform: translateY(-4px);
    box-shadow: var(--lp-shadow-elevated);
  }
  .lp-testimonial-quote {
    position: absolute;
    top: -14px;
    right: 24px;
    width: 40px;
    height: 40px;
    border-radius: 50%;
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 1.25rem;
    font-weight: 700;
    color: var(--lp-primary-foreground, #ffffff);
    background: linear-gradient(135deg, var(--lp-primary-hex), var(--lp-accent-hex));
    box-shadow: 0 4px 15px hsla(var(--lp-primary) / 0.3);
    line-height: 1;
  }
  [dir="rtl"] .lp-testimonial-quote {
    right: auto;
    left: 24px;
  }
  .lp-avatar-ring {
    width: 56px;
    height: 56px;
    border-radius: 50%;
    padding: 3px;
    background: linear-gradient(135deg, var(--lp-primary-hex), var(--lp-secondary-hex));
    flex-shrink: 0;
  }
  .lp-avatar-ring img, .lp-avatar-ring > div {
    width: 100%;
    height: 100%;
    border-radius: 50%;
    object-fit: cover;
    border: 2px solid var(--lp-card-bg, #ffffff);
  }
  .lp-star-filled { color: #FBBF24; fill: #FBBF24; }
  .lp-star-empty { color: #D1D5DB; fill: transparent; }

  /* ── Pricing card redesign ── */
  .lp-pricing-card {
    position: relative;
    background: var(--lp-card-bg, #ffffff);
    border-radius: calc(var(--lp-card-radius, 0.75rem) + 4px);
    border: 1px solid var(--lp-border-hex, #E5E5E5);
    overflow: hidden;
    transition: all 0.5s cubic-bezier(0.16, 1, 0.3, 1);
  }
  .lp-pricing-card:hover {
    transform: translateY(-6px);
    box-shadow: var(--lp-shadow-elevated);
  }
  .lp-pricing-recommended {
    border-color: var(--lp-primary-hex);
    box-shadow: 0 0 0 1px var(--lp-primary-hex), var(--lp-shadow-elevated);
    transform: scale(1.03);
    z-index: 1;
  }
  .lp-pricing-recommended:hover {
    transform: scale(1.03) translateY(-6px);
  }
  .lp-pricing-ribbon {
    background: linear-gradient(135deg, var(--lp-primary-hex), var(--lp-secondary-hex));
    color: var(--lp-primary-foreground, #ffffff);
    padding: 0.5rem 0;
    text-align: center;
    font-size: 0.8rem;
    font-weight: 700;
    letter-spacing: 0.05em;
    text-transform: uppercase;
  }
  .lp-pricing-amount {
    font-size: 3rem;
    font-weight: 800;
    line-height: 1;
    background: linear-gradient(135deg, var(--lp-primary-hex), var(--lp-secondary-hex));
    -webkit-background-clip: text;
    -webkit-text-fill-color: transparent;
    background-clip: text;
  }
  .lp-pricing-period {
    font-size: 0.875rem;
    color: var(--lp-text-muted, #737373);
    font-weight: 400;
  }
  .lp-pricing-feature-check {
    width: 20px;
    height: 20px;
    border-radius: 50%;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
    background: hsla(var(--lp-primary) / 0.1);
    color: var(--lp-primary-hex);
  }
  .lp-billing-toggle {
    display: inline-flex;
    align-items: center;
    gap: 0.75rem;
    padding: 0.25rem;
    border-radius: 9999px;
    background: hsla(var(--lp-primary) / 0.08);
    border: 1px solid hsla(var(--lp-primary) / 0.15);
  }
  .lp-billing-toggle button {
    padding: 0.5rem 1.25rem;
    border-radius: 9999px;
    font-size: 0.875rem;
    font-weight: 600;
    border: none;
    cursor: pointer;
    transition: all 0.3s ease;
    background: transparent;
    color: var(--lp-text-muted, #737373);
  }
  .lp-billing-toggle button.active {
    background: linear-gradient(135deg, var(--lp-primary-hex), var(--lp-secondary-hex));
    color: var(--lp-primary-foreground, #ffffff);
    box-shadow: 0 2px 10px hsla(var(--lp-primary) / 0.3);
  }
  .lp-save-badge {
    display: inline-block;
    padding: 0.125rem 0.5rem;
    border-radius: 9999px;
    font-size: 0.7rem;
    font-weight: 700;
    background: linear-gradient(135deg, #10B981, #059669);
    color: #ffffff;
    margin-inline-start: 0.5rem;
  }

  /* ── Statistics circular progress ── */
  .lp-stat-card {
    text-align: center;
    padding: 2rem 1rem;
  }
  .lp-stat-ring {
    width: 100px;
    height: 100px;
    margin: 0 auto 1rem;
    position: relative;
  }
  .lp-stat-ring svg {
    width: 100%;
    height: 100%;
    transform: rotate(-90deg);
  }
  .lp-stat-ring circle {
    fill: none;
    stroke-width: 6;
    stroke-linecap: round;
  }
  .lp-stat-ring .lp-ring-bg {
    stroke: hsla(0, 0%, 100%, 0.15);
  }
  .lp-stat-ring .lp-ring-fill {
    stroke: var(--lp-accent-hex);
    transition: stroke-dashoffset 1.5s cubic-bezier(0.16, 1, 0.3, 1);
  }
  .lp-stat-value {
    position: absolute;
    top: 50%;
    left: 50%;
    transform: translate(-50%, -50%);
    font-size: 1.5rem;
    font-weight: 800;
    color: var(--lp-primary-foreground, #ffffff);
  }

  /* ── FAQ accordion redesign ── */
  .lp-faq-item {
    background: var(--lp-card-bg, #ffffff);
    border-radius: var(--lp-card-radius, 0.75rem);
    border: 1px solid var(--lp-border-hex, #E5E5E5);
    overflow: hidden;
    transition: all 0.4s cubic-bezier(0.16, 1, 0.3, 1);
    margin-bottom: 0.75rem;
  }
  .lp-faq-item.lp-faq-open {
    border-color: var(--lp-primary-hex);
    box-shadow: 0 0 0 1px hsla(var(--lp-primary) / 0.1), var(--lp-shadow-medium);
  }
  .lp-faq-trigger {
    width: 100%;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 1rem;
    padding: 1.25rem 1.5rem;
    background: transparent;
    border: none;
    cursor: pointer;
    text-align: start;
    font-weight: 600;
    font-size: 1rem;
    color: var(--lp-text, #171717);
    transition: color 0.3s ease;
  }
  .lp-faq-open .lp-faq-trigger {
    color: var(--lp-primary-hex);
  }
  .lp-faq-icon {
    width: 28px;
    height: 28px;
    border-radius: 50%;
    display: flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
    background: hsla(var(--lp-primary) / 0.08);
    color: var(--lp-primary-hex);
    font-size: 0.875rem;
    font-weight: 700;
    transition: all 0.4s cubic-bezier(0.16, 1, 0.3, 1);
  }
  .lp-faq-open .lp-faq-icon {
    background: linear-gradient(135deg, var(--lp-primary-hex), var(--lp-secondary-hex));
    color: var(--lp-primary-foreground, #ffffff);
    transform: rotate(45deg);
  }
  .lp-faq-content {
    overflow: hidden;
    transition: max-height 0.4s cubic-bezier(0.16, 1, 0.3, 1), opacity 0.3s ease;
    max-height: 0;
    opacity: 0;
  }
  .lp-faq-open .lp-faq-content {
    max-height: 500px;
    opacity: 1;
  }
  .lp-faq-content-inner {
    padding: 0 1.5rem 1.25rem;
    color: var(--lp-text-muted, #737373);
    line-height: 1.7;
    font-size: 0.925rem;
  }

  /* ── Contact split layout ── */
  .lp-contact-grid {
    display: grid;
    grid-template-columns: 1fr;
    gap: 2.5rem;
    text-align: start;
  }
  @media (min-width: 768px) {
    .lp-contact-grid { grid-template-columns: 1fr 1.2fr; }
  }
  .lp-contact-info-card {
    display: flex;
    align-items: center;
    gap: 1rem;
    padding: 1rem 1.25rem;
    border-radius: var(--lp-border-radius, 0.75rem);
    background: hsla(var(--lp-primary) / 0.04);
    border: 1px solid hsla(var(--lp-primary) / 0.08);
    transition: all 0.3s ease;
  }
  .lp-contact-info-card:hover {
    background: hsla(var(--lp-primary) / 0.08);
    border-color: hsla(var(--lp-primary) / 0.15);
  }
  .lp-contact-info-icon {
    width: 44px;
    height: 44px;
    border-radius: 0.75rem;
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 1.25rem;
    background: linear-gradient(135deg, var(--lp-primary-hex), var(--lp-secondary-hex));
    color: var(--lp-primary-foreground, #ffffff);
    flex-shrink: 0;
  }
  .lp-floating-label {
    position: relative;
  }
  .lp-floating-label input,
  .lp-floating-label textarea {
    width: 100%;
    padding: 1rem 1rem 0.5rem;
    border: 1.5px solid var(--lp-border-hex, #E5E5E5);
    border-radius: var(--lp-border-radius, 0.5rem);
    background: var(--lp-card-bg, #ffffff);
    font-size: 0.95rem;
    transition: all 0.3s ease;
    outline: none;
    color: var(--lp-text, #171717);
  }
  .lp-floating-label input:focus,
  .lp-floating-label textarea:focus {
    border-color: var(--lp-primary-hex);
    box-shadow: 0 0 0 3px hsla(var(--lp-primary) / 0.1);
  }
  .lp-floating-label label {
    position: absolute;
    top: 0.35rem;
    right: 1rem;
    font-size: 0.7rem;
    font-weight: 600;
    color: var(--lp-primary-hex);
    pointer-events: none;
  }
  [dir="ltr"] .lp-floating-label label {
    right: auto;
    left: 1rem;
  }

  /* ── Gallery masonry & filters ── */
  .lp-gallery-filters {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
    justify-content: center;
    margin-bottom: 2rem;
  }
  .lp-gallery-filter-btn {
    padding: 0.5rem 1.25rem;
    border-radius: 9999px;
    font-size: 0.875rem;
    font-weight: 500;
    border: 1.5px solid var(--lp-border-hex, #E5E5E5);
    background: transparent;
    color: var(--lp-text-muted, #737373);
    cursor: pointer;
    transition: all 0.3s ease;
  }
  .lp-gallery-filter-btn:hover {
    border-color: var(--lp-primary-hex);
    color: var(--lp-primary-hex);
  }
  .lp-gallery-filter-btn.active {
    background: linear-gradient(135deg, var(--lp-primary-hex), var(--lp-secondary-hex));
    color: var(--lp-primary-foreground, #ffffff);
    border-color: transparent;
    box-shadow: 0 2px 10px hsla(var(--lp-primary) / 0.3);
  }
  .lp-gallery-item {
    position: relative;
    border-radius: var(--lp-card-radius, 0.75rem);
    overflow: hidden;
    cursor: pointer;
    box-shadow: var(--lp-shadow-subtle);
    transition: all 0.5s cubic-bezier(0.16, 1, 0.3, 1);
  }
  .lp-gallery-item:hover {
    transform: translateY(-4px);
    box-shadow: var(--lp-shadow-elevated);
  }
  .lp-gallery-item img {
    width: 100%;
    height: 100%;
    object-fit: cover;
    transition: transform 0.6s cubic-bezier(0.16, 1, 0.3, 1);
  }
  .lp-gallery-item:hover img {
    transform: scale(1.08);
  }
  .lp-gallery-caption {
    position: absolute;
    bottom: 0;
    left: 0;
    right: 0;
    padding: 2rem 1rem 1rem;
    background: linear-gradient(to top, rgba(0,0,0,0.7) 0%, transparent 100%);
    color: #ffffff;
    transform: translateY(100%);
    transition: transform 0.4s cubic-bezier(0.16, 1, 0.3, 1);
    font-size: 0.875rem;
    font-weight: 500;
  }
  .lp-gallery-item:hover .lp-gallery-caption {
    transform: translateY(0);
  }

  /* ── About section boxes ── */
  .lp-about-box {
    background: var(--lp-card-bg, #ffffff);
    border-radius: var(--lp-card-radius, 0.75rem);
    padding: 2rem;
    border: 1px solid var(--lp-border-hex, #E5E5E5);
    transition: all 0.4s cubic-bezier(0.16, 1, 0.3, 1);
  }
  .lp-about-box:hover {
    transform: translateY(-4px);
    box-shadow: var(--lp-shadow-elevated);
    border-color: var(--lp-primary-hex);
  }
  .lp-about-box-icon {
    width: 48px;
    height: 48px;
    border-radius: 0.75rem;
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 1.5rem;
    margin-bottom: 1rem;
    background: linear-gradient(135deg, hsla(var(--lp-primary) / 0.1), hsla(var(--lp-secondary) / 0.1));
    color: var(--lp-primary-hex);
  }

  /* ── Hero typed cursor animation ── */
  @keyframes lp-cursor-blink {
    0%, 100% { opacity: 1; }
    50% { opacity: 0; }
  }
  .lp-typed-cursor {
    display: inline-block;
    width: 3px;
    height: 1em;
    background: currentColor;
    margin-inline-start: 4px;
    vertical-align: text-bottom;
    animation: lp-cursor-blink 1s step-end infinite;
  }

  /* ═══════════════════════════════════════════════════════════════════
     Hero Slideshow
     ═══════════════════════════════════════════════════════════════════ */
  .lp-slideshow {
    position: absolute;
    inset: 0;
    overflow: hidden;
  }
  .lp-slideshow-slide {
    position: absolute;
    inset: 0;
    background-size: cover;
    background-position: center;
    opacity: 0;
    transition: opacity 0.8s ease, transform 0.8s ease, filter 0.8s ease;
    will-change: opacity, transform, filter;
  }
  .lp-slideshow-slide.lp-slide-active {
    opacity: 1;
    z-index: 1;
  }

  /* Transition styles */
  .lp-slideshow-fade .lp-slideshow-slide { transition-property: opacity; }
  .lp-slideshow-slide .lp-slide-active { opacity: 1; }

  .lp-slideshow-slide-tr .lp-slideshow-slide {
    transform: translateX(100%);
    opacity: 1;
  }
  .lp-slideshow-slide-tr .lp-slideshow-slide.lp-slide-active { transform: translateX(0); }
  .lp-slideshow-slide-tr .lp-slideshow-slide.lp-slide-prev { transform: translateX(-100%); }

  .lp-slideshow-zoom .lp-slideshow-slide { transform: scale(1.15); }
  .lp-slideshow-zoom .lp-slideshow-slide.lp-slide-active { transform: scale(1); }

  .lp-slideshow-blur .lp-slideshow-slide { filter: blur(20px); }
  .lp-slideshow-blur .lp-slideshow-slide.lp-slide-active { filter: blur(0); }

  .lp-slideshow-flip .lp-slideshow-slide {
    transform: perspective(800px) rotateY(90deg);
    opacity: 1;
  }
  .lp-slideshow-flip .lp-slideshow-slide.lp-slide-active { transform: perspective(800px) rotateY(0); }

  @keyframes lp-kenburns {
    0% { transform: scale(1) translate(0, 0); }
    100% { transform: scale(1.15) translate(-2%, -1%); }
  }
  .lp-slideshow-kenburns .lp-slideshow-slide.lp-slide-active {
    animation: lp-kenburns 8s ease-in-out forwards;
  }

  /* Slideshow overlay */
  .lp-slideshow-overlay {
    position: absolute;
    inset: 0;
    z-index: 2;
    pointer-events: none;
  }

  /* Slideshow indicators */
  .lp-slideshow-indicators {
    position: absolute;
    bottom: 1.5rem;
    left: 50%;
    transform: translateX(-50%);
    display: flex;
    gap: 0.5rem;
    z-index: 5;
  }
  .lp-slideshow-dot {
    width: 10px;
    height: 10px;
    border-radius: 50%;
    background: rgba(255,255,255,0.4);
    border: none;
    cursor: pointer;
    transition: all 0.3s ease;
    padding: 0;
  }
  .lp-slideshow-dot.active {
    background: #fff;
    transform: scale(1.3);
  }

  /* Slideshow arrows */
  .lp-slideshow-arrow {
    position: absolute;
    top: 50%;
    transform: translateY(-50%);
    z-index: 5;
    width: 44px;
    height: 44px;
    border-radius: 50%;
    background: rgba(0,0,0,0.35);
    backdrop-filter: blur(4px);
    color: #fff;
    border: 1px solid rgba(255,255,255,0.15);
    cursor: pointer;
    display: flex;
    align-items: center;
    justify-content: center;
    transition: all 0.3s ease;
    font-size: 1.2rem;
    padding: 0;
  }
  .lp-slideshow-arrow:hover {
    background: rgba(0,0,0,0.55);
    transform: translateY(-50%) scale(1.1);
  }
  .lp-slideshow-arrow.lp-arrow-prev { left: 1rem; }
  .lp-slideshow-arrow.lp-arrow-next { right: 1rem; }

  /* ═══════════════════════════════════════════════════════════════════
     Hero Content Intro Animations
     ═══════════════════════════════════════════════════════════════════ */
  @keyframes lp-hero-fade-up {
    from { opacity: 0; transform: translateY(40px); }
    to   { opacity: 1; transform: translateY(0); }
  }
  @keyframes lp-hero-fade-down {
    from { opacity: 0; transform: translateY(-40px); }
    to   { opacity: 1; transform: translateY(0); }
  }
  @keyframes lp-hero-slide-right {
    from { opacity: 0; transform: translateX(-60px); }
    to   { opacity: 1; transform: translateX(0); }
  }
  @keyframes lp-hero-slide-left {
    from { opacity: 0; transform: translateX(60px); }
    to   { opacity: 1; transform: translateX(0); }
  }
  @keyframes lp-hero-zoom-in {
    from { opacity: 0; transform: scale(0.8); }
    to   { opacity: 1; transform: scale(1); }
  }
  @keyframes lp-hero-blur-in {
    from { opacity: 0; filter: blur(12px); transform: scale(1.05); }
    to   { opacity: 1; filter: blur(0); transform: scale(1); }
  }

  .lp-hero-intro > * {
    opacity: 0;
    animation-fill-mode: forwards;
    animation-duration: 0.8s;
    animation-timing-function: cubic-bezier(0.16, 1, 0.3, 1);
  }
  .lp-hero-intro-fade-up > *    { animation-name: lp-hero-fade-up; }
  .lp-hero-intro-fade-down > *  { animation-name: lp-hero-fade-down; }
  .lp-hero-intro-slide-right > * { animation-name: lp-hero-slide-right; }
  .lp-hero-intro-slide-left > *  { animation-name: lp-hero-slide-left; }
  .lp-hero-intro-zoom-in > *    { animation-name: lp-hero-zoom-in; }
  .lp-hero-intro-blur-in > *    { animation-name: lp-hero-blur-in; }

  /* ═══════════════════════════════════════════════════════════════════
     Hero Decorative Background Shapes (SVG-based via inline styles)
     ═══════════════════════════════════════════════════════════════════ */
  .lp-hero-bg-shape {
    position: absolute;
    inset: 0;
    overflow: hidden;
    pointer-events: none;
    z-index: 0;
  }
  .lp-hero-bg-shape svg {
    position: absolute;
    width: 100%;
    height: 100%;
  }

  @keyframes lp-shape-float-1 {
    0%, 100% { transform: translate(0, 0) rotate(0deg); }
    25% { transform: translate(15px, -20px) rotate(5deg); }
    75% { transform: translate(-10px, 10px) rotate(-3deg); }
  }
  @keyframes lp-shape-float-2 {
    0%, 100% { transform: translate(0, 0) rotate(0deg); }
    50% { transform: translate(-20px, 15px) rotate(-6deg); }
  }
  .lp-shape-animate-1 { animation: lp-shape-float-1 12s ease-in-out infinite; }
  .lp-shape-animate-2 { animation: lp-shape-float-2 16s ease-in-out infinite; }

  /* ═══════════════════════════════════════════════════════════════
     Hero Mask Styles — CSS mask-image edge effects
     ═══════════════════════════════════════════════════════════════ */

  .lp-hero-mask {
    -webkit-mask-size: 100% 100%;
    mask-size: 100% 100%;
    -webkit-mask-repeat: no-repeat;
    mask-repeat: no-repeat;
  }

  /* Brush Stroke — wide organic brush strokes on edges */
  .lp-hero-mask-brush-stroke {
    -webkit-mask-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 1440 900'%3E%3Cdefs%3E%3Cfilter id='b'%3E%3CfeTurbulence type='turbulence' baseFrequency='0.015 0.04' numOctaves='4' seed='2'/%3E%3CfeDisplacementMap in='SourceGraphic' scale='35'/%3E%3C/filter%3E%3C/defs%3E%3Crect x='40' y='30' width='1360' height='840' rx='8' fill='white' filter='url(%23b)'/%3E%3C/svg%3E");
    mask-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 1440 900'%3E%3Cdefs%3E%3Cfilter id='b'%3E%3CfeTurbulence type='turbulence' baseFrequency='0.015 0.04' numOctaves='4' seed='2'/%3E%3CfeDisplacementMap in='SourceGraphic' scale='35'/%3E%3C/filter%3E%3C/defs%3E%3Crect x='40' y='30' width='1360' height='840' rx='8' fill='white' filter='url(%23b)'/%3E%3C/svg%3E");
  }

  /* Torn Paper — jagged ripped edges */
  .lp-hero-mask-torn-paper {
    -webkit-mask-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 1440 900'%3E%3Cdefs%3E%3Cfilter id='t'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.04 0.08' numOctaves='5' seed='7'/%3E%3CfeDisplacementMap in='SourceGraphic' scale='45'/%3E%3C/filter%3E%3C/defs%3E%3Crect x='20' y='15' width='1400' height='870' fill='white' filter='url(%23t)'/%3E%3C/svg%3E");
    mask-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 1440 900'%3E%3Cdefs%3E%3Cfilter id='t'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.04 0.08' numOctaves='5' seed='7'/%3E%3CfeDisplacementMap in='SourceGraphic' scale='45'/%3E%3C/filter%3E%3C/defs%3E%3Crect x='20' y='15' width='1400' height='870' fill='white' filter='url(%23t)'/%3E%3C/svg%3E");
  }

  /* Distressed / Grunge Edge — heavy noise erosion on borders */
  .lp-hero-mask-distressed {
    -webkit-mask-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 1440 900'%3E%3Cdefs%3E%3Cfilter id='d'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.065' numOctaves='6' seed='3'/%3E%3CfeDisplacementMap in='SourceGraphic' scale='55'/%3E%3C/filter%3E%3C/defs%3E%3Crect x='30' y='25' width='1380' height='850' rx='4' fill='white' filter='url(%23d)'/%3E%3C/svg%3E");
    mask-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 1440 900'%3E%3Cdefs%3E%3Cfilter id='d'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.065' numOctaves='6' seed='3'/%3E%3CfeDisplacementMap in='SourceGraphic' scale='55'/%3E%3C/filter%3E%3C/defs%3E%3Crect x='30' y='25' width='1380' height='850' rx='4' fill='white' filter='url(%23d)'/%3E%3C/svg%3E");
  }

  /* Deckle Edge — soft feathered handmade-paper look */
  .lp-hero-mask-deckle-edge {
    -webkit-mask-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 1440 900'%3E%3Cdefs%3E%3Cfilter id='dk'%3E%3CfeTurbulence type='turbulence' baseFrequency='0.025 0.06' numOctaves='3' seed='12'/%3E%3CfeDisplacementMap in='SourceGraphic' scale='28'/%3E%3CfeGaussianBlur stdDeviation='1'/%3E%3C/filter%3E%3C/defs%3E%3Crect x='25' y='20' width='1390' height='860' rx='12' fill='white' filter='url(%23dk)'/%3E%3C/svg%3E");
    mask-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 1440 900'%3E%3Cdefs%3E%3Cfilter id='dk'%3E%3CfeTurbulence type='turbulence' baseFrequency='0.025 0.06' numOctaves='3' seed='12'/%3E%3CfeDisplacementMap in='SourceGraphic' scale='28'/%3E%3CfeGaussianBlur stdDeviation='1'/%3E%3C/filter%3E%3C/defs%3E%3Crect x='25' y='20' width='1390' height='860' rx='12' fill='white' filter='url(%23dk)'/%3E%3C/svg%3E");
  }

  /* Painted — thick paint brush border, organic and irregular */
  .lp-hero-mask-painted {
    -webkit-mask-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 1440 900'%3E%3Cdefs%3E%3Cfilter id='p'%3E%3CfeTurbulence type='turbulence' baseFrequency='0.008 0.03' numOctaves='3' seed='5'/%3E%3CfeDisplacementMap in='SourceGraphic' scale='50'/%3E%3CfeGaussianBlur stdDeviation='2'/%3E%3C/filter%3E%3C/defs%3E%3Crect x='50' y='40' width='1340' height='820' rx='20' fill='white' filter='url(%23p)'/%3E%3C/svg%3E");
    mask-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 1440 900'%3E%3Cdefs%3E%3Cfilter id='p'%3E%3CfeTurbulence type='turbulence' baseFrequency='0.008 0.03' numOctaves='3' seed='5'/%3E%3CfeDisplacementMap in='SourceGraphic' scale='50'/%3E%3CfeGaussianBlur stdDeviation='2'/%3E%3C/filter%3E%3C/defs%3E%3Crect x='50' y='40' width='1340' height='820' rx='20' fill='white' filter='url(%23p)'/%3E%3C/svg%3E");
  }

  /* Diagonal Rough — angled rough cut */
  .lp-hero-mask-diagonal-rough {
    -webkit-mask-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 1440 900'%3E%3Cdefs%3E%3Cfilter id='dr'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.03 0.05' numOctaves='4' seed='9'/%3E%3CfeDisplacementMap in='SourceGraphic' scale='30'/%3E%3C/filter%3E%3C/defs%3E%3Cpolygon points='60,0 1440,0 1440,900 0,900 0,80' fill='white' filter='url(%23dr)'/%3E%3C/svg%3E");
    mask-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 1440 900'%3E%3Cdefs%3E%3Cfilter id='dr'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.03 0.05' numOctaves='4' seed='9'/%3E%3CfeDisplacementMap in='SourceGraphic' scale='30'/%3E%3C/filter%3E%3C/defs%3E%3Cpolygon points='60,0 1440,0 1440,900 0,900 0,80' fill='white' filter='url(%23dr)'/%3E%3C/svg%3E");
  }

  /* Wave Rough — wavy rough organic edges */
  .lp-hero-mask-wave-rough {
    -webkit-mask-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 1440 900'%3E%3Cdefs%3E%3Cfilter id='wr'%3E%3CfeTurbulence type='turbulence' baseFrequency='0.01 0.02' numOctaves='2' seed='15'/%3E%3CfeDisplacementMap in='SourceGraphic' scale='40'/%3E%3C/filter%3E%3C/defs%3E%3Cpath d='M0 60Q180 0 360 50T720 30T1080 60T1440 40V860Q1260 900 1080 850T720 870T360 850T0 870Z' fill='white' filter='url(%23wr)'/%3E%3C/svg%3E");
    mask-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 1440 900'%3E%3Cdefs%3E%3Cfilter id='wr'%3E%3CfeTurbulence type='turbulence' baseFrequency='0.01 0.02' numOctaves='2' seed='15'/%3E%3CfeDisplacementMap in='SourceGraphic' scale='40'/%3E%3C/filter%3E%3C/defs%3E%3Cpath d='M0 60Q180 0 360 50T720 30T1080 60T1440 40V860Q1260 900 1080 850T720 870T360 850T0 870Z' fill='white' filter='url(%23wr)'/%3E%3C/svg%3E");
  }

  /* ── Phase 2 reduced motion ── */
  @media (prefers-reduced-motion: reduce) {
    .lp-card-premium::before,
    .lp-card-glass-premium::before,
    .lp-mesh-bg::before,
    .lp-grain::before,
    .lp-card-spotlight::after,
    .lp-float-slow,
    .lp-float-medium,
    .lp-text-shimmer,
    .lp-typed-cursor {
      animation: none !important;
    }
    .lp-card-premium:hover,
    .lp-card-glass-premium:hover,
    .lp-tilt-hover:hover,
    .lp-btn-premium:hover,
    .lp-btn-outline-premium:hover,
    .lp-feature-card:hover,
    .lp-testimonial-card:hover,
    .lp-pricing-card:hover,
    .lp-gallery-item:hover,
    .lp-about-box:hover {
      transform: none !important;
    }
    .lp-stagger-premium > *,
    .lp-card-premium::before,
    .lp-faq-content,
    [class*="lp-card-entrance-"] > * {
      transition: none !important;
      animation: none !important;
      opacity: 1 !important;
      transform: none !important;
    }
    .lp-faq-open .lp-faq-content {
      max-height: 500px;
      opacity: 1;
    }
    .lp-feature-card:hover .lp-feature-icon {
      transform: none !important;
    }
  }
`

/**
 * @deprecated Use `generateLandingCssVariables` from `./landing-css-injector` instead.
 * This function only sets basic hex vars without HSL scales or 3-layer depth.
 * Kept for backward compatibility — will be removed in a future cleanup.
 */
export function generateCssVariables(colors: {
    primary: string
    secondary: string
    accent: string
    background: string
    primaryRgb: string
    secondaryRgb: string
}): string {
    return `
        .lp-root {
            --lp-primary: ${colors.primary};
            --lp-secondary: ${colors.secondary};
            --lp-accent: ${colors.accent};
            --lp-bg: ${colors.background};
            --lp-primary-rgb: ${colors.primaryRgb};
            --lp-secondary-rgb: ${colors.secondaryRgb};
        }
    `
}

/**
 * Theme settings type for CSS generation
 */
interface ThemeSettingsForCss {
    typography?: {
        headingFont?: string | null
        bodyFont?: string | null
        headingWeight?: number | string
        baseFontSize?: number | string
        lineHeight?: 'tight' | 'normal' | 'relaxed'
    }
    colors?: {
        textPrimary?: string | null
        textSecondary?: string | null
        textMuted?: string
        border?: string
        cardBackground?: string
    }
    spacing?: {
        sectionPadding?: 'compact' | 'normal' | 'spacious'
        containerWidth?: 'narrow' | 'default' | 'wide' | 'full'
    }
    style?: {
        borderRadius?: 'none' | 'sm' | 'md' | 'lg' | 'full'
        buttonRadius?: 'sharp' | 'rounded' | 'pill'
        cardRadius?: 'none' | 'sm' | 'md' | 'lg' | 'xl'
        dividerShape?: 'none' | 'wave' | 'curve' | 'triangle' | 'zigzag' | 'arrow' | 'tilt' | 'waves-layered'
        shadowIntensity?: 'none' | 'subtle' | 'medium' | 'strong'
        cardStyle?: 'flat' | 'bordered' | 'elevated'
        headingGradient?: boolean
        glassEffect?: boolean
        showDividers?: boolean
        hoverLift?: boolean
        scrollAnimations?: boolean
        premiumEffects?: boolean
        meshBackground?: boolean
        grainTexture?: boolean
        spotlightCursor?: boolean
        floatingDecorations?: boolean
        glowDividers?: boolean
        stepNumbers?: boolean
        progressRings?: boolean
    }
    animations?: {
        enabled?: boolean
        speed?: 'slow' | 'normal' | 'fast'
        type?: 'fade' | 'slide' | 'scale'
    }
    mode?: 'light' | 'dark' | 'auto'
}

/**
 * Generate CSS variables and styles from theme settings
 */
export function generateThemeStyles(theme: ThemeSettingsForCss | undefined | null, fontFamily: string): string {
    // Always generate styles, use defaults when theme is undefined
    const safeTheme = theme || {}

    const lineHeightMap = { tight: '1.25', normal: '1.5', relaxed: '1.75' }
    const sectionPaddingMap = { compact: '3rem', normal: '6rem', spacious: '8rem' }
    const containerWidthMap = { narrow: '56rem', default: '72rem', wide: '80rem', full: '100%' }
    const borderRadiusMap = { none: '0', sm: '0.25rem', md: '0.5rem', lg: '1rem', full: '1.5rem' }
    const shadowMap = {
        none: 'none',
        subtle: 'var(--lp-shadow-subtle)',
        medium: 'var(--lp-shadow-medium)',
        strong: 'var(--lp-shadow-strong)'
    }
    const animationSpeedMap = { slow: '0.8s', normal: '0.5s', fast: '0.3s' }

    const headingFont = safeTheme.typography?.headingFont || fontFamily || 'Readex Pro'
    const bodyFont = safeTheme.typography?.bodyFont || fontFamily || 'Readex Pro'
    const headingWeight = safeTheme.typography?.headingWeight || 700
    const baseFontSize = safeTheme.typography?.baseFontSize || 16
    const lineHeight = lineHeightMap[safeTheme.typography?.lineHeight || 'normal']
    
    const textMuted = safeTheme.colors?.textMuted || '#737373'
    const borderColor = safeTheme.colors?.border || '#E5E5E5'
    const cardBg = safeTheme.colors?.cardBackground || '#FFFFFF'
    
    const sectionPadding = sectionPaddingMap[safeTheme.spacing?.sectionPadding || 'normal']
    const containerWidth = containerWidthMap[safeTheme.spacing?.containerWidth || 'default']
    
    const borderRadius = borderRadiusMap[safeTheme.style?.borderRadius || 'md']
    const buttonRadiusMap = { sharp: '0', rounded: '0.5rem', pill: '9999px' }
    const cardRadiusMap = { none: '0', sm: '0.25rem', md: '0.5rem', lg: '1rem', xl: '1.5rem' }
    const buttonRadius = buttonRadiusMap[safeTheme.style?.buttonRadius || 'rounded']
    const cardRadius = cardRadiusMap[safeTheme.style?.cardRadius || 'md']
    const shadow = shadowMap[safeTheme.style?.shadowIntensity || 'medium']
    const cardStyle = safeTheme.style?.cardStyle || 'elevated'
    
    const animationsEnabled = safeTheme.animations?.enabled !== false
    const animationSpeed = animationSpeedMap[safeTheme.animations?.speed || 'normal']

    let cardBorder = 'none'
    let cardShadow = shadow
    if (cardStyle === 'flat') {
        cardShadow = 'none'
        cardBorder = 'none'
    } else if (cardStyle === 'bordered') {
        cardShadow = 'none'
        cardBorder = `1px solid ${borderColor}`
    }

    return `
        .lp-root {
            --lp-heading-font: ${headingFont}, sans-serif;
            --lp-body-font: ${bodyFont}, sans-serif;
            --lp-heading-weight: ${headingWeight};
            --lp-base-font-size: ${baseFontSize}px;
            --lp-line-height: ${lineHeight};
            --lp-text-muted: ${textMuted};
            --lp-border-color: ${borderColor};
            --lp-card-bg: ${cardBg};
            --lp-section-padding: ${sectionPadding};
            --lp-container-width: ${containerWidth};
            --lp-border-radius: ${borderRadius};
            --lp-button-radius: ${buttonRadius};
            --lp-card-radius: ${cardRadius};
            --lp-shadow: ${shadow};
            --lp-card-border: ${cardBorder};
            --lp-card-shadow: ${cardShadow};
            --lp-animation-speed: ${animationSpeed};
            --lp-section-title-size: 2.25rem;
            --lp-section-desc-size: 1.1rem;
            --lp-hero-title-size: clamp(2.25rem, 5vw, 3.75rem);
        }

        .lp-section-title {
            font-size: var(--lp-section-title-size);
            font-weight: var(--lp-heading-weight);
        }

        .lp-hero-title {
            font-size: var(--lp-hero-title-size);
            font-weight: var(--lp-heading-weight);
        }

        body.lp-body, .lp-root {
            font-family: var(--lp-body-font) !important;
            font-size: var(--lp-base-font-size) !important;
            line-height: var(--lp-line-height) !important;
        }

        .lp-root, .lp-root * {
            font-family: var(--lp-body-font) !important;
        }

        .lp-root h1, .lp-root h2, .lp-root h3, .lp-root h4, .lp-root h5, .lp-root h6, .lp-heading {
            font-family: var(--lp-heading-font) !important;
            font-weight: var(--lp-heading-weight) !important;
        }

        .lp-section {
            padding-top: var(--lp-section-padding);
            padding-bottom: var(--lp-section-padding);
        }

        .lp-container {
            max-width: var(--lp-container-width);
            margin: 0 auto;
        }

        .lp-card {
            background: var(--lp-card-bg);
            border: var(--lp-card-border);
            border-radius: var(--lp-card-radius);
            box-shadow: var(--lp-card-shadow);
        }

        .lp-feature-card,
        .lp-testimonial-card,
        .lp-pricing-card,
        .lp-faq-item,
        .lp-about-box,
        .lp-gallery-item {
            border: var(--lp-card-border);
            box-shadow: var(--lp-card-shadow);
        }

        .lp-root .lp-btn,
        .lp-root button[class*="lp-"],
        .lp-root a[class*="lp-btn"] {
            border-radius: var(--lp-button-radius);
        }

        .lp-text-muted {
            color: var(--lp-text-muted);
        }

        ${!animationsEnabled ? `
            .lp-animate {
                animation: none !important;
                opacity: 1 !important;
            }
        ` : `
            .lp-animate {
                animation-duration: var(--lp-animation-speed);
                ${safeTheme.animations?.type === 'slide' ? 'animation-name: slideInRight;' : ''}
                ${safeTheme.animations?.type === 'scale' ? 'animation-name: scaleIn;' : ''}
            }
        `}

        /* ═══ Phase 3: Global style toggles ═══ */

        ${safeTheme.style?.headingGradient === false ? `
            .lp-heading-gradient {
                background: none !important;
                -webkit-text-fill-color: var(--lp-primary-hex) !important;
                color: var(--lp-primary-hex) !important;
            }
        ` : ''}

        ${safeTheme.style?.glassEffect === false ? `
            .lp-glass, .lp-glass-strong, .lp-glass-subtle, .lp-glass-dark {
                backdrop-filter: none !important;
                -webkit-backdrop-filter: none !important;
            }
        ` : ''}

        ${safeTheme.style?.showDividers === false ? `
            .lp-section-divider,
            .lp-divider-glow {
                display: none !important;
            }
        ` : ''}

        ${safeTheme.style?.hoverLift === false ? `
            .lp-card:hover,
            .lp-card-premium:hover,
            .lp-card-glass-premium:hover {
                transform: none !important;
            }
        ` : ''}

        ${safeTheme.style?.scrollAnimations === false ? `
            .lp-reveal {
                opacity: 1 !important;
                transform: none !important;
                transition: none !important;
            }
            .lp-reveal .lp-stagger > *,
            .lp-stagger-premium > *,
            [class*="lp-card-entrance-"] > * {
                opacity: 1 !important;
                transform: none !important;
                transition: none !important;
                animation: none !important;
            }
        ` : ''}

        /* ═══ Phase 3: Premium effect toggles ═══ */

        ${safeTheme.style?.premiumEffects === false ? `
            /* Master premium toggle OFF — disable ALL premium effects */
            .lp-mesh-bg::before,
            .lp-grain::after,
            .lp-card-spotlight::before,
            .lp-decoration-ring,
            .lp-decoration-dot,
            .lp-divider-glow::before,
            .lp-divider-glow::after,
            .lp-feature-number,
            .lp-feature-connector,
            .lp-testimonial-quote,
            .lp-stat-ring svg { display: none !important; }
            .lp-card-premium { border: var(--lp-card-border) !important; box-shadow: var(--lp-card-shadow) !important; }
            .lp-card-premium:hover { transform: none !important; box-shadow: var(--lp-card-shadow) !important; }
            .lp-divider-glow { height: 1px !important; background: var(--lp-border-hex) !important; }
        ` : `
            ${safeTheme.style?.meshBackground === false ? `
                .lp-mesh-bg::before { display: none !important; }
            ` : ''}

            ${safeTheme.style?.grainTexture === false ? `
                .lp-grain::after { display: none !important; }
            ` : ''}

            ${safeTheme.style?.spotlightCursor === false ? `
                .lp-card-spotlight::before { display: none !important; }
            ` : ''}

            ${safeTheme.style?.floatingDecorations === false ? `
                .lp-decoration-ring,
                .lp-decoration-dot { display: none !important; }
            ` : ''}

            ${safeTheme.style?.glowDividers === false ? `
                .lp-divider-glow::before,
                .lp-divider-glow::after { display: none !important; }
                .lp-divider-glow { height: 1px !important; background: var(--lp-border-hex) !important; }
            ` : ''}

            ${safeTheme.style?.stepNumbers === false ? `
                .lp-feature-number { display: none !important; }
                .lp-feature-card { padding-top: 2rem !important; }
                .lp-feature-connector { display: none !important; }
            ` : ''}

            ${safeTheme.style?.progressRings === false ? `
                .lp-stat-ring svg { display: none !important; }
                .lp-stat-value { position: static !important; font-size: 2.5rem !important; }
                .lp-stat-ring { width: auto !important; height: auto !important; }
            ` : ''}
        `}
    `
}

/**
 * Section style overrides type for CSS generation
 */
interface SectionStyleOverridesForCss {
    background?: {
        type: 'color' | 'gradient' | 'image'
        color?: string
        gradient?: {
            from: string
            to: string
            direction: string
        }
        image?: {
            url: string
            overlay?: string
            overlayOpacity?: number
            position: 'cover' | 'contain' | 'fixed'
        }
    }
    padding?: {
        top: 'none' | 'sm' | 'md' | 'lg' | 'xl'
        bottom: 'none' | 'sm' | 'md' | 'lg' | 'xl'
    }
    layout?: {
        alignment: 'left' | 'center' | 'right'
        columns?: number
        maxWidth?: 'narrow' | 'default' | 'wide' | 'full'
    }
    animation?: {
        type: 'none' | 'fade' | 'slide-up' | 'slide-right' | 'scale'
        delay?: number
    }
    visibility?: {
        desktop: boolean
        tablet: boolean
        mobile: boolean
    }
    customClass?: string
    cardVariant?: 'default' | 'premium' | 'glass' | 'flat' | 'outlined'
    headingStyle?: 'gradient' | 'solid' | 'underline'
}

const PADDING_MAP = {
    none: '0',
    sm: '2rem',
    md: '4rem',
    lg: '6rem',
    xl: '8rem',
}

const MAX_WIDTH_MAP = {
    narrow: '56rem',
    default: '72rem',
    wide: '80rem',
    full: '100%',
}

const GRADIENT_DIRECTION_MAP: Record<string, string> = {
    'to-b': 'to bottom',
    'to-t': 'to top',
    'to-r': 'to right',
    'to-l': 'to left',
    'to-br': 'to bottom right',
    'to-bl': 'to bottom left',
}

/**
 * Generate inline styles for a section based on style overrides
 */
export function getSectionStyles(overrides: SectionStyleOverridesForCss | undefined): React.CSSProperties {
    if (!overrides) return {}

    const styles: React.CSSProperties = {}

    // Background
    if (overrides.background) {
        const bg = overrides.background
        if (bg.type === 'color' && bg.color) {
            styles.backgroundColor = bg.color
        } else if (bg.type === 'gradient' && bg.gradient) {
            const dir = GRADIENT_DIRECTION_MAP[bg.gradient.direction] || 'to bottom'
            styles.background = `linear-gradient(${dir}, ${bg.gradient.from}, ${bg.gradient.to})`
        } else if (bg.type === 'image' && bg.image?.url) {
            styles.backgroundImage = `url(${bg.image.url})`
            styles.backgroundSize = bg.image.position === 'contain' ? 'contain' : 'cover'
            styles.backgroundPosition = 'center'
            styles.backgroundAttachment = bg.image.position === 'fixed' ? 'fixed' : 'scroll'
        }
    }

    // Padding
    if (overrides.padding) {
        styles.paddingTop = PADDING_MAP[overrides.padding.top] || PADDING_MAP.lg
        styles.paddingBottom = PADDING_MAP[overrides.padding.bottom] || PADDING_MAP.lg
    }

    return styles
}

/**
 * Generate container styles for a section based on style overrides
 */
export function getSectionContainerStyles(overrides: SectionStyleOverridesForCss | undefined): React.CSSProperties {
    if (!overrides?.layout) return {}

    const styles: React.CSSProperties = {}

    if (overrides.layout.maxWidth) {
        styles.maxWidth = MAX_WIDTH_MAP[overrides.layout.maxWidth]
    }

    if (overrides.layout.alignment) {
        styles.textAlign = overrides.layout.alignment
    }

    // Expose columns as a CSS custom property so grids can read it
    if (overrides.layout.columns) {
        (styles as Record<string, unknown>)['--lp-section-columns'] = overrides.layout.columns
    }

    return styles
}

/**
 * Get animation class for a section
 */
export function getSectionAnimationClass(overrides: SectionStyleOverridesForCss | undefined): string {
    if (!overrides?.animation || overrides.animation.type === 'none') {
        return ''
    }

    const animMap: Record<string, string> = {
        'fade': 'lp-animate',
        'slide-up': 'lp-animate',
        'slide-right': 'lp-animate lp-slide-right',
        'scale': 'lp-animate lp-scale',
    }

    return animMap[overrides.animation.type] || 'lp-animate'
}

/**
 * Get animation delay style
 */
export function getSectionAnimationDelay(overrides: SectionStyleOverridesForCss | undefined): React.CSSProperties {
    if (!overrides?.animation?.delay) return {}
    return { animationDelay: `${overrides.animation.delay}ms` }
}

/**
 * Get visibility classes for responsive hiding
 */
export function getSectionVisibilityClass(overrides: SectionStyleOverridesForCss | undefined): string {
    if (!overrides) return ''

    const classes: string[] = []

    if (overrides.visibility) {
        if (!overrides.visibility.mobile) {
            classes.push('hidden sm:block')
        }
        if (!overrides.visibility.tablet) {
            classes.push('sm:hidden md:hidden lg:block')
        }
        if (!overrides.visibility.desktop) {
            classes.push('lg:hidden')
        }
    }

    // Append customClass if set
    if (overrides.customClass) {
        classes.push(overrides.customClass)
    }

    return classes.join(' ')
}

/**
 * Get card variant CSS class based on section style overrides.
 * Returns the appropriate card class or empty string for default.
 */
export function getSectionCardClass(overrides: SectionStyleOverridesForCss | undefined): string {
    const variant = overrides?.cardVariant
    if (!variant || variant === 'default') return ''
    const map: Record<string, string> = {
        premium: 'lp-card-premium',
        glass: 'lp-glass-strong',
        flat: 'lp-card-flat',
        outlined: 'lp-card-outlined',
    }
    return map[variant] || ''
}

/**
 * Get heading style CSS class based on section style overrides.
 * Returns the appropriate heading class or default gradient.
 */
export function getSectionHeadingClass(overrides: SectionStyleOverridesForCss | undefined): string {
    const style = overrides?.headingStyle
    if (!style || style === 'gradient') return 'lp-heading-gradient'
    const map: Record<string, string> = {
        solid: 'lp-heading-solid',
        underline: 'lp-heading-gradient lp-heading-underline',
    }
    return map[style] || 'lp-heading-gradient'
}

/**
 * Get background overlay element for image backgrounds
 */
export function getSectionOverlayStyles(overrides: SectionStyleOverridesForCss | undefined): React.CSSProperties | null {
    if (!overrides?.background?.image?.overlay) return null

    const opacity = (overrides.background.image.overlayOpacity ?? 50) / 100
    return {
        position: 'absolute',
        inset: 0,
        backgroundColor: overrides.background.image.overlay,
        opacity,
        pointerEvents: 'none',
    }
}

// ═══════════════════════════════════════════════════════════════════════════
// Auth UI Premium Styles
// ═══════════════════════════════════════════════════════════════════════════

export const authStyles = `
  /* ── Auth Modal Backdrop ── */
  .lp-auth-backdrop {
    position: fixed;
    inset: 0;
    z-index: 100;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 1rem;
  }
  .lp-auth-backdrop-overlay {
    position: absolute;
    inset: 0;
    background: rgba(0, 0, 0, 0.5);
    backdrop-filter: blur(8px);
    -webkit-backdrop-filter: blur(8px);
  }
  .lp-auth-backdrop-pattern .lp-auth-backdrop-overlay {
    background: rgba(0, 0, 0, 0.45);
  }
  .lp-auth-backdrop-pattern::before {
    content: '';
    position: absolute;
    inset: 0;
    background-image: radial-gradient(circle at 25% 25%, hsl(var(--lp-primary) / 0.08) 0%, transparent 50%),
                       radial-gradient(circle at 75% 75%, hsl(var(--lp-secondary) / 0.06) 0%, transparent 50%);
    pointer-events: none;
    z-index: 0;
  }

  /* ── Auth Modal Container ── */
  .lp-auth-modal {
    position: relative;
    z-index: 1;
    width: 100%;
    overflow: hidden;
    border: 1px solid var(--lp-border-hex, #E5E5E5);
  }
  .lp-auth-modal-sm { max-width: 380px; }
  .lp-auth-modal-md { max-width: 440px; }
  .lp-auth-modal-lg { max-width: 520px; }

  /* Modal style variants */
  .lp-auth-modal-glass {
    background: rgba(255, 255, 255, 0.85);
    backdrop-filter: blur(24px) saturate(1.5);
    -webkit-backdrop-filter: blur(24px) saturate(1.5);
    border-radius: 1.25rem;
    box-shadow: 0 20px 60px -12px hsl(var(--lp-primary) / 0.12),
                0 8px 24px -8px rgba(0,0,0,0.08),
                inset 0 1px 0 rgba(255,255,255,0.6);
  }
  .lp-dark .lp-auth-modal-glass {
    background: rgba(26, 26, 26, 0.9);
    box-shadow: 0 20px 60px -12px hsl(var(--lp-primary) / 0.2),
                0 8px 24px -8px rgba(0,0,0,0.3),
                inset 0 1px 0 rgba(255,255,255,0.05);
  }
  .lp-auth-modal-solid {
    background: var(--lp-card-bg, #ffffff);
    border-radius: 1rem;
    box-shadow: 0 20px 60px -12px rgba(0,0,0,0.15), 0 8px 24px -8px rgba(0,0,0,0.08);
  }
  .lp-auth-modal-gradient {
    background: linear-gradient(180deg, var(--lp-card-bg, #ffffff) 0%, hsl(var(--lp-primary) / 0.03) 100%);
    border-radius: 1.25rem;
    box-shadow: 0 20px 60px -12px hsl(var(--lp-primary) / 0.15), 0 8px 24px -8px rgba(0,0,0,0.08);
  }
  .lp-auth-modal-minimal {
    background: var(--lp-card-bg, #ffffff);
    border-radius: 0.75rem;
    box-shadow: 0 4px 24px rgba(0,0,0,0.08);
    border: 1px solid var(--lp-border-hex, #E5E5E5);
  }

  /* ── Modal Position ── */
  .lp-auth-pos-center { justify-content: center; }
  .lp-auth-pos-right { justify-content: flex-end; padding-inline-end: 3rem; }
  .lp-auth-pos-left { justify-content: flex-start; padding-inline-start: 3rem; }
  @media (max-width: 640px) {
    .lp-auth-pos-right, .lp-auth-pos-left { justify-content: center; padding: 1rem; }
  }

  /* ── Modal Entrance Animations ── */
  @keyframes lp-auth-fade-in {
    from { opacity: 0; }
    to { opacity: 1; }
  }
  @keyframes lp-auth-slide-up {
    from { opacity: 0; transform: translateY(30px); }
    to { opacity: 1; transform: translateY(0); }
  }
  @keyframes lp-auth-scale-in {
    from { opacity: 0; transform: scale(0.92); }
    to { opacity: 1; transform: scale(1); }
  }
  .lp-auth-anim-fade { animation: lp-auth-fade-in 0.3s ease-out; }
  .lp-auth-anim-slide-up { animation: lp-auth-slide-up 0.4s cubic-bezier(0.16, 1, 0.3, 1); }
  .lp-auth-anim-scale { animation: lp-auth-scale-in 0.35s cubic-bezier(0.16, 1, 0.3, 1); }
  .lp-auth-backdrop-overlay {
    animation: lp-auth-fade-in 0.25s ease-out;
  }

  /* ── Modal Header ── */
  .lp-auth-header {
    padding: 1.75rem 2rem 1.25rem;
    text-align: center;
    position: relative;
  }
  .lp-auth-header-gradient {
    background: linear-gradient(135deg, hsl(var(--lp-primary) / 0.06), hsl(var(--lp-secondary) / 0.04));
  }
  .lp-auth-header-solid {
    background: hsl(var(--lp-primary) / 0.03);
  }
  .lp-auth-header-minimal {
    padding-bottom: 0.75rem;
  }
  .lp-auth-header-divider {
    height: 1px;
    margin: 0 2rem;
    background: linear-gradient(90deg, transparent, hsl(var(--lp-primary) / 0.15), hsl(var(--lp-secondary) / 0.15), transparent);
  }
  .lp-auth-header-logo {
    width: 48px;
    height: 48px;
    border-radius: 0.75rem;
    object-fit: contain;
    margin: 0 auto 0.75rem;
    box-shadow: 0 4px 12px hsl(var(--lp-primary) / 0.1);
  }
  .lp-auth-header-title {
    font-size: 1.25rem;
    font-weight: 700;
    background: linear-gradient(135deg, var(--lp-primary-hex), var(--lp-secondary-hex));
    -webkit-background-clip: text;
    -webkit-text-fill-color: transparent;
    background-clip: text;
  }
  .lp-auth-header-subtitle {
    font-size: 0.875rem;
    color: var(--lp-text-muted, #737373);
    margin-top: 0.25rem;
  }

  /* ── Auth Tabs ── */
  .lp-auth-tabs {
    display: flex;
    gap: 0.25rem;
    padding: 0.25rem;
    margin: 0 1.5rem;
    border-radius: 0.75rem;
    background: hsl(var(--lp-primary) / 0.05);
    border: 1px solid hsl(var(--lp-primary) / 0.08);
  }
  .lp-auth-tab {
    flex: 1;
    padding: 0.625rem 1rem;
    border-radius: 0.5rem;
    font-size: 0.875rem;
    font-weight: 600;
    cursor: pointer;
    transition: all 0.3s cubic-bezier(0.16, 1, 0.3, 1);
    border: none;
    background: transparent;
    color: var(--lp-text-muted, #737373);
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 0.5rem;
  }
  .lp-auth-tab:hover:not(.lp-auth-tab-active) {
    color: var(--lp-primary-hex);
    background: hsl(var(--lp-primary) / 0.05);
  }
  .lp-auth-tab-active {
    background: linear-gradient(135deg, var(--lp-primary-hex), var(--lp-secondary-hex));
    color: var(--lp-primary-foreground, #ffffff);
    box-shadow: 0 2px 8px hsl(var(--lp-primary) / 0.25);
  }

  /* ── Method Toggle (Email/Phone) ── */
  .lp-auth-method-toggle {
    display: flex;
    gap: 0.5rem;
    padding: 0 1.5rem;
    margin-top: 1rem;
  }
  .lp-auth-method-btn {
    flex: 1;
    padding: 0.5rem;
    border-radius: 0.5rem;
    font-size: 0.8125rem;
    font-weight: 500;
    cursor: pointer;
    transition: all 0.25s ease;
    border: 1.5px solid var(--lp-border-hex, #E5E5E5);
    background: transparent;
    color: var(--lp-text-muted, #737373);
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 0.375rem;
  }
  .lp-auth-method-btn:hover:not(.lp-auth-method-active) {
    border-color: hsl(var(--lp-primary) / 0.3);
    color: var(--lp-primary-hex);
  }
  .lp-auth-method-active {
    border-color: var(--lp-primary-hex);
    background: hsl(var(--lp-primary) / 0.06);
    color: var(--lp-primary-hex);
    font-weight: 600;
  }

  /* ── Auth Form Body ── */
  .lp-auth-body {
    padding: 1.5rem 2rem 2rem;
  }

  /* ── Auth Inputs ── */
  .lp-auth-input-group {
    position: relative;
    margin-bottom: 1rem;
  }
  .lp-auth-input-icon {
    position: absolute;
    top: 50%;
    transform: translateY(-50%);
    inset-inline-start: 0.875rem;
    color: var(--lp-text-muted, #737373);
    pointer-events: none;
    transition: color 0.2s ease;
    z-index: 1;
  }
  .lp-auth-input-group:focus-within .lp-auth-input-icon {
    color: var(--lp-primary-hex);
  }
  .lp-auth-input {
    width: 100%;
    padding: 0.75rem 1rem;
    font-size: 0.9375rem;
    color: var(--lp-text, #0A0A0A);
    background: var(--lp-card-bg, #ffffff);
    border: 1.5px solid var(--lp-border-hex, #E5E5E5);
    outline: none;
    transition: all 0.25s cubic-bezier(0.16, 1, 0.3, 1);
  }
  .lp-auth-input::placeholder {
    color: var(--lp-text-muted, #737373);
    opacity: 0.7;
  }
  .lp-auth-input:focus {
    border-color: var(--lp-primary-hex);
    box-shadow: 0 0 0 3px hsl(var(--lp-primary) / 0.1), 0 2px 8px hsl(var(--lp-primary) / 0.06);
  }
  .lp-auth-input.has-icon {
    padding-inline-start: 2.75rem;
  }

  /* Input radius variants */
  .lp-auth-input-r-none { border-radius: 0; }
  .lp-auth-input-r-sm { border-radius: 0.375rem; }
  .lp-auth-input-r-md { border-radius: 0.5rem; }
  .lp-auth-input-r-lg { border-radius: 0.75rem; }
  .lp-auth-input-r-full { border-radius: 9999px; }

  /* Input style variants */
  .lp-auth-input-filled {
    background: hsl(var(--lp-primary) / 0.03);
    border-color: transparent;
  }
  .lp-auth-input-filled:focus {
    background: var(--lp-card-bg, #ffffff);
    border-color: var(--lp-primary-hex);
  }
  .lp-auth-input-underline {
    border: none;
    border-bottom: 2px solid var(--lp-border-hex, #E5E5E5);
    border-radius: 0 !important;
    padding-inline-start: 0.25rem;
    background: transparent;
  }
  .lp-auth-input-underline:focus {
    border-bottom-color: var(--lp-primary-hex);
    box-shadow: 0 2px 0 0 hsl(var(--lp-primary) / 0.15);
  }
  .lp-auth-input-underline.has-icon {
    padding-inline-start: 2rem;
  }
  .lp-auth-input-pill {
    border-radius: 9999px !important;
    padding-inline-start: 1.25rem;
  }
  .lp-auth-input-pill.has-icon {
    padding-inline-start: 2.75rem;
  }

  /* Password toggle */
  .lp-auth-pw-toggle {
    position: absolute;
    top: 50%;
    transform: translateY(-50%);
    inset-inline-end: 0.75rem;
    padding: 0.25rem;
    border: none;
    background: none;
    color: var(--lp-text-muted, #737373);
    cursor: pointer;
    transition: color 0.2s;
    z-index: 1;
  }
  .lp-auth-pw-toggle:hover {
    color: var(--lp-primary-hex);
  }

  /* Floating label */
  .lp-auth-float-label {
    position: absolute;
    top: 50%;
    transform: translateY(-50%);
    inset-inline-start: 1rem;
    font-size: 0.9375rem;
    color: var(--lp-text-muted, #737373);
    pointer-events: none;
    transition: all 0.2s ease;
    background: var(--lp-card-bg, #ffffff);
    padding: 0 0.25rem;
  }
  .lp-auth-float-label.has-icon {
    inset-inline-start: 2.75rem;
  }
  .lp-auth-input:focus ~ .lp-auth-float-label,
  .lp-auth-input:not(:placeholder-shown) ~ .lp-auth-float-label {
    top: 0;
    font-size: 0.75rem;
    color: var(--lp-primary-hex);
    font-weight: 600;
  }

  /* ── Auth Buttons ── */
  .lp-auth-btn {
    width: 100%;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 0.5rem;
    font-weight: 600;
    cursor: pointer;
    border: none;
    transition: all 0.3s cubic-bezier(0.16, 1, 0.3, 1);
    position: relative;
    overflow: hidden;
  }
  .lp-auth-btn:disabled {
    opacity: 0.6;
    cursor: not-allowed;
    transform: none !important;
  }
  .lp-auth-btn:not(:disabled):hover {
    transform: translateY(-1px);
  }
  .lp-auth-btn:not(:disabled):active {
    transform: translateY(0) scale(0.98);
  }

  /* Button sizes */
  .lp-auth-btn-sm { padding: 0.625rem 1.25rem; font-size: 0.875rem; }
  .lp-auth-btn-md { padding: 0.8125rem 1.5rem; font-size: 0.9375rem; }
  .lp-auth-btn-lg { padding: 1rem 2rem; font-size: 1rem; }

  /* Button radius */
  .lp-auth-btn-r-none { border-radius: 0; }
  .lp-auth-btn-r-sm { border-radius: 0.375rem; }
  .lp-auth-btn-r-md { border-radius: 0.5rem; }
  .lp-auth-btn-r-lg { border-radius: 0.75rem; }
  .lp-auth-btn-r-full { border-radius: 9999px; }

  /* Button style variants */
  .lp-auth-btn-solid {
    background: var(--lp-primary-hex);
    color: var(--lp-primary-foreground, #ffffff);
    box-shadow: 0 4px 12px hsl(var(--lp-primary) / 0.25);
  }
  .lp-auth-btn-solid:not(:disabled):hover {
    box-shadow: 0 6px 20px hsl(var(--lp-primary) / 0.35);
  }
  .lp-auth-btn-gradient {
    background: linear-gradient(135deg, var(--lp-primary-hex), var(--lp-secondary-hex));
    color: var(--lp-primary-foreground, #ffffff);
    box-shadow: 0 4px 16px hsl(var(--lp-primary) / 0.3);
  }
  .lp-auth-btn-gradient:not(:disabled):hover {
    box-shadow: 0 8px 24px hsl(var(--lp-primary) / 0.4);
  }
  .lp-auth-btn-outline {
    background: transparent;
    border: 2px solid var(--lp-primary-hex);
    color: var(--lp-primary-hex);
  }
  .lp-auth-btn-outline:not(:disabled):hover {
    background: hsl(var(--lp-primary) / 0.05);
  }
  .lp-auth-btn-glass {
    background: hsl(var(--lp-primary) / 0.1);
    backdrop-filter: blur(12px);
    color: var(--lp-primary-hex);
    border: 1px solid hsl(var(--lp-primary) / 0.2);
  }
  .lp-auth-btn-glass:not(:disabled):hover {
    background: hsl(var(--lp-primary) / 0.15);
  }

  /* Button shimmer effect */
  @keyframes lp-auth-shimmer {
    0% { transform: translateX(-100%); }
    100% { transform: translateX(100%); }
  }
  .lp-auth-btn-shimmer::after {
    content: '';
    position: absolute;
    inset: 0;
    background: linear-gradient(90deg, transparent 0%, rgba(255,255,255,0.15) 50%, transparent 100%);
    transform: translateX(-100%);
    animation: lp-auth-shimmer 2.5s ease-in-out infinite;
    pointer-events: none;
  }

  /* ── Remember Me Checkbox ── */
  .lp-auth-checkbox {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    margin-bottom: 1.25rem;
    cursor: pointer;
  }
  .lp-auth-checkbox-box {
    width: 1.125rem;
    height: 1.125rem;
    border-radius: 0.25rem;
    border: 1.5px solid var(--lp-border-hex, #E5E5E5);
    display: flex;
    align-items: center;
    justify-content: center;
    transition: all 0.2s ease;
    flex-shrink: 0;
    cursor: pointer;
  }
  .lp-auth-checkbox-box.checked {
    background: var(--lp-primary-hex);
    border-color: var(--lp-primary-hex);
  }
  .lp-auth-checkbox-label {
    font-size: 0.8125rem;
    color: var(--lp-text-muted, #737373);
    user-select: none;
  }

  /* ── OTP Digit Boxes ── */
  .lp-auth-otp-container {
    display: flex;
    gap: 0.5rem;
    justify-content: center;
    direction: ltr;
  }
  .lp-auth-otp-digit {
    width: 3rem;
    height: 3.5rem;
    text-align: center;
    font-size: 1.5rem;
    font-weight: 700;
    border: 2px solid var(--lp-border-hex, #E5E5E5);
    border-radius: 0.75rem;
    background: var(--lp-card-bg, #ffffff);
    color: var(--lp-text, #0A0A0A);
    outline: none;
    transition: all 0.25s cubic-bezier(0.16, 1, 0.3, 1);
    caret-color: var(--lp-primary-hex);
  }
  .lp-auth-otp-digit:focus {
    border-color: var(--lp-primary-hex);
    box-shadow: 0 0 0 3px hsl(var(--lp-primary) / 0.12), 0 4px 12px hsl(var(--lp-primary) / 0.08);
    transform: translateY(-2px);
  }
  .lp-auth-otp-digit.filled {
    border-color: var(--lp-primary-hex);
    background: hsl(var(--lp-primary) / 0.04);
  }

  /* ── Field Entrance Animations ── */
  @keyframes lp-auth-field-fade {
    from { opacity: 0; transform: translateY(8px); }
    to { opacity: 1; transform: translateY(0); }
  }
  @keyframes lp-auth-field-slide {
    from { opacity: 0; transform: translateX(16px); }
    to { opacity: 1; transform: translateX(0); }
  }
  [dir="rtl"] .lp-auth-field-slide-anim {
    animation-name: lp-auth-field-slide-rtl;
  }
  @keyframes lp-auth-field-slide-rtl {
    from { opacity: 0; transform: translateX(-16px); }
    to { opacity: 1; transform: translateX(0); }
  }
  .lp-auth-field-fade-anim {
    animation: lp-auth-field-fade 0.35s ease-out both;
  }
  .lp-auth-field-slide-anim {
    animation: lp-auth-field-slide 0.35s cubic-bezier(0.16, 1, 0.3, 1) both;
  }
  .lp-auth-field-delay-1 { animation-delay: 0.05s; }
  .lp-auth-field-delay-2 { animation-delay: 0.1s; }
  .lp-auth-field-delay-3 { animation-delay: 0.15s; }
  .lp-auth-field-delay-4 { animation-delay: 0.2s; }
  .lp-auth-field-delay-5 { animation-delay: 0.25s; }

  /* ── Tab Content Transitions ── */
  @keyframes lp-auth-tab-slide-in {
    from { opacity: 0; transform: translateX(12px); }
    to { opacity: 1; transform: translateX(0); }
  }
  @keyframes lp-auth-tab-fade-in {
    from { opacity: 0; }
    to { opacity: 1; }
  }
  .lp-auth-tab-slide-content {
    animation: lp-auth-tab-slide-in 0.3s cubic-bezier(0.16, 1, 0.3, 1);
  }
  .lp-auth-tab-fade-content {
    animation: lp-auth-tab-fade-in 0.25s ease-out;
  }

  /* ── Error Message ── */
  .lp-auth-error {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    padding: 0.75rem 1rem;
    border-radius: 0.625rem;
    background: hsl(0 80% 50% / 0.08);
    border: 1px solid hsl(0 80% 50% / 0.15);
    color: hsl(0 80% 40%);
    font-size: 0.8125rem;
    margin-bottom: 1rem;
    animation: lp-auth-field-fade 0.3s ease-out;
  }

  /* ── Success Message ── */
  .lp-auth-success {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 1rem;
    padding: 2rem;
    text-align: center;
    animation: lp-auth-scale-in 0.4s cubic-bezier(0.16, 1, 0.3, 1);
  }
  .lp-auth-success-icon {
    width: 56px;
    height: 56px;
    border-radius: 50%;
    display: flex;
    align-items: center;
    justify-content: center;
    background: linear-gradient(135deg, #10B981, #059669);
    color: #ffffff;
    box-shadow: 0 8px 24px rgba(16, 185, 129, 0.3);
  }

  /* ── Auth Link / Switch ── */
  .lp-auth-link {
    font-size: 0.8125rem;
    color: var(--lp-primary-hex);
    font-weight: 600;
    cursor: pointer;
    transition: opacity 0.2s;
    background: none;
    border: none;
    padding: 0;
    text-decoration: none;
  }
  .lp-auth-link:hover {
    opacity: 0.75;
  }

  /* ── Auth Close Button ── */
  .lp-auth-close {
    position: absolute;
    top: 1rem;
    inset-inline-end: 1rem;
    width: 2rem;
    height: 2rem;
    border-radius: 50%;
    display: flex;
    align-items: center;
    justify-content: center;
    border: none;
    background: hsl(var(--lp-primary) / 0.06);
    color: var(--lp-text-muted, #737373);
    cursor: pointer;
    transition: all 0.2s ease;
    z-index: 10;
  }
  .lp-auth-close:hover {
    background: hsl(var(--lp-primary) / 0.12);
    color: var(--lp-text, #0A0A0A);
  }

  /* ── Header Auth Buttons (Landing Page Header) ── */
  .lp-auth-hdr-btn {
    display: inline-flex;
    align-items: center;
    gap: 0.375rem;
    font-weight: 600;
    font-size: 0.875rem;
    cursor: pointer;
    transition: all 0.3s cubic-bezier(0.16, 1, 0.3, 1);
    border: none;
    white-space: nowrap;
  }
  .lp-auth-hdr-text {
    color: var(--lp-primary-hex);
    background: none;
    padding: 0.5rem 0.75rem;
  }
  .lp-auth-hdr-text:hover { opacity: 0.7; }
  .lp-auth-hdr-ghost {
    color: var(--lp-primary-hex);
    background: transparent;
    padding: 0.5rem 1rem;
    border-radius: 0.5rem;
  }
  .lp-auth-hdr-ghost:hover {
    background: hsl(var(--lp-primary) / 0.06);
  }
  .lp-auth-hdr-outline {
    color: var(--lp-primary-hex);
    background: transparent;
    padding: 0.5rem 1rem;
    border-radius: 0.5rem;
    border: 1.5px solid hsl(var(--lp-primary) / 0.3) !important;
  }
  .lp-auth-hdr-outline:hover {
    border-color: var(--lp-primary-hex) !important;
    background: hsl(var(--lp-primary) / 0.04);
  }
  .lp-auth-hdr-pill {
    color: var(--lp-primary-hex);
    background: hsl(var(--lp-primary) / 0.06);
    padding: 0.5rem 1.25rem;
    border-radius: 9999px;
  }
  .lp-auth-hdr-pill:hover {
    background: hsl(var(--lp-primary) / 0.1);
  }
  .lp-auth-hdr-solid {
    color: var(--lp-primary-foreground, #ffffff);
    background: var(--lp-primary-hex);
    padding: 0.5rem 1.25rem;
    border-radius: 0.5rem;
    box-shadow: 0 2px 8px hsl(var(--lp-primary) / 0.2);
  }
  .lp-auth-hdr-solid:hover {
    box-shadow: 0 4px 16px hsl(var(--lp-primary) / 0.3);
    transform: translateY(-1px);
  }
  .lp-auth-hdr-gradient {
    color: var(--lp-primary-foreground, #ffffff);
    background: linear-gradient(135deg, var(--lp-primary-hex), var(--lp-secondary-hex));
    padding: 0.5rem 1.25rem;
    border-radius: 0.5rem;
    box-shadow: 0 2px 8px hsl(var(--lp-primary) / 0.25);
  }
  .lp-auth-hdr-gradient:hover {
    box-shadow: 0 6px 20px hsl(var(--lp-primary) / 0.35);
    transform: translateY(-1px);
  }
  .lp-auth-hdr-pill-signup {
    color: var(--lp-primary-foreground, #ffffff);
    background: linear-gradient(135deg, var(--lp-primary-hex), var(--lp-secondary-hex));
    padding: 0.5rem 1.5rem;
    border-radius: 9999px;
    box-shadow: 0 2px 10px hsl(var(--lp-primary) / 0.25);
  }
  .lp-auth-hdr-pill-signup:hover {
    box-shadow: 0 6px 20px hsl(var(--lp-primary) / 0.35);
    transform: translateY(-1px);
  }
  .lp-auth-hdr-glow {
    color: var(--lp-primary-foreground, #ffffff);
    background: linear-gradient(135deg, var(--lp-primary-hex), var(--lp-secondary-hex));
    padding: 0.5rem 1.25rem;
    border-radius: 0.5rem;
    box-shadow: 0 0 16px hsl(var(--lp-primary) / 0.35), 0 4px 12px hsl(var(--lp-primary) / 0.2);
  }
  .lp-auth-hdr-glow:hover {
    box-shadow: 0 0 24px hsl(var(--lp-primary) / 0.45), 0 6px 20px hsl(var(--lp-primary) / 0.3);
    transform: translateY(-1px);
  }

  /* ── Loading Spinner ── */
  @keyframes lp-auth-spin {
    to { transform: rotate(360deg); }
  }
  .lp-auth-spinner {
    width: 1.125rem;
    height: 1.125rem;
    border: 2px solid currentColor;
    border-top-color: transparent;
    border-radius: 50%;
    animation: lp-auth-spin 0.6s linear infinite;
  }

  /* ── Phone Input with Country Code ── */
  .lp-auth-phone-group {
    display: flex;
    gap: 0.5rem;
    align-items: stretch;
  }
  .lp-auth-country-select {
    width: 5.5rem;
    padding: 0.75rem 0.5rem;
    font-size: 0.875rem;
    border: 1.5px solid var(--lp-border-hex, #E5E5E5);
    background: var(--lp-card-bg, #ffffff);
    color: var(--lp-text, #0A0A0A);
    outline: none;
    transition: all 0.25s ease;
    direction: ltr;
    text-align: center;
    cursor: pointer;
    appearance: none;
    -webkit-appearance: none;
  }
  .lp-auth-country-select:focus {
    border-color: var(--lp-primary-hex);
    box-shadow: 0 0 0 3px hsl(var(--lp-primary) / 0.1);
  }

  /* ── Auth Footer / Divider ── */
  .lp-auth-or-divider {
    display: flex;
    align-items: center;
    gap: 1rem;
    margin: 1.25rem 0;
    color: var(--lp-text-muted, #737373);
    font-size: 0.8125rem;
  }
  .lp-auth-or-divider::before,
  .lp-auth-or-divider::after {
    content: '';
    flex: 1;
    height: 1px;
    background: linear-gradient(90deg, transparent, var(--lp-border-hex, #E5E5E5), transparent);
  }
`
