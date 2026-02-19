# Landing Page Editor Enhancement Roadmap

> **Document:** Full UI/UX Customization Specification  
> **Created:** 2026-02-18  
> **Status:** 📋 PLANNING  
> **Priority:** High

---

## 1. Current State Analysis

### 1.1 Existing Components

| Component | File | Features |
|-----------|------|----------|
| **BrandingSection** | `branding-section.tsx` | Logo upload/URL, logo position, 6 color presets, custom colors (4), 8 font options |
| **SectionBuilder** | `section-builder.tsx` | Add/edit/delete/reorder sections, visibility toggle, item editors for all section types |
| **CtaConfiguration** | `cta-configuration.tsx` | Enable/disable CTA, text, URL, style (4 options), size (3 options) |
| **SeoSettings** | `seo-settings.tsx` | Page title, meta description, keywords (max 10) |
| **PreviewPanel** | `preview-panel.tsx` | Device toggle (desktop/tablet/mobile), refresh, fullscreen, external link |

### 1.2 Supported Section Types

| Section | Item Editor | Dynamic Data | Style Override |
|---------|-------------|--------------|----------------|
| Hero | ❌ Basic only | ❌ | ❌ |
| Features | ✅ Items | ❌ | ❌ |
| Services | ❌ | ✅ Catalog | ❌ |
| Products | ❌ | ✅ Catalog | ❌ |
| About | ❌ Basic only | ❌ | ❌ |
| Statistics | ✅ Items | ❌ | ❌ |
| Testimonials | ✅ Items | ❌ | ❌ |
| FAQ | ✅ Items | ❌ | ❌ |
| Contact | ✅ Partial | ✅ Auto-channels | ❌ |
| Gallery | ✅ Items | ❌ | ❌ |
| Pricing | ✅ Items | ❌ | ❌ |
| Custom | ❌ | ❌ | ❌ |

---

## 2. Identified Gaps

### 2.1 Global Styling Gaps

| Gap | Current | Needed |
|-----|---------|--------|
| **Text Colors** | Only 4 theme colors | Text primary, text secondary, text muted colors |
| **Typography Scale** | Single font family | Font sizes, line heights, heading weights |
| **Spacing System** | Hardcoded | Configurable section padding, gaps |
| **Border Radius** | Hardcoded | Global radius presets (sharp, rounded, pill) |
| **Shadow System** | Hardcoded | Shadow intensity options |
| **Animation Speed** | Fixed | Animation speed control |
| **Dark Mode** | Not supported | Theme mode toggle |

### 2.2 Header/Footer Gaps

| Gap | Description |
|-----|-------------|
| **Header Style** | No options for header variants (transparent, solid, sticky behavior) |
| **Header Layout** | No control over nav items, social links, contact info |
| **Footer Columns** | No customization of footer layout/content |
| **Footer Links** | No link management for footer sections |
| **Social Media Links** | Not configurable |

### 2.3 Section-Level Gaps

| Gap | Description |
|-----|-------------|
| **Per-Section Background** | No individual section background color/image |
| **Per-Section Padding** | No control over section vertical spacing |
| **Layout Variants** | No alternative layouts per section type |
| **Animation Options** | No per-section animation control |
| **Visibility Scheduling** | No date-based section visibility |

### 2.4 Hero Section Gaps

| Gap | Description |
|-----|-------------|
| **Background Image** | Field exists but no upload UI |
| **Background Video** | Not supported |
| **Overlay Control** | No gradient/color overlay options |
| **Text Alignment** | No left/center/right control |
| **Multiple CTAs** | Only single CTA button |
| **Hero Height** | No control (fixed at 85vh) |
| **Hero Layout** | No split/centered/side variants |

### 2.5 Component-Level Gaps

| Component | Gap |
|-----------|-----|
| **Cards** | No card style variants (bordered, elevated, flat) |
| **Buttons** | No secondary CTA per section |
| **Icons** | Limited emoji picker, no icon library integration |
| **Images** | No built-in image editor/cropper |
| **Forms** | Contact form fields not customizable |

---

## 3. Enhancement Phases

### Phase 1: Global Theme System (Priority: HIGH)

**Database Schema Changes:**

```sql
-- Add to landing_page_configs
ALTER TABLE landing_page_configs ADD COLUMN IF NOT EXISTS theme_settings JSONB DEFAULT '{}'::jsonb;
```

**Theme Settings Structure:**

```typescript
interface ThemeSettings {
  // Typography
  typography: {
    headingFont: string
    bodyFont: string
    headingWeight: 400 | 500 | 600 | 700 | 800
    baseFontSize: 14 | 16 | 18
    lineHeight: 'tight' | 'normal' | 'relaxed'
  }
  
  // Colors Extended
  colors: {
    textPrimary: string
    textSecondary: string
    textMuted: string
    border: string
    cardBackground: string
  }
  
  // Spacing
  spacing: {
    sectionPadding: 'compact' | 'normal' | 'spacious'
    containerWidth: 'narrow' | 'default' | 'wide' | 'full'
  }
  
  // Borders & Shadows
  style: {
    borderRadius: 'none' | 'sm' | 'md' | 'lg' | 'full'
    shadowIntensity: 'none' | 'subtle' | 'medium' | 'strong'
    cardStyle: 'flat' | 'bordered' | 'elevated'
  }
  
  // Animations
  animations: {
    enabled: boolean
    speed: 'slow' | 'normal' | 'fast'
    type: 'fade' | 'slide' | 'scale'
  }
  
  // Mode
  mode: 'light' | 'dark' | 'auto'
}
```

**New Component:** `theme-settings.tsx`

```
Features:
├── Typography Panel
│   ├── Heading font selector (with preview)
│   ├── Body font selector
│   ├── Font weight slider
│   ├── Base size selector
│   └── Line height options
│
├── Extended Colors Panel
│   ├── Text colors (primary, secondary, muted)
│   ├── Border color
│   └── Card background
│
├── Style Panel
│   ├── Border radius presets (visual selector)
│   ├── Shadow intensity slider
│   └── Card style radio buttons
│
├── Spacing Panel
│   ├── Section padding presets
│   └── Container width options
│
├── Animation Panel
│   ├── Enable/disable toggle
│   ├── Speed selector
│   └── Animation type
│
└── Dark Mode Toggle
```

---

### Phase 2: Header & Footer Customization (Priority: HIGH)

**Database Schema:**

```sql
-- Add to landing_page_configs
ALTER TABLE landing_page_configs ADD COLUMN IF NOT EXISTS header_settings JSONB DEFAULT '{}'::jsonb;
ALTER TABLE landing_page_configs ADD COLUMN IF NOT EXISTS footer_settings JSONB DEFAULT '{}'::jsonb;
```

**Header Settings Structure:**

```typescript
interface HeaderSettings {
  style: 'transparent' | 'solid' | 'gradient'
  sticky: boolean
  showLogo: boolean
  showTenantName: boolean
  showCta: boolean
  
  // Navigation
  navItems: Array<{
    label: string
    href: string
    type: 'link' | 'section' | 'external'
  }>
  
  // Contact Info
  showPhone: boolean
  showEmail: boolean
  
  // Social Links
  socialLinks: Array<{
    platform: 'whatsapp' | 'instagram' | 'twitter' | 'facebook' | 'linkedin' | 'tiktok'
    url: string
  }>
  
  // Layout
  layout: 'logo-left' | 'logo-center' | 'logo-right'
  height: 'compact' | 'normal' | 'tall'
}
```

**Footer Settings Structure:**

```typescript
interface FooterSettings {
  style: 'simple' | 'columns' | 'centered'
  showLogo: boolean
  showCopyright: boolean
  copyrightText: string
  
  // Columns (for 'columns' style)
  columns: Array<{
    title: string
    links: Array<{
      label: string
      href: string
    }>
  }>
  
  // Social Links
  showSocialLinks: boolean
  socialLinks: Array<{
    platform: string
    url: string
  }>
  
  // Contact Info
  showContactInfo: boolean
  
  // Colors
  backgroundColor: string
  textColor: string
}
```

**New Components:**
- `header-settings.tsx` - Header customization UI
- `footer-settings.tsx` - Footer customization UI
- `social-links-editor.tsx` - Reusable social links manager
- `nav-items-editor.tsx` - Navigation menu builder

---

### Phase 3: Section Style Overrides (Priority: MEDIUM)

**Enhanced Section Schema:**

```typescript
interface SectionStyleOverrides {
  // Background
  background: {
    type: 'color' | 'gradient' | 'image'
    color?: string
    gradient?: {
      from: string
      to: string
      direction: 'to-b' | 'to-r' | 'to-br' | 'to-bl'
    }
    image?: {
      url: string
      overlay?: string
      overlayOpacity?: number
      position: 'cover' | 'contain' | 'fixed'
    }
  }
  
  // Spacing
  padding: {
    top: 'none' | 'sm' | 'md' | 'lg' | 'xl'
    bottom: 'none' | 'sm' | 'md' | 'lg' | 'xl'
  }
  
  // Layout
  layout?: {
    variant: string // Section-specific variants
    alignment: 'left' | 'center' | 'right'
    columns?: 2 | 3 | 4
  }
  
  // Animation
  animation?: {
    type: 'none' | 'fade' | 'slide-up' | 'slide-right' | 'scale'
    delay?: number
  }
  
  // Visibility
  visibility?: {
    desktop: boolean
    tablet: boolean
    mobile: boolean
  }
}
```

**New Component:** `section-style-editor.tsx`

```
Features:
├── Background Tab
│   ├── Type selector (color/gradient/image)
│   ├── Color picker
│   ├── Gradient builder (direction, colors)
│   └── Image upload with overlay controls
│
├── Spacing Tab
│   ├── Top padding selector
│   └── Bottom padding selector
│
├── Layout Tab
│   ├── Variant selector (section-specific options)
│   ├── Alignment radio buttons
│   └── Column count (where applicable)
│
├── Animation Tab
│   ├── Animation type dropdown
│   └── Delay slider
│
└── Visibility Tab
    ├── Desktop toggle
    ├── Tablet toggle
    └── Mobile toggle
```

---

### Phase 4: Hero Section Enhancements (Priority: MEDIUM)

**Enhanced Hero Content:**

```typescript
interface HeroSectionContent {
  // Text
  heading: string
  subheading?: string
  
  // Background
  backgroundType: 'color' | 'gradient' | 'image' | 'video'
  backgroundImage?: string
  backgroundVideo?: string
  backgroundOverlay?: {
    enabled: boolean
    color: string
    opacity: number
  }
  
  // Layout
  layout: 'centered' | 'left-aligned' | 'split-left' | 'split-right'
  height: '50vh' | '75vh' | '85vh' | '100vh'
  textAlignment: 'left' | 'center' | 'right'
  
  // CTAs
  primaryCta?: {
    text: string
    url: string
    style: 'primary' | 'secondary' | 'outline'
  }
  secondaryCta?: {
    text: string
    url: string
    style: 'primary' | 'secondary' | 'outline' | 'ghost'
  }
  
  // Media (for split layouts)
  sideImage?: string
  sideImagePosition?: 'left' | 'right'
  
  // Decorations
  showBlobs: boolean
  showPattern: boolean
  showWave: boolean
}
```

**New Component:** `hero-section-editor.tsx`

---

### Phase 5: Advanced Features (Priority: LOW)

#### 5.1 Template System

```typescript
interface LandingPageTemplate {
  id: string
  name: string
  thumbnail: string
  category: 'business' | 'portfolio' | 'ecommerce' | 'agency' | 'startup'
  config: Partial<LandingPageConfig>
  sections: Array<Partial<LandingPageSection>>
}
```

**Features:**
- Pre-built professional templates
- One-click template application
- Template preview before applying
- Custom template save/load

#### 5.2 Version History

```sql
CREATE TABLE landing_page_versions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  config_id UUID REFERENCES landing_page_configs(id) ON DELETE CASCADE,
  version_number INTEGER NOT NULL,
  snapshot JSONB NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  created_by UUID REFERENCES auth.users(id)
);
```

**Features:**
- Auto-save versions on publish
- Version comparison view
- One-click restore
- Version naming/notes

#### 5.3 A/B Testing

```sql
CREATE TABLE landing_page_variants (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  config_id UUID REFERENCES landing_page_configs(id) ON DELETE CASCADE,
  variant_name VARCHAR(50) NOT NULL,
  traffic_percentage INTEGER DEFAULT 50,
  is_active BOOLEAN DEFAULT false,
  snapshot JSONB NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE landing_page_variant_analytics (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  variant_id UUID REFERENCES landing_page_variants(id) ON DELETE CASCADE,
  views INTEGER DEFAULT 0,
  cta_clicks INTEGER DEFAULT 0,
  conversions INTEGER DEFAULT 0,
  recorded_at DATE DEFAULT CURRENT_DATE
);
```

#### 5.4 Custom CSS/JS Injection

```sql
ALTER TABLE landing_page_configs 
ADD COLUMN custom_css TEXT,
ADD COLUMN custom_js TEXT,
ADD COLUMN custom_head_html TEXT;
```

**Safety:**
- CSS sanitization
- JS sandboxing
- Admin-only access

---

## 4. Implementation Priority Matrix

| Phase | Feature | Effort | Impact | Priority |
|-------|---------|--------|--------|----------|
| 1 | Global Theme Settings | Medium | High | 🔴 P1 |
| 1 | Extended Typography | Low | High | 🔴 P1 |
| 1 | Animation Controls | Low | Medium | 🟡 P2 |
| 2 | Header Customization | Medium | High | 🔴 P1 |
| 2 | Footer Customization | Medium | High | 🔴 P1 |
| 2 | Social Links | Low | Medium | 🟡 P2 |
| 3 | Section Backgrounds | Medium | High | 🔴 P1 |
| 3 | Section Spacing | Low | Medium | 🟡 P2 |
| 3 | Layout Variants | High | Medium | 🟡 P2 |
| 4 | Hero Backgrounds | Medium | High | 🔴 P1 |
| 4 | Hero Layouts | Medium | High | 🟡 P2 |
| 4 | Multiple CTAs | Low | Medium | 🟡 P2 |
| 5 | Template System | High | High | 🟢 P3 |
| 5 | Version History | Medium | Medium | 🟢 P3 |
| 5 | A/B Testing | High | Medium | 🟢 P3 |
| 5 | Custom CSS/JS | Low | Low | 🟢 P3 |

---

## 5. New Admin Tab Structure

```
Landing Page Tab
├── 📌 العلامة التجارية (Branding)
│   ├── Logo & Identity
│   └── Color Presets
│
├── 🎨 المظهر العام (Theme) [NEW]
│   ├── Typography
│   ├── Colors Extended
│   ├── Spacing & Borders
│   └── Animations
│
├── 📋 الأقسام (Sections)
│   ├── Section List (reorder, visibility)
│   └── Section Editor
│       ├── Content Tab
│       └── Style Tab [NEW]
│
├── 📍 الترويسة (Header) [NEW]
│   ├── Style & Layout
│   ├── Navigation Items
│   └── Social Links
│
├── 📍 التذييل (Footer) [NEW]
│   ├── Style & Layout
│   ├── Columns & Links
│   └── Contact Info
│
├── 🔘 CTA
│   └── (existing)
│
├── 🔍 SEO
│   └── (existing)
│
└── 📜 قوالب (Templates) [NEW - Phase 5]
    ├── Browse Templates
    └── Save as Template
```

---

## 6. Files to Create/Modify

### New Files

| File | Purpose |
|------|---------|
| `theme-settings.tsx` | Global theme customization panel |
| `header-settings.tsx` | Header configuration panel |
| `footer-settings.tsx` | Footer configuration panel |
| `section-style-editor.tsx` | Per-section style override panel |
| `hero-section-editor.tsx` | Enhanced hero section editor |
| `social-links-editor.tsx` | Reusable social links manager |
| `nav-items-editor.tsx` | Navigation menu builder |
| `image-upload-picker.tsx` | Image upload with preview/crop |
| `gradient-builder.tsx` | Gradient color builder |
| `template-gallery.tsx` | Template browsing/selection |

### Modified Files

| File | Changes |
|------|---------|
| `landing-page-tab.tsx` | Add new tabs for Theme, Header, Footer |
| `section-builder.tsx` | Add style editor trigger per section |
| `types/landing-page.ts` | Add new interfaces |
| `validations/landing-page.ts` | Add new schemas |
| `LandingHeader.tsx` | Support new header settings |
| `LandingFooter.tsx` | Support new footer settings |
| `*Section.tsx` | Support style overrides |

### Database Migrations

| Migration | Changes |
|-----------|---------|
| `20260219_theme_settings.sql` | Add theme_settings, header_settings, footer_settings columns |
| `20260220_section_styles.sql` | Enhance style_overrides structure |
| `20260221_templates.sql` | Create templates table (Phase 5) |
| `20260222_versions.sql` | Create versions table (Phase 5) |

---

## 7. Estimated Timeline

| Phase | Duration | Dependencies |
|-------|----------|--------------|
| Phase 1: Theme System | 3-4 days | None |
| Phase 2: Header/Footer | 3-4 days | Phase 1 |
| Phase 3: Section Styles | 2-3 days | Phase 1 |
| Phase 4: Hero Enhancements | 2-3 days | Phase 3 |
| Phase 5: Advanced Features | 5-7 days | All previous |

**Total Estimated:** 15-21 days

---

## 8. Success Criteria

- [ ] Admin can customize typography (fonts, sizes, weights)
- [ ] Admin can set extended color palette
- [ ] Admin can configure header style, layout, and navigation
- [ ] Admin can customize footer columns and content
- [ ] Admin can set per-section backgrounds and spacing
- [ ] Admin can choose from multiple hero layouts
- [ ] Admin can upload background images with overlay control
- [ ] All changes reflect in real-time preview
- [ ] Mobile/tablet preview shows responsive behavior
- [ ] Templates can be applied with one click
- [ ] Version history allows rollback

---

## 9. Related Documentation

- `@/Doc/Feature_Integration_Guides/08_Landing_Page_Analysis.md` - System architecture
- `@/Doc/Feature_Integration_Guides/09_Landing_Page_Redesign.md` - Component design
- `@/apps/admin/components/tenants/tabs/landing-page/` - Current implementation
- `@/apps/admin/components/landing/sections/` - Renderer components
