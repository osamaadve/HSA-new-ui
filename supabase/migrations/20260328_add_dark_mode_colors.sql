-- ═══════════════════════════════════════════════════════════════════════════
-- Add Dark Mode Color Support to Platform Branding
-- Date: 2026-03-28
-- Description: Add separate color configurations for dark/light themes
--              Allows different brand colors for each theme mode
-- ═══════════════════════════════════════════════════════════════════════════

-- Add dark mode color columns
ALTER TABLE public.platform_branding
ADD COLUMN IF NOT EXISTS color_primary_dark TEXT,
ADD COLUMN IF NOT EXISTS color_primary_dark_foreground TEXT DEFAULT '#FFFFFF',
ADD COLUMN IF NOT EXISTS color_secondary_dark TEXT,
ADD COLUMN IF NOT EXISTS color_accent_dark TEXT,
ADD COLUMN IF NOT EXISTS color_gradient_from_dark TEXT,
ADD COLUMN IF NOT EXISTS color_gradient_to_dark TEXT;

-- Add comments for documentation
COMMENT ON COLUMN public.platform_branding.color_primary_dark IS 'Dark mode primary brand color (falls back to color_primary if null)';
COMMENT ON COLUMN public.platform_branding.color_primary_dark_foreground IS 'Dark mode primary text color (default: white)';
COMMENT ON COLUMN public.platform_branding.color_secondary_dark IS 'Dark mode secondary color (falls back to color_secondary if null)';
COMMENT ON COLUMN public.platform_branding.color_accent_dark IS 'Dark mode accent color (falls back to color_accent if null)';
COMMENT ON COLUMN public.platform_branding.color_gradient_from_dark IS 'Dark mode gradient start (falls back to color_gradient_from if null)';
COMMENT ON COLUMN public.platform_branding.color_gradient_to_dark IS 'Dark mode gradient end (falls back to color_gradient_to if null)';

-- Update existing rows to have fallback values
UPDATE public.platform_branding 
SET 
  color_primary_dark = COALESCE(color_primary_dark, color_primary),
  color_primary_dark_foreground = COALESCE(color_primary_dark_foreground, '#FFFFFF'),
  color_secondary_dark = COALESCE(color_secondary_dark, color_secondary),
  color_accent_dark = COALESCE(color_accent_dark, color_accent),
  color_gradient_from_dark = COALESCE(color_gradient_from_dark, color_gradient_from),
  color_gradient_to_dark = COALESCE(color_gradient_to_dark, color_gradient_to)
WHERE id IS NOT NULL;
