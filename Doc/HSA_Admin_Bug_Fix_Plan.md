# 📋 خطة إصلاح أخطاء ونواقص لوحة التحكم — HSA Admin Dashboard

**التاريخ:** 2026-02-18  
**الحالة:** قيد المراجعة  
**عدد المشاكل:** ~32 مشكلة

---

## جدول المشاكل الكامل

| # | الواجهة الرئيسية | الواجهة الفرعية 1 | الواجهة الفرعية 2 | الوصف بالإنجليزية | الأولوية |
|:-:|:---:|:---:|:---:|:---|:---:|
| 1 | صفحة الدخول | — | — | "Remember me 7 days" checkbox | 🟡 |
| 2 | صفحة الدخول | — | — | Forgot password flow | 🟡 |
| 3 | صفحة الدخول | — | — | Contact admin link | 🟢 |
| 4 | لوحة التحكم | — | — | Dashboard performance (perf) | 🔴 |
| 5 | لوحة التحكم | — | — | Data refresh/update mechanism | 🟡 |
| 6 | لوحة التحكم | — | — | Monthly ticket trend chart | 🟡 |
| 7 | لوحة التحكم | — | — | Complete Arabic translations | 🟡 |
| 8 | لوحة التحكم | — | — | Invite manager | 🟡 |
| 9 | لوحة التحكم | — | — | Configure SLA | 🟡 |
| 10 | لوحة التحكم | — | — | AI Insights | 🟢 |
| 11 | إنشاء مستأجر | فئة الاشتراك | — | Subscription category field | 🟡 |
| 12 | إنشاء مستأجر | حجم الشركة | عدد الموظفين | Company size — employee count | 🟡 |
| 13 | إنشاء مستأجر | حجم الشركة | عدد العملاء | Company size — customer count | 🟡 |
| 14 | ملف المستأجر | نظرة عامة | كبير responsive | Overview page — responsive for large | 🟡 |
| 15 | ملف المستأجر | نظرة عامة | الميزات المفعلة | Enabled features display | 🟡 |
| 16 | ملف المستأجر | الفرق | لايوجد إزالة شخص | Teams — no remove member button | 🔴 |
| 17 | ملف المستأجر | المستخدمين | البحث مايشتغل | Users — assign user search broken | 🔴 |
| 18 | ملف المستأجر | قاعدة المعرفة | رفع مستند مايشتغل | Knowledge base — upload broken | 🔴 |
| 19 | ملف المستأجر | التكاملات | كلها ماتشتغل | All integrations broken | 🔴 |
| 20 | ملف المستأجر | الاشعارات | البريد مايرتبط | Email notification not linked | 🔴 |
| 21 | ملف المستأجر | الاشعارات | التأكد من Slack | Verify Slack notifications | 🟡 |
| 22 | ملف المستأجر | الاشعارات | التأكد من Discord | Verify Discord notifications | 🟡 |
| 23 | ملف المستأجر | الاشعارات | زر الحفظ مايشتغل | Save button broken | 🔴 |
| 24 | ملف المستأجر | التصعيد | التصعيد التلقائي | Verify auto-escalation works | 🟡 |
| 25 | ملف المستأجر | الصفحة المقصودة | معاينة مايشتغل | Landing page preview broken | 🔴 |
| 26 | ملف المستأجر | الصفحة المقصودة | إنشاء/نشر مايشتغل | Landing page create & publish broken | 🔴 |
| 27 | ملف المستأجر | الخدمات | مايرضي يضيف | Can't add service | 🔴 |
| 28 | ملف المستأجر | المنتجات | مايرضي يضيف | Can't add product | 🔴 |
| 29 | مسؤولي النظام | التعديل مايشتغل | — | Edit admin broken | 🔴 |
| 30 | المساعد الذكي | الرابط مايشتغل | — | Smart assistant link broken | 🟡 |
| 31 | المستخدمين | لايوجد تعديل | — | No user edit functionality | 🔴 |
| 32 | القوالب | إنشاء قالب | — | Create template feature | 🟡 |
| 33 | النظام ككل | التأخير الكبير | — | Major system latency issue | 🔴 |

---

## ترتيب الأولوية

🔴 **عالية (High)** — ميزة معطلة تمنع الاستخدام  
🟡 **متوسطة (Medium)** — ميزة ناقصة أو تحتاج تحسين  
🟢 **منخفضة (Low)** — تحسين ثانوي

---

## خطة العمل المقترحة (6 دفعات)

### الدفعة 1: الأزرار والنماذج المعطلة (Critical Broken UI)
> **الأثر:** ميزات أساسية لا تعمل — أعلى أولوية

| # | المشكلة | الملف المتوقع |
|:-:|---------|--------------|
| 23 | زر حفظ الاشعارات مايشتغل | `components/tenants/tabs/notification-settings-tab.tsx` |
| 27 | مايرضي يضيف خدمة | `components/tenants/create-service-modal.tsx` |
| 28 | مايرضي يضيف منتج | `components/tenants/create-product-modal.tsx` |
| 29 | تعديل المسؤول مايشتغل | `app/system-admins/page.tsx` |
| 31 | لايوجد تعديل مستخدم | `app/users/page.tsx` |
| 17 | البحث في تعيين مستخدم مايشتغل | `components/tenants/tabs/user-management-tab.tsx` |
| 16 | لايوجد إزالة شخص من فريق | `components/tenants/tabs/team-management-tab.tsx` |

---

### الدفعة 2: التكاملات والرفع المعطل (Broken Integrations & Uploads)

| # | المشكلة | الملف المتوقع |
|:-:|---------|--------------|
| 18 | رفع مستند مايشتغل | `components/tenants/tabs/knowledge-base-tab.tsx` |
| 19 | كل التكاملات ماتشتغل | `components/tenants/tabs/integrations-tab.tsx` |
| 20 | البريد الالكتروني مايرتبط | `components/tenants/tabs/notification-settings-tab.tsx` |
| 25 | معاينة الصفحة المقصودة مايشتغل | `components/tenants/tabs/landing-page-tab.tsx` |
| 26 | إنشاء ونشر صفحة مايشتغل | `components/tenants/tabs/landing-page-tab.tsx` |

---

### الدفعة 3: تحسينات تسجيل الدخول (Authentication)

| # | المشكلة | الملف المتوقع |
|:-:|---------|--------------|
| 1 | تذكرني 7 أيام | `app/login/page.tsx` |
| 2 | نسيت كلمة السر | `app/forgot-password/page.tsx` |
| 3 | التواصل مع المسؤول | `app/login/page.tsx` |

---

### الدفعة 4: ميزات لوحة التحكم (Dashboard Features)

| # | المشكلة | الملف المتوقع |
|:-:|---------|--------------|
| 4 | أداء لوحة التحكم | `app/dashboard/page.tsx` |
| 5 | آلية التحديث | `app/dashboard/page.tsx` |
| 6 | اتجاه التذاكر الشهري | `components/charts/` |
| 7 | اكمال اللغة العربية | Multiple files |
| 8 | دعوة مدير | `components/manager/` |
| 9 | Configure SLA | `components/sla/` |
| 10 | رؤى الذكاء الاصطناعي | New feature |

---

### الدفعة 5: إنشاء المستأجر وملفه (Tenant Creation & Profile)

| # | المشكلة | الملف المتوقع |
|:-:|---------|--------------|
| 11 | فئة الاشتراك | `app/tenants/page.tsx` |
| 12-13 | حجم الشركة (موظفين/عملاء) | `app/tenants/page.tsx` |
| 14 | نظرة عامة responsive | `app/tenants/[id]/page.tsx` |
| 15 | الميزات المفعلة | `app/tenants/[id]/page.tsx` |
| 21-22 | التأكد من Slack/Discord | `components/tenants/tabs/notification-settings-tab.tsx` |
| 24 | التأكد من التصعيد التلقائي | `components/tenants/tabs/escalation-settings-tab.tsx` |

---

### الدفعة 6: القوالب والأداء (Templates & Performance)

| # | المشكلة | الملف المتوقع |
|:-:|---------|--------------|
| 30 | رابط المساعد الذكي | Investigation needed |
| 32 | إنشاء قالب | `app/templates/page.tsx` |
| 33 | مشكلة التأخير الكبيرة | System-wide profiling (`middleware.ts`, `next.config.js`, API routes) |

---

## ملاحظات للفريق

- كل مشكلة تحتاج **فحص** أولاً لمعرفة السبب الجذري قبل الإصلاح
- الأولوية للدفعة 1 و 2 لأنها تمنع المستخدمين من استخدام الميزات الأساسية
- مشكلة الأداء (#33) تحتاج تحقيق شامل (profiling) لتحديد مصدر البطء
- بعض المشاكل قد تكون مرتبطة ببعضها (مثل التكاملات والاشعارات)
