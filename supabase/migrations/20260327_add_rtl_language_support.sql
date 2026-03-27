-- ═══════════════════════════════════════════════════════════════════════════
-- Add Language & Direction Settings to Platform Branding
-- Date: 2026-03-27
-- Description: Add RTL/LTR language support to platform branding
-- ═══════════════════════════════════════════════════════════════════════════

-- Add language and direction columns
ALTER TABLE public.platform_branding
ADD COLUMN IF NOT EXISTS default_language TEXT NOT NULL DEFAULT 'ar' CHECK (default_language IN ('ar', 'en')),
ADD COLUMN IF NOT EXISTS default_direction TEXT NOT NULL DEFAULT 'rtl' CHECK (default_direction IN ('rtl', 'ltr')),
ADD COLUMN IF NOT EXISTS auto_detect_direction BOOLEAN NOT NULL DEFAULT true;

-- Add comments for documentation
COMMENT ON COLUMN public.platform_branding.default_language IS 'Default language for the platform (ar = Arabic, en = English)';
COMMENT ON COLUMN public.platform_branding.default_direction IS 'Default text direction (rtl = right-to-left, ltr = left-to-right)';
COMMENT ON COLUMN public.platform_branding.auto_detect_direction IS 'Whether to auto-detect direction from browser language';

-- Update existing row to have proper defaults (in case row exists without these columns)
UPDATE public.platform_branding 
SET 
  default_language = COALESCE(default_language, 'ar'),
  default_direction = COALESCE(default_direction, 'rtl'),
  auto_detect_direction = COALESCE(auto_detect_direction, true)
WHERE id IS NOT NULL;
