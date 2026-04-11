-- ═══════════════════════════════════════════════════════════════════════════
-- Add Comprehensive Design System Colors
-- Date: 2026-03-28
-- Description: Add background, surface, and component layer colors
--              Following Material Design 3 / modern design system principles
-- ═══════════════════════════════════════════════════════════════════════════

-- ═══════════════════════════════════════════════════════════════════════════
-- BACKGROUND LAYER (App Canvas)
-- ═══════════════════════════════════════════════════════════════════════════

-- Light mode backgrounds
ALTER TABLE public.platform_branding
ADD COLUMN IF NOT EXISTS bg_light TEXT DEFAULT '#FAFAFA',
ADD COLUMN IF NOT EXISTS bg_light_subtle TEXT DEFAULT '#F5F5F5',
ADD COLUMN IF NOT EXISTS bg_light_muted TEXT DEFAULT '#E5E5E5';

-- Dark mode backgrounds
ALTER TABLE public.platform_branding
ADD COLUMN IF NOT EXISTS bg_dark TEXT DEFAULT '#0A0A0A',
ADD COLUMN IF NOT EXISTS bg_dark_subtle TEXT DEFAULT '#141414',
ADD COLUMN IF NOT EXISTS bg_dark_muted TEXT DEFAULT '#1F1F1F';

COMMENT ON COLUMN public.platform_branding.bg_light IS 'Main app background for light theme';
COMMENT ON COLUMN public.platform_branding.bg_light_subtle IS 'Subtle background variant for light theme (sidebars, panels)';
COMMENT ON COLUMN public.platform_branding.bg_light_muted IS 'Muted background for light theme (dividers, separators)';
COMMENT ON COLUMN public.platform_branding.bg_dark IS 'Main app background for dark theme';
COMMENT ON COLUMN public.platform_branding.bg_dark_subtle IS 'Subtle background variant for dark theme (sidebars, panels)';
COMMENT ON COLUMN public.platform_branding.bg_dark_muted IS 'Muted background for dark theme (dividers, separators)';

-- ═══════════════════════════════════════════════════════════════════════════
-- SURFACE LAYER (Cards, Panels, Tables)
-- ═══════════════════════════════════════════════════════════════════════════

-- Light mode surfaces
ALTER TABLE public.platform_branding
ADD COLUMN IF NOT EXISTS surface_light TEXT DEFAULT '#FFFFFF',
ADD COLUMN IF NOT EXISTS surface_light_variant TEXT DEFAULT '#FAFAFA',
ADD COLUMN IF NOT EXISTS surface_light_elevated TEXT DEFAULT '#FFFFFF';

-- Dark mode surfaces
ALTER TABLE public.platform_branding
ADD COLUMN IF NOT EXISTS surface_dark TEXT DEFAULT '#1A1A1A',
ADD COLUMN IF NOT EXISTS surface_dark_variant TEXT DEFAULT '#262626',
ADD COLUMN IF NOT EXISTS surface_dark_elevated TEXT DEFAULT '#2E2E2E';

COMMENT ON COLUMN public.platform_branding.surface_light IS 'Card/panel background for light theme';
COMMENT ON COLUMN public.platform_branding.surface_light_variant IS 'Alternative surface color for light theme';
COMMENT ON COLUMN public.platform_branding.surface_light_elevated IS 'Elevated surface (modals, popovers) for light theme';
COMMENT ON COLUMN public.platform_branding.surface_dark IS 'Card/panel background for dark theme';
COMMENT ON COLUMN public.platform_branding.surface_dark_variant IS 'Alternative surface color for dark theme';
COMMENT ON COLUMN public.platform_branding.surface_dark_elevated IS 'Elevated surface (modals, popovers) for dark theme';

-- ═══════════════════════════════════════════════════════════════════════════
-- COMPONENT LAYER (Interactive Elements)
-- ═══════════════════════════════════════════════════════════════════════════

-- Light mode component backgrounds
ALTER TABLE public.platform_branding
ADD COLUMN IF NOT EXISTS component_bg_light TEXT DEFAULT '#FFFFFF',
ADD COLUMN IF NOT EXISTS component_bg_light_muted TEXT DEFAULT '#F5F5F5',
ADD COLUMN IF NOT EXISTS component_bg_light_subtle TEXT DEFAULT '#EBEBEB';

-- Dark mode component backgrounds
ALTER TABLE public.platform_branding
ADD COLUMN IF NOT EXISTS component_bg_dark TEXT DEFAULT '#1C1C1C',
ADD COLUMN IF NOT EXISTS component_bg_dark_muted TEXT DEFAULT '#2A2A2A',
ADD COLUMN IF NOT EXISTS component_bg_dark_subtle TEXT DEFAULT '#404040';

COMMENT ON COLUMN public.platform_branding.component_bg_light IS 'Component background for light theme (buttons, inputs)';
COMMENT ON COLUMN public.platform_branding.component_bg_light_muted IS 'Muted component background for light theme (disabled states)';
COMMENT ON COLUMN public.platform_branding.component_bg_light_subtle IS 'Subtle component background for light theme (hover states)';
COMMENT ON COLUMN public.platform_branding.component_bg_dark IS 'Component background for dark theme (buttons, inputs)';
COMMENT ON COLUMN public.platform_branding.component_bg_dark_muted IS 'Muted component background for dark theme (disabled states)';
COMMENT ON COLUMN public.platform_branding.component_bg_dark_subtle IS 'Subtle component background for dark theme (hover states)';

-- ═══════════════════════════════════════════════════════════════════════════
-- BORDER & DIVIDER COLORS
-- ═══════════════════════════════════════════════════════════════════════════

-- Light mode borders
ALTER TABLE public.platform_branding
ADD COLUMN IF NOT EXISTS border_light TEXT DEFAULT '#E5E5E5',
ADD COLUMN IF NOT EXISTS border_light_subtle TEXT DEFAULT '#F0F0F0',
ADD COLUMN IF NOT EXISTS divider_light TEXT DEFAULT '#E5E5E5';

-- Dark mode borders
ALTER TABLE public.platform_branding
ADD COLUMN IF NOT EXISTS border_dark TEXT DEFAULT '#2E2E2E',
ADD COLUMN IF NOT EXISTS border_dark_subtle TEXT DEFAULT '#1F1F1F',
ADD COLUMN IF NOT EXISTS divider_dark TEXT DEFAULT '#2E2E2E';

COMMENT ON COLUMN public.platform_branding.border_light IS 'Border color for light theme';
COMMENT ON COLUMN public.platform_branding.border_light_subtle IS 'Subtle border color for light theme';
COMMENT ON COLUMN public.platform_branding.divider_light IS 'Divider/separator color for light theme';
COMMENT ON COLUMN public.platform_branding.border_dark IS 'Border color for dark theme';
COMMENT ON COLUMN public.platform_branding.border_dark_subtle IS 'Subtle border color for dark theme';
COMMENT ON COLUMN public.platform_branding.divider_dark IS 'Divider/separator color for dark theme';

-- ═══════════════════════════════════════════════════════════════════════════
-- TEXT COLORS (Foreground)
-- ═══════════════════════════════════════════════════════════════════════════

-- Light mode text (on dark backgrounds)
ALTER TABLE public.platform_branding
ADD COLUMN IF NOT EXISTS text_light TEXT DEFAULT '#FFFFFF',
ADD COLUMN IF NOT EXISTS text_light_muted TEXT DEFAULT 'rgba(255, 255, 255, 0.7)',
ADD COLUMN IF NOT EXISTS text_light_subtle TEXT DEFAULT 'rgba(255, 255, 255, 0.5)';

-- Dark mode text (on light backgrounds)
ALTER TABLE public.platform_branding
ADD COLUMN IF NOT EXISTS text_dark TEXT DEFAULT '#0A0A0A',
ADD COLUMN IF NOT EXISTS text_dark_muted TEXT DEFAULT 'rgba(10, 10, 10, 0.7)',
ADD COLUMN IF NOT EXISTS text_dark_subtle TEXT DEFAULT 'rgba(10, 10, 10, 0.5)';

COMMENT ON COLUMN public.platform_branding.text_light IS 'Primary text color for light theme';
COMMENT ON COLUMN public.platform_branding.text_light_muted IS 'Muted text (secondary) for light theme';
COMMENT ON COLUMN public.platform_branding.text_light_subtle IS 'Subtle text (disabled) for light theme';
COMMENT ON COLUMN public.platform_branding.text_dark IS 'Primary text color for dark theme';
COMMENT ON COLUMN public.platform_branding.text_dark_muted IS 'Muted text (secondary) for dark theme';
COMMENT ON COLUMN public.platform_branding.text_dark_subtle IS 'Subtle text (disabled) for dark theme';

-- ═══════════════════════════════════════════════════════════════════════════
-- UPDATE EXISTING ROWS WITH DEFAULTS
-- ═══════════════════════════════════════════════════════════════════════════

UPDATE public.platform_branding 
SET 
  bg_light = COALESCE(bg_light, '#FAFAFA'),
  bg_light_subtle = COALESCE(bg_light_subtle, '#F5F5F5'),
  bg_light_muted = COALESCE(bg_light_muted, '#E5E5E5'),
  bg_dark = COALESCE(bg_dark, '#0A0A0A'),
  bg_dark_subtle = COALESCE(bg_dark_subtle, '#141414'),
  bg_dark_muted = COALESCE(bg_dark_muted, '#1F1F1F'),
  surface_light = COALESCE(surface_light, '#FFFFFF'),
  surface_light_variant = COALESCE(surface_light_variant, '#FAFAFA'),
  surface_light_elevated = COALESCE(surface_light_elevated, '#FFFFFF'),
  surface_dark = COALESCE(surface_dark, '#1A1A1A'),
  surface_dark_variant = COALESCE(surface_dark_variant, '#262626'),
  surface_dark_elevated = COALESCE(surface_dark_elevated, '#2E2E2E'),
  component_bg_light = COALESCE(component_bg_light, '#FFFFFF'),
  component_bg_light_muted = COALESCE(component_bg_light_muted, '#F5F5F5'),
  component_bg_light_subtle = COALESCE(component_bg_light_subtle, '#EBEBEB'),
  component_bg_dark = COALESCE(component_bg_dark, '#1C1C1C'),
  component_bg_dark_muted = COALESCE(component_bg_dark_muted, '#2A2A2A'),
  component_bg_dark_subtle = COALESCE(component_bg_dark_subtle, '#404040'),
  border_light = COALESCE(border_light, '#E5E5E5'),
  border_light_subtle = COALESCE(border_light_subtle, '#F0F0F0'),
  divider_light = COALESCE(divider_light, '#E5E5E5'),
  border_dark = COALESCE(border_dark, '#2E2E2E'),
  border_dark_subtle = COALESCE(border_dark_subtle, '#1F1F1F'),
  divider_dark = COALESCE(divider_dark, '#2E2E2E'),
  text_light = COALESCE(text_light, '#FFFFFF'),
  text_light_muted = COALESCE(text_light_muted, 'rgba(255, 255, 255, 0.7)'),
  text_light_subtle = COALESCE(text_light_subtle, 'rgba(255, 255, 255, 0.5)'),
  text_dark = COALESCE(text_dark, '#0A0A0A'),
  text_dark_muted = COALESCE(text_dark_muted, 'rgba(10, 10, 10, 0.7)'),
  text_dark_subtle = COALESCE(text_dark_subtle, 'rgba(10, 10, 10, 0.5)')
WHERE id IS NOT NULL;
