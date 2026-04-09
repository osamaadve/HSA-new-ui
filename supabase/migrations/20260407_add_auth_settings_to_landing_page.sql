-- Add auth_settings JSONB column to landing_page_configs
-- Enables tenant-scoped authentication (login/signup) from landing pages

ALTER TABLE public.landing_page_configs 
ADD COLUMN IF NOT EXISTS auth_settings JSONB DEFAULT '{
    "allow_login": true,
    "allow_signup": false,
    "login_methods": ["email"],
    "phone_country_codes": ["+966", "+967", "+971"],
    "signup_requires_approval": false,
    "redirect_after_login": "auto",
    "signup_default_role": "customer",
    "login_button_text": null,
    "signup_button_text": null
}'::jsonb;

-- Add comment for documentation
COMMENT ON COLUMN public.landing_page_configs.auth_settings IS 
'Authentication settings for the tenant landing page. Controls login/signup visibility, allowed methods (email/phone), and signup behavior.';
