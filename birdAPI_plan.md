# خطة إضافة مزودين خارجيين للـ WhatsApp / Instagram / Messenger

## 📋 ملخص المشروع

المشروع يحتوي بالفعل على **بنية تجريد ممتازة (Provider Abstraction)** لكل منصة. الهدف هو إضافة مزودين خارجيين كبديل لـ Meta API المباشر.

## ✅ الأخبار الجيدة: البنية جاهزة!

بعد فحص المشروع بالكامل، اكتشفت أن مشروعك **مصمم بالفعل لدعم مزودين متعددين** عبر نمط Factory Pattern:

```
_shared/whatsapp-providers/  → waha.ts, meta.ts, twilio.ts + factory.ts + types.ts
_shared/instagram-providers/ → meta-instagram.ts + factory.ts + types.ts  
_shared/messenger-providers/ → meta-messenger.ts + factory.ts + types.ts
```

**كل ما نحتاجه هو إضافة ملف Provider جديد لكل مزود خارجي + تسجيله في الـ Factory.**

---

## 🏢 الشركات المُوصى بها

### الخيار 1: **360dialog** ⭐ الأفضل للواتساب فقط
| البند | التفاصيل |
|-------|---------|
| **التخصص** | WhatsApp Business API فقط |
| **السعر** | من $5/شهر لكل رقم |
| **الميزة** | BSP رسمي من Meta - أرخص خيار للواتساب |
| **العيب** | يدعم WhatsApp فقط، لا Instagram ولا Messenger |
| **الـ API** | REST API مشابه لـ Meta Cloud API |
| **مدعوم بالفعل في types.ts** | ✅ نعم! `'360dialog'` موجود في `ProviderType` لكن `throw new Error('not yet implemented')` |

### الخيار 2: **Respond.io** ⭐⭐ الأفضل للثلاث منصات معاً
| البند | التفاصيل |
|-------|---------|
| **التخصص** | Omnichannel - WhatsApp + Instagram + Messenger + أكثر |
| **السعر** | من $79/شهر (Team Plan) |
| **الميزة** | API واحد للثلاث منصات مع webhook موحد |
| **العيب** | أغلى من الخيارات الأخرى |
| **الـ API** | REST API + Webhooks |

### الخيار 3: **Messagebird (Bird)** ⭐⭐ بديل ممتاز
| البند | التفاصيل |
|-------|---------|
| **التخصص** | Omnichannel - WhatsApp + Instagram + Messenger |
| **السعر** | Pay-as-you-go |
| **الميزة** | API قوي، دعم conversations API |
| **العيب** | تعقيد أكبر في الإعداد مقارنة بـ Respond.io |

### الخيار 4: **Vonage (Nexmo)** 
| البند | التفاصيل |
|-------|---------|
| **التخصص** | WhatsApp + Messenger (Instagram محدود) |
| **السعر** | Pay-as-you-go |
| **مدعوم بالفعل في types.ts** | ✅ نعم! `'vonage'` موجود في `ProviderType` لكن `throw new Error('not yet implemented')` |

---

## User Review Required

> [!IMPORTANT]
> **اختيار المزود الخارجي**: أي مزود من القائمة أعلاه تريد أن أبدأ بتنفيذه؟ 
> - إذا كنت تريد حل واحد للثلاث منصات: **Respond.io** أو **Messagebird**
> - إذا كنت تريد واتساب فقط بأقل تكلفة: **360dialog**
> - إذا كنت تريد أكثر من واحد: يمكننا البدء بـ 360dialog + Respond.io

> [!IMPORTANT]
> **هل تريد استخدام نفس المزود للثلاث منصات أم مزود مختلف لكل منصة؟**
> - مزود واحد (مثل Respond.io) = كود أبسط، فاتورة واحدة
> - مزودين مختلفين = مرونة أكبر في التسعير

---

## 🏗️ التغييرات المطلوبة (لكل مزود خارجي)

### Component 1: WhatsApp Provider

#### [NEW] [360dialog.ts](file:///d:/EnovaStudio/HSA/supabase/functions/_shared/whatsapp-providers/360dialog.ts)
- إنشاء `Dialog360Provider implements WhatsAppProvider`
- تنفيذ: `sendTextMessage()`, `sendTemplateMessage()`, `parseWebhookPayload()`, `verifyWebhookSignature()`
- الـ API: `https://waba.360dialog.io/v1/messages`
- الـ Webhook: يرسل payload مشابه لـ Meta (لأنه BSP رسمي)

#### [MODIFY] [factory.ts](file:///d:/EnovaStudio/HSA/supabase/functions/_shared/whatsapp-providers/factory.ts)
- إضافة `case '360dialog'` في `createProvider()` و `createProviderFromChannelConfig()`
- إضافة التهيئة: `apiKey`, `partnerId`, `clientId`

#### [MODIFY] [mod.ts](file:///d:/EnovaStudio/HSA/supabase/functions/_shared/whatsapp-providers/mod.ts)
- تصدير `Dialog360Provider`

---

### Component 2: Instagram Provider (إذا تم اختيار Respond.io)

#### [NEW] [respond-io-instagram.ts](file:///d:/EnovaStudio/HSA/supabase/functions/_shared/instagram-providers/respond-io-instagram.ts)
- إنشاء `RespondIOInstagramProvider implements InstagramProvider`
- تحويل webhook من صيغة Respond.io إلى الصيغة الموحدة `InstagramWebhookEvent`

#### [MODIFY] [types.ts](file:///d:/EnovaStudio/HSA/supabase/functions/_shared/instagram-providers/types.ts)
- إضافة `'respond_io'` إلى `InstagramProviderType`
- إضافة `RespondIOInstagramConfig`

#### [MODIFY] [factory.ts](file:///d:/EnovaStudio/HSA/supabase/functions/_shared/instagram-providers/factory.ts)
- إضافة `case 'respond_io'` في الـ factory

---

### Component 3: Messenger Provider (إذا تم اختيار Respond.io)

#### [NEW] [respond-io-messenger.ts](file:///d:/EnovaStudio/HSA/supabase/functions/_shared/messenger-providers/respond-io-messenger.ts)
- إنشاء `RespondIOMessengerProvider implements MessengerProvider`
- تحويل webhook من صيغة Respond.io إلى الصيغة الموحدة `MessengerWebhookEvent`

#### [MODIFY] [types.ts](file:///d:/EnovaStudio/HSA/supabase/functions/_shared/messenger-providers/types.ts)
- إضافة `'respond_io'` إلى `MessengerProviderType`
- إضافة `RespondIOMessengerConfig`

#### [MODIFY] [factory.ts](file:///d:/EnovaStudio/HSA/supabase/functions/_shared/messenger-providers/factory.ts)
- إضافة `case 'respond_io'` في الـ factory

---

### Component 4: Edge Functions الجديدة (إذا كان المزود يرسل webhook مختلف)

> [!NOTE]
> **مفاجأة سارة**: في الغالب **لن نحتاج edge functions جديدة!** 
> 
> لأن الـ webhook handlers الحالية (`whatsapp-webhook`, `instagram-webhook`, `messenger-webhook`) تستخدم الـ Provider Pattern بالفعل:
> 1. تستقبل الـ webhook
> 2. تحدد الـ tenant
> 3. تمرر الـ payload للـ `provider.parseWebhookPayload()` 
> 4. الـ provider هو من يحوّل الصيغة
> 
> **لكن** إذا كان المزود الخارجي يرسل webhooks بشكل مختلف تماماً (مثل Respond.io الذي يرسل كل شيء لـ URL واحد)، سنحتاج:

#### [NEW] unified-webhook (فقط إذا كان المزود يرسل webhook موحد)
```
supabase/functions/unified-webhook/index.ts
```
- يستقبل webhooks من مزودين مثل Respond.io الذين يرسلون كل المنصات لنقطة واحدة
- يحدد المنصة (whatsapp/instagram/messenger) من الـ payload
- يمرر للـ handler المناسب

---

### Component 5: تحديث قاعدة البيانات

#### [NEW] Migration: إضافة provider types جديدة
```sql
-- لا حاجة لتغيير الجداول! 
-- الحقل provider_type في messaging_channels هو TEXT وليس ENUM
-- فقط نضيف القيم الجديدة في config
```

الحقل `config` في جدول `messaging_channels` هو `JSONB` ويقبل أي بنية. كل ما نحتاجه:

```sql
-- مثال: إضافة قناة واتساب مع 360dialog
INSERT INTO {schema}.messaging_channels (channel_type, provider_type, config, webhook_secret)
VALUES (
  'whatsapp', 
  '360dialog',
  '{
    "api_key": "your-360dialog-api-key",
    "partner_id": "your-partner-id",
    "client_id": "your-client-id",
    "phone_number": "+966XXXXXXXXX"
  }',
  'your-webhook-secret'
);
```

---

## 📊 خريطة الملفات الكاملة

### ملفات موجودة تحتاج تعديل بسيط (< 20 سطر لكل ملف):
| الملف | نوع التعديل |
|-------|------------|
| `_shared/whatsapp-providers/types.ts` | سطر 15: Provider type مضاف بالفعل ✅ |
| `_shared/whatsapp-providers/factory.ts` | إضافة `case` في switch |
| `_shared/whatsapp-providers/mod.ts` | إضافة export |
| `_shared/instagram-providers/types.ts` | إضافة provider type جديد |
| `_shared/instagram-providers/factory.ts` | إضافة `case` في switch |
| `_shared/instagram-providers/mod.ts` | إضافة export |
| `_shared/messenger-providers/types.ts` | إضافة provider type جديد |
| `_shared/messenger-providers/factory.ts` | إضافة `case` في switch |
| `_shared/messenger-providers/mod.ts` | إضافة export |

### ملفات جديدة يجب إنشاؤها:
| الملف | الحجم المتوقع |
|-------|-------------|
| `_shared/whatsapp-providers/360dialog.ts` | ~300 سطر |
| `_shared/instagram-providers/respond-io-instagram.ts` | ~250 سطر (اختياري) |
| `_shared/messenger-providers/respond-io-messenger.ts` | ~250 سطر (اختياري) |
| `functions/unified-webhook/index.ts` | ~200 سطر (اختياري - فقط إذا المزود يستخدم webhook موحد) |

### ملفات **لا** تحتاج تعديل:
| الملف | السبب |
|-------|-------|
| `whatsapp-webhook/index.ts` | يستخدم Provider Pattern بالفعل ✅ |
| `whatsapp-send/index.ts` | يستخدم `createProviderFromChannelConfig` ✅ |
| `instagram-webhook/index.ts` | يستخدم Provider Pattern بالفعل ✅ |
| `instagram-send/index.ts` | يستخدم Provider Pattern بالفعل ✅ |
| `messenger-webhook/index.ts` | يستخدم Provider Pattern بالفعل ✅ |
| `messenger-send/index.ts` | يستخدم Provider Pattern بالفعل ✅ |
| `ai-chat-rag/index.ts` | مستقل عن المزود تماماً ✅ |

---

## 🔄 كيف يعمل النظام بعد الإضافة

```mermaid
flowchart TD
    A[Webhook من المزود الخارجي] --> B{أي مزود؟}
    B -->|Meta API مباشر| C[whatsapp-webhook]
    B -->|360dialog| C
    B -->|Respond.io موحد| D[unified-webhook]
    
    C --> E[getTenantFromSession]
    D --> F{أي منصة؟}
    F -->|WhatsApp| C
    F -->|Instagram| G[instagram-webhook]
    F -->|Messenger| H[messenger-webhook]
    
    E --> I[createProviderFromChannelConfig]
    I -->|provider_type: meta_cloud| J[MetaCloudProvider]
    I -->|provider_type: 360dialog| K[Dialog360Provider]
    I -->|provider_type: waha| L[WAHAProvider]
    I -->|provider_type: respond_io| M[RespondIOProvider]
    
    J --> N[provider.parseWebhookPayload]
    K --> N
    L --> N
    M --> N
    
    N --> O[WebhookEvent موحد]
    O --> P[handleMessageEvent]
    P --> Q[AI Chat RAG]
    Q --> R[provider.sendTextMessage]
```

---

## Open Questions

> [!IMPORTANT]
> 1. **أي مزود تريد أبدأ به؟** (360dialog للواتساب / Respond.io للثلاثة / أو كلاهما؟)
> 2. **هل عندك حساب مع أي مزود خارجي بالفعل؟** (لأني أحتاج أعرف صيغة الـ API الفعلية)
> 3. **هل تريد الـ unified-webhook؟** (للمزودين الذين يرسلون webhook واحد لكل المنصات)

---

## Verification Plan

### Automated Tests
- إنشاء ملف اختبار لكل provider جديد
- اختبار `parseWebhookPayload()` مع payloads حقيقية
- اختبار `verifyWebhookSignature()` مع signatures صحيحة وخاطئة
- اختبار `sendTextMessage()` مع mock HTTP

### Manual Verification
- اختبار الـ webhook مع أداة مثل ngrok + curl
- إرسال رسالة حقيقية من واتساب والتأكد من الرد الذكي
- التحقق من تخزين الرسائل في قاعدة البيانات بشكل صحيح
