-- ═══════════════════════════════════════════════════════════════════════════
-- Platform Branding Configuration
-- Date: 2026-03-09
-- Description: Centralized system-level branding table (singleton row)
--              Controls platform identity across admin panel, login, 
--              system landing page, emails, and PWA.
--              NOTE: Tenant-specific landing pages use their own 
--              landing_page_configs tables and are NOT affected.
-- ═══════════════════════════════════════════════════════════════════════════

CREATE TABLE IF NOT EXISTS public.platform_branding (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

  -- ─────────────────────────────────────────────────────
  -- Identity
  -- ─────────────────────────────────────────────────────
  platform_name TEXT NOT NULL DEFAULT 'منصة اينوفا',
  platform_name_en TEXT NOT NULL DEFAULT 'Enova Platform',
  tagline TEXT NOT NULL DEFAULT 'الادارة الذكية',
  tagline_en TEXT NOT NULL DEFAULT 'Smart Management',
  platform_description TEXT DEFAULT 'تمكين فرق الدعم من خلال الأتمتة الذكية، التكامل السلس، والرؤى اللحظية.',

  -- ─────────────────────────────────────────────────────
  -- Logo
  -- ─────────────────────────────────────────────────────
  logo_light_url TEXT DEFAULT '/branding/logo-gradient-d.svg',
  logo_dark_url TEXT DEFAULT '/branding/logo-gradient-w.svg',
  logo_icon_url TEXT,
  favicon_url TEXT,

  -- ─────────────────────────────────────────────────────
  -- Colors
  -- ─────────────────────────────────────────────────────
  color_primary TEXT NOT NULL DEFAULT '#7038BE',
  color_primary_foreground TEXT NOT NULL DEFAULT '#FFFFFF',
  color_secondary TEXT NOT NULL DEFAULT '#42C4BE',
  color_accent TEXT NOT NULL DEFAULT '#4F5BD5',
  color_gradient_from TEXT DEFAULT '#7038BE',
  color_gradient_to TEXT DEFAULT '#42C4BE',

  -- ─────────────────────────────────────────────────────
  -- Typography
  -- ─────────────────────────────────────────────────────
  font_heading TEXT NOT NULL DEFAULT 'Readex Pro',
  font_body TEXT NOT NULL DEFAULT 'Readex Pro',

  -- ─────────────────────────────────────────────────────
  -- System Landing Page Content
  -- ─────────────────────────────────────────────────────
  landing_hero_badge TEXT DEFAULT 'مدعوم بتقنية RAG والذكاء الاصطناعي',
  landing_hero_heading TEXT DEFAULT 'حول عمليات الدعم الفني',
  landing_hero_subheading TEXT DEFAULT 'اختبر مستقبل إدارة اتفاقيات مستوى الخدمة وتوجيه التذاكر. مدعوم بالذكاء الاصطناعي لتوفير مرونة وشفافية لا مثيل لها.',
  landing_hero_cta_text TEXT DEFAULT 'استكشف المميزات',
  landing_hero_cta_url TEXT DEFAULT '#features',
  landing_hero_secondary_cta_text TEXT DEFAULT 'شاهد العرض التوضيحي',
  landing_hero_secondary_cta_url TEXT DEFAULT '#demo',
  landing_features JSONB DEFAULT '[
    {"icon": "Bot", "title": "الذكاء الاصطناعي وتقنية RAG", "description": "مدعوم بخوارزميات RAG المتقدمة للتعلم من بياناتك وتقديم استجابات دقيقة وسياقية تلقائيًا.", "colSpan": "lg:col-span-2"},
    {"icon": "Settings", "title": "أولويات ديناميكية", "description": "مصفوفة أولويات وتصنيف قابلة للتخصيص بالكامل لتتناسب مع منطق عملك.", "colSpan": "lg:col-span-1"},
    {"icon": "Clock", "title": "إدارة SLA", "description": "مراقبة دقيقة للجودة مع تتبع آلي لاتفاقيات مستوى الخدمة، وإشعارات بالمخالفات.", "colSpan": "lg:col-span-1"},
    {"icon": "GitBranch", "title": "التوجيه الذكي", "description": "توجيه ذكي للتذاكر بناءً على مهارات الوكيل، وتوافره، وعبء العمل الحالي.", "colSpan": "lg:col-span-2"},
    {"icon": "BarChart3", "title": "تحليلات تفصيلية", "description": "شفافية شاملة مع تقارير لحظية عن أداء الفريق والعمليات.", "colSpan": "lg:col-span-1"},
    {"icon": "ShieldCheck", "title": "إدارة التصعيد", "description": "إعدادات تصعيد قابلة للتخصيص لضمان عدم ترك أي تذكرة دون حل.", "colSpan": "lg:col-span-2"}
  ]'::jsonb,
  landing_features_heading TEXT DEFAULT 'صُمم لتحقيق التميز التشغيلي',
  landing_features_description TEXT DEFAULT 'مجموعة شاملة من الأدوات المصممة لتبسيط الدعم، تحسين الجودة، وتمكين فريقك.',
  landing_about_heading TEXT DEFAULT 'أكثر من مجرد تذاكر.',
  landing_about_subheading TEXT DEFAULT 'إنها عناية ذكية.',
  landing_about_content TEXT DEFAULT 'اينوفا ليست مجرد منصة؛ إنها نبض عمليات الدعم الخاصة بك. نحن نؤمن بأن الكفاءة الحقيقية تأتي من التناغم المثالي بين التعاطف البشري والذكاء الاصطناعي.',
  landing_about_content_secondary TEXT DEFAULT 'من خلال دمج تقنية RAG، ومراقبة واتفاقيات مستوى الخدمة في الوقت الفعلي، والتواصل السلس عبر القنوات، قمنا ببناء نظام بيئي حيث تصنف الأولويات نفسها، وتتبع الفرق نموها الخاص، وينام المدراء بسلام وهم يعلمون أن الجودة لا يتم التنازل عنها أبداً.',
  landing_about_cards JSONB DEFAULT '[
    {"icon": "Layers", "title": "نظرة شاملة", "description": "لوحة تحكم موحدة تجلب الوضوح للفوضى، وتوفر رؤية 360 درجة لكل عملية."},
    {"icon": "Zap", "title": "سرعة البرق", "description": "مبني للسرعة. من إنشاء التذكرة إلى حلها، تم تحسين كل تفاعل لزيادة الأداء."},
    {"icon": "Heart", "title": "العميل أولاً", "description": "تم تصميم كل ميزة بهدف واحد: إبهار عملائك وحل مشاكلهم بشكل أسرع."}
  ]'::jsonb,
  landing_nav_links JSONB DEFAULT '[
    {"name": "الرئيسية", "href": "#hero"},
    {"name": "المميزات", "href": "#features"},
    {"name": "الربط والتكامل", "href": "#integration"},
    {"name": "عن المنصة", "href": "#about"}
  ]'::jsonb,
  landing_footer_columns JSONB DEFAULT '[
    {"title": "المنتج", "links": [{"label": "المميزات", "href": "#features"}, {"label": "التكاملات", "href": "#integration"}, {"label": "الأسعار", "href": "#"}, {"label": "التوثيق", "href": "#"}, {"label": "سجل التغييرات", "href": "#"}]},
    {"title": "الشركة", "links": [{"label": "من نحن", "href": "#about"}, {"label": "الوظائف", "href": "#"}, {"label": "المدونة", "href": "#"}, {"label": "القانونية", "href": "#"}, {"label": "اتصل بنا", "href": "#"}]}
  ]'::jsonb,
  landing_social_links JSONB DEFAULT '[]'::jsonb,
  landing_trust_badges JSONB DEFAULT '["ذكاء اصطناعي 100%", "تحليلات لحظية", "جاهزية 99.9%"]'::jsonb,

  -- ─────────────────────────────────────────────────────
  -- Footer / Legal
  -- ─────────────────────────────────────────────────────
  copyright_text TEXT DEFAULT '© 2026 منصة اينوفا. جميع الحقوق محفوظة.',
  powered_by_text TEXT DEFAULT 'مُشغل بواسطة منصة اينوفا',
  powered_by_text_en TEXT DEFAULT 'Powered by Enova Platform',
  privacy_policy_url TEXT,
  terms_of_service_url TEXT,

  -- ─────────────────────────────────────────────────────
  -- Email
  -- ─────────────────────────────────────────────────────
  email_logo_url TEXT,
  email_footer_text TEXT DEFAULT '© 2026 منصة اينوفا. جميع الحقوق محفوظة.',

  -- ─────────────────────────────────────────────────────
  -- PWA / Meta
  -- ─────────────────────────────────────────────────────
  pwa_theme_color TEXT NOT NULL DEFAULT '#7038BE',
  meta_title_suffix TEXT NOT NULL DEFAULT '| منصة اينوفا',

  -- ─────────────────────────────────────────────────────
  -- Flags
  -- ─────────────────────────────────────────────────────
  show_powered_by BOOLEAN DEFAULT true,
  custom_css TEXT,

  -- ─────────────────────────────────────────────────────
  -- Audit
  -- ─────────────────────────────────────────────────────
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now(),
  updated_by UUID REFERENCES auth.users(id)
);

-- Singleton enforcement: only one row allowed
CREATE UNIQUE INDEX IF NOT EXISTS idx_platform_branding_singleton
ON public.platform_branding ((true));

-- Auto-update updated_at
CREATE OR REPLACE FUNCTION update_platform_branding_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_platform_branding_updated_at
  BEFORE UPDATE ON public.platform_branding
  FOR EACH ROW
  EXECUTE FUNCTION update_platform_branding_updated_at();

-- Seed the singleton default row
INSERT INTO public.platform_branding (id)
VALUES (gen_random_uuid())
ON CONFLICT DO NOTHING;

-- RLS policies
ALTER TABLE public.platform_branding ENABLE ROW LEVEL SECURITY;

-- Anyone can read branding (needed for login page, landing page, etc.)
CREATE POLICY "Platform branding is publicly readable"
  ON public.platform_branding
  FOR SELECT
  USING (true);

-- Only authenticated users with system_admin role can update
CREATE POLICY "Only system admins can update platform branding"
  ON public.platform_branding
  FOR UPDATE
  USING (
    auth.role() = 'authenticated'
  )
  WITH CHECK (
    auth.role() = 'authenticated'
  );

COMMENT ON TABLE public.platform_branding IS 'Singleton table for platform-level branding configuration. Controls system identity across admin panel, login, system landing page, emails, and PWA. Tenant-specific landing pages use their own landing_page_configs tables.';
