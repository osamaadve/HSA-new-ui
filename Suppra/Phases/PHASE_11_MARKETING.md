# 🎨 Phase 11: Marketing Website

**Status:** 🟡 50% Complete  
**Hours Remaining:** 15-20 hours  
**Required For:** All packages (for customer acquisition)  
**Priority:** 🟡 MEDIUM

---

## 📋 Overview

Public-facing marketing website with landing pages, pricing, and signup flow.

---

## 🔧 Implementation Tasks

### 11.1 Arabic Landing Page (6-8 hours)

**File to Create:** `apps/admin/app/landing/page.tsx`

**Sections:**
1. **Hero Section** - Main value proposition
2. **Features Grid** - Key features with icons
3. **How It Works** - 3-step process
4. **Pricing Cards** - 4 subscription tiers
5. **Testimonials** - Customer quotes
6. **FAQ** - Common questions
7. **CTA Section** - Call to action
8. **Footer** - Links and contact

### 11.2 English Landing Page (4-6 hours)

**File to Create:** `apps/admin/app/landing/en/page.tsx`

Same structure as Arabic, with translations.

### 11.3 Pricing Page (4-6 hours)

**File to Create:** `apps/admin/app/landing/pricing/page.tsx`

**Features:**
- Plan comparison table
- Feature toggles
- Monthly/Yearly toggle
- Currency selector (USD/YER)
- CTA buttons per plan

### 11.4 Features Page (4-6 hours)

**File to Create:** `apps/admin/app/landing/features/page.tsx`

**Sections:**
- Ticketing System
- AI Chatbot
- Multi-Channel (WhatsApp, Messenger, Instagram)
- Analytics & Reports
- Multi-Tenant

### 11.5 Contact Page (2-3 hours)

**File to Create:** `apps/admin/app/landing/contact/page.tsx`

**Features:**
- Contact form
- WhatsApp link
- Email
- Social media links

### 11.6 FAQ Page (2-3 hours)

**File to Create:** `apps/admin/app/landing/faq/page.tsx`

### 11.7 Landing Components (6-8 hours)

**Files to Create:**
```
apps/admin/components/landing/
├── hero-section.tsx
├── features-grid.tsx
├── how-it-works.tsx
├── pricing-cards.tsx
├── testimonials.tsx
├── faq-accordion.tsx
├── cta-section.tsx
├── navbar.tsx
├── footer.tsx
└── language-switcher.tsx
```

---

## 🎨 Design Guidelines

### Colors (Professional & Trust)
```css
:root {
  --primary: #4F46E5;      /* Indigo */
  --secondary: #10B981;    /* Emerald */
  --accent: #F59E0B;       /* Amber */
  --background: #F9FAFB;
  --text: #111827;
}
```

### Typography
- **Headings:** Cairo (Arabic), Inter (English)
- **Body:** Tajawal (Arabic), Inter (English)

### Arabic RTL Support
```tsx
<html dir="rtl" lang="ar">
```

---

## 📝 Content (Arabic)

### Hero Section
```
العنوان الرئيسي:
"ساندلي - دعم عملاء ذكي متعدد القنوات"

العنوان الفرعي:
"نظام تذاكر دعم فني مع ذكاء اصطناعي يعمل على واتساب وماسنجر وإنستقرام"

الزر الرئيسي: "ابدأ تجربة مجانية"
الزر الثانوي: "شاهد العرض التوضيحي"
```

### Features
```
✅ نظام تذاكر ذكي
✅ رد آلي بالذكاء الاصطناعي
✅ واتساب + ماسنجر + إنستقرام
✅ لوحة تحكم عربية كاملة
✅ تقارير وإحصائيات فورية
✅ إدارة فريق الدعم
```

### Pricing (Arabic)

| الباقة | السعر | المميزات |
|--------|-------|----------|
| البداية | $15/شهر | 50 عميل، 2 موظفين |
| الأساسية | $35/شهر | + واتساب |
| الاحترافية | $65/شهر | + ذكاء اصطناعي |
| الوكالات | $120/شهر | + شركات متعددة |

---

## 📱 Mobile Responsive

All pages must be fully responsive:
- Mobile: < 768px
- Tablet: 768px - 1024px
- Desktop: > 1024px

---

## 🔍 SEO

### Meta Tags
```tsx
export const metadata: Metadata = {
  title: 'ساندلي - نظام دعم العملاء الذكي | Suppra',
  description: 'نظام تذاكر دعم فني متعدد القنوات مع ذكاء اصطناعي. يعمل على واتساب وماسنجر وإنستقرام.',
  keywords: ['دعم عملاء', 'تذاكر', 'واتساب', 'ذكاء اصطناعي', 'اليمن'],
  openGraph: {
    title: 'ساندلي - Suppra',
    description: 'دعم عملاء ذكي متعدد القنوات',
    images: ['/og-image.png'],
  },
};
```

---

**Dependencies:** Phase 10 (for hosting)  
**Depended by:** None (final phase)
