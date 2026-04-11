# HSA Feature Integration Guides

> **Version:** 2.0  
> **Last Updated:** February 18, 2026  
> **Status:** Reference Documentation  
> **Recent:** Phase 1-5 Complete (Product/Service Display + Landing Page Integration)

---

## 📋 Table of Contents

| #   | Feature                                                                    | Status      | Priority | Guide                                                              |
| --- | -------------------------------------------------------------------------- | ----------- | -------- | ------------------------------------------------------------------ |
| 1   | [24/7 Customer Response](#1-247-customer-response)                         | ✅ Complete | High     | [01_Multi_Platform_Messaging.md](./01_Multi_Platform_Messaging.md) |
| 2   | [Booking & Order Management](#2-booking--order-management)                 | 🔴 New      | High     | [02_Booking_Order_Management.md](./02_Booking_Order_Management.md) |
| 3   | [Product & Service Display](#3-product--service-display)                   | ✅ Complete | Medium   | [03_Product_Service_Display.md](./03_Product_Service_Display.md)   |
| 4   | [Order Confirmation & Notifications](#4-order-confirmation--notifications) | 🟡 Partial  | High     | [04_Notifications_Alerts.md](./04_Notifications_Alerts.md)         |
| 5   | [Chatbot Integration](#5-chatbot-integration)                              | ✅ Complete | Low      | [05_Chatbot_Integration.md](./05_Chatbot_Integration.md)           |
| 6   | [Mass Messaging](#6-mass-messaging)                                        | ✅ Complete | Medium   | [06_Mass_Messaging.md](./06_Mass_Messaging.md)                     |
| 7   | [Unified Publishing](#7-unified-publishing)                                | 🔴 New      | Medium   | [07_Unified_Publishing.md](./07_Unified_Publishing.md)             |
| 8   | [Landing Page System](#8-landing-page-system)                              | ✅ Complete | Medium   | [08_Landing_Page_Analysis.md](./08_Landing_Page_Analysis.md)       |

---

## 🏗️ Current System Architecture

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                         HSA SYSTEM - CURRENT STATE                           │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                             │
│  ┌───────────────────────────────────────────────────────────────────────┐ │
│  │                    MULTI-TENANT ARCHITECTURE                          │ │
│  │  • Schema-per-tenant isolation (tenant_<name>)                       │ │
│  │  • 54+ database migrations                                            │ │
│  │  • Template cloning for new tenants                                   │ │
│  └───────────────────────────────────────────────────────────────────────┘ │
│                                                                             │
│  ┌─────────────┐  ┌─────────────┐  ┌─────────────┐  ┌─────────────┐       │
│  │   WHATSAPP  │  │  MESSENGER  │  │  INSTAGRAM  │  │  TELEGRAM   │       │
│  │   ───────   │  │   ────────  │  │   ────────  │  │  ────────   │       │
│  │ ✅ WAHA     │  │ ✅ Meta API │  │ ✅ Meta API │  │ ✅ Bot API  │       │
│  │ ✅ Meta API │  │ ✅ Webhook  │  │ ✅ Webhook  │  │ ✅ Webhook  │       │
│  │ ✅ Twilio   │  │ ✅ Postback │  │ ✅ Private  │  │ ✅ Commands │       │
│  │             │  │             │  │   Replies   │  │             │       │
│  └─────────────┘  └─────────────┘  └─────────────┘  └─────────────┘       │
│                                                                             │
│  ┌─────────────┐                                                           │
│  │   AI CHAT   │                                                           │
│  │   ───────   │                                                           │
│  │ ✅ Gemini   │                                                           │
│  │ ✅ Groq     │                                                           │
│  │ ✅ RAG      │                                                           │
│  └─────────────┘                                                           │
│                                                                             │
│  ┌─────────────┐  ┌─────────────┐  ┌─────────────┐  ┌─────────────┐       │
│  │   TICKETS   │  │  KNOWLEDGE  │  │   TEAMS     │  │   USERS     │       │
│  │   ────────  │  │   BASE      │  │   ────      │  │   ─────     │       │
│  │ ✅ Full     │  │ ✅ Articles │  │ ✅ Auto     │  │ ✅ 4 Roles  │       │
│  │   lifecycle │  │ ✅ Vectors  │  │   assignment│  │ ✅ RBAC     │       │
│  │ ✅ SLA      │  │ ✅ RAG      │  │ ✅ Escalate │  │ ✅ Auth     │       │
│  └─────────────┘  └─────────────┘  └─────────────┘  └─────────────┘       │
│                                                                             │
│  ┌─────────────┐  ┌─────────────┐                                           │
│  │ CIVIL SVCS  │  │  BROADCAST  │                                           │
│  │   ────────  │  │  & EMAIL    │                                           │
│  │ ✅ Catalog  │  │  ────────── │                                           │
│  │ ✅ Districts│  │ ✅ Multi-ch │                                           │
│  │ ✅ Sections │  │ ✅ Contacts │                                           │
│  └─────────────┘  │ ✅ Analytics│                                           │
│                    │ ✅ Email    │                                           │
│                    └─────────────┘                                           │
│                                                                             │
└─────────────────────────────────────────────────────────────────────────────┘
```

---

## 1. 24/7 Customer Response

**Goal:** Reply to customer messages across WhatsApp, TikTok, Messenger, Telegram, Instagram, website, app, and Facebook comments.

### Current State

| Platform          | Status         | Implementation                                        |
| ----------------- | -------------- | ----------------------------------------------------- |
| WhatsApp          | ✅ Complete    | `whatsapp-webhook`, `whatsapp-send` edge functions    |
| Messenger         | ✅ Complete    | `messenger-webhook`, `messenger-send` edge functions  |
| Instagram DM      | ✅ Complete    | `instagram-webhook`, `instagram-send` edge functions  |
| Website Chat      | ✅ Complete    | `ai-chat-rag` edge function + widget                  |
| Telegram          | ✅ Complete    | `telegram-webhook`, `telegram-send` edge functions    |
| TikTok            | ✅ Complete    | TikTok for Business API (tiktok-webhook, tiktok-send) |
| Facebook Comments | ✅ Complete    | Meta Graph API                                        |
| Mobile App        | 🔴 Not Started | SDK integration                                       |

**See:** [01_Multi_Platform_Messaging.md](./01_Multi_Platform_Messaging.md)

---

## 2. Booking & Order Management

**Goal:** Handle reservations, appointments, and orders with customer data (name, phone, product, quantity, payment method, delivery method).

### Current State

- ✅ Service catalog with details
- ✅ Ticket system for requests
- 🔴 No dedicated order tables
- 🔴 No booking calendar
- 🔴 No payment tracking

**See:** [02_Booking_Order_Management.md](./02_Booking_Order_Management.md)

---

## 3. Product & Service Display

**Goal:** Showcase products and services directly through chat, portal, and tenant landing pages.

### Current State — ✅ COMPLETE (February 2026)

**Phase 1: Schema** ✅

- ✅ `service_catalog` table with images, thumbnails, featured flag
- ✅ `products` table for commercial/e-commerce tenants
- ✅ `product_categories` table with hierarchical categorization
- ✅ `customer_favorites` table for saved items
- ✅ Service details: fees, documents, workflow steps

**Phase 2: Admin Management** ✅

- ✅ Service image upload UI
- ✅ Product CRUD management
- ✅ Category management
- ✅ Featured services/products toggle

**Phase 3: Customer Portal** ✅

- ✅ ServiceBrowser / ProductBrowser components
- ✅ ServiceCard / ProductCard components
- ✅ FavoritesList component
- ✅ Public catalog API route

**Phase 4: Chat Enhancement** ✅

- ✅ AI response formatting for services/products
- ✅ Rich cards for messaging (useRichCards hook)
- ✅ Formatted service/product display in chat

**Phase 5: Landing Page Integration** ✅

- ✅ Dynamic section binding (services/products from catalog)
- ✅ Public catalog API (`/api/public/catalog/[tenantSlug]`)
- ✅ Contact section auto-pull messaging configs
- ✅ Rich service/product cards on landing page

**See:** [03_Product_Service_Display.md](./03_Product_Service_Display.md)

---

## 4. Order Confirmation & Notifications

**Goal:** Send alerts about order status, special offers, and event-related promotions.

### Current State

- ✅ In-app notifications system
- ✅ Real-time notifications via Supabase
- ✅ WhatsApp message queue with delivery tracking
- 🔴 No scheduled notifications
- 🔴 No promotional campaigns
- 🔴 No offer management

**See:** [04_Notifications_Alerts.md](./04_Notifications_Alerts.md)

---

## 5. Chatbot Integration

**Goal:** Process purchase requests, collect payment details, and issue invoices through AI chatbot.

### Current State — ✅ ENHANCED (February 2026)

- ✅ AI chatbot with Gemini + Groq fallback
- ✅ RAG knowledge search (768-dim embeddings)
- ✅ Ticket creation from chat
- ✅ Human handoff requests
- ✅ Entity extraction (names, phones, dates)
- ✅ **Rich cards** for service/product display in chat
- ✅ **Formatted responses** with markdown support
- ✅ **useRichCards hook** for structured data rendering
- 🔴 No payment collection
- 🔴 No invoice generation

**See:** [05_Chatbot_Integration.md](./05_Chatbot_Integration.md)

---

## 6. Mass Messaging

**Goal:** Send group messages via email or social media platforms regardless of message count.

### Current State — ✅ COMPLETE (February 2026)

- ✅ 5 database tables + 19 template RPCs + 19 public wrappers
- ✅ Multi-channel dispatch: WhatsApp, Messenger, Instagram, Telegram, Email
- ✅ Contact lists with CSV import
- ✅ Broadcast wizard (4-step: audience → message → schedule → review)
- ✅ Broadcast lifecycle: draft → scheduled → sending → paused → completed/cancelled
- ✅ Rate limiting, quiet hours, delivery tracking
- ✅ Email integration (SendGrid, Resend, Mailgun)
- ✅ Analytics dashboard with channel breakdown
- ✅ Delivery webhook handler (broadcast-webhook)

**See:** [06_Mass_Messaging.md](./06_Mass_Messaging.md)  
**Implementation:** [mass_messaging_implementation_plan.md](./The%20implemented%20fetures%20docs/mass_messaging_implementation_plan.md)

---

## 7. Unified Publishing

**Goal:** Post content once and distribute across all platforms simultaneously, with customer data extraction.

### Current State

- 🔴 Completely new feature
- Platform APIs needed:
  - Facebook/Instagram: Meta Graph API
  - TikTok: TikTok for Business API
  - WhatsApp: Status updates (different API)

**See:** [07_Unified_Publishing.md](./07_Unified_Publishing.md)

---

## 8. Landing Page System

**Goal:** Provide each tenant with a customizable landing page accessible via their subdomain.

### Current State — ✅ COMPLETE (February 2026)

- ✅ 3 database tables: `landing_page_configs`, `landing_page_sections`, `landing_page_assets`
- ✅ 7 RPC functions for all operations
- ✅ 11 API endpoints (10 admin + 1 public)
- ✅ Rich admin UI with branding, sections, CTA, SEO management
- ✅ **Live preview panel** with mobile/tablet/desktop toggle
- ✅ **Color presets** (6 pre-built themes)
- ✅ **Visual font picker** with live preview
- ✅ **Section reordering** with move up/down buttons
- ✅ Dynamic section binding to service/product catalogs
- ✅ Auto messaging channel buttons in contact section
- ✅ Subdomain routing via middleware
- ✅ All 9 section types rendered

**See:** [08_Landing_Page_Analysis.md](./08_Landing_Page_Analysis.md)

---

## 📊 Implementation Priority Matrix

| Feature                 | Business Value | Technical Effort | Priority Score | Status      |
| ----------------------- | -------------- | ---------------- | -------------- | ----------- |
| Instagram DM            | High           | Low              | ⭐⭐⭐⭐⭐     | ✅ Complete |
| Telegram Integration    | High           | Low              | ⭐⭐⭐⭐⭐     | ✅ Complete |
| Mass Messaging          | High           | Medium           | ⭐⭐⭐⭐       | ✅ Complete |
| Product/Service Display | High           | Medium           | ⭐⭐⭐⭐       | ✅ Complete |
| Landing Page System     | High           | Medium           | ⭐⭐⭐⭐       | ✅ Complete |
| Order Management        | High           | High             | ⭐⭐⭐⭐       | 🔴 **NEXT** |
| Notifications           | Medium         | Medium           | ⭐⭐⭐         | 🔴 Pending  |
| TikTok Integration      | Medium         | Medium           | ⭐⭐⭐         | ✅ Complete |
| Unified Publishing      | Medium         | High             | ⭐⭐           | 🔴 Pending  |
| Invoice Generation      | Low            | Medium           | ⭐⭐           | 🔴 Pending  |

---

## 🔧 Technology Stack Reference

| Layer          | Technology                                | Notes                          |
| -------------- | ----------------------------------------- | ------------------------------ |
| Frontend       | Next.js 14, React, TailwindCSS, shadcn/ui | Admin app                      |
| Backend        | Supabase (PostgreSQL, Auth, Realtime)     | Multi-tenant                   |
| Edge Functions | Deno                                      | AI chat, webhooks, assignments |
| AI Models      | Gemini 2.0 Flash, Groq Llama 3.3 70B      | Primary + fallback             |
| Embeddings     | text-embedding-004 (768 dim)              | RAG search                     |
| WhatsApp       | WAHA, Meta Cloud API, Twilio              | Multi-provider                 |
| Messenger      | Meta Graph API                            | Facebook Messenger             |
| Instagram      | Meta Graph API                            | Instagram DM + Private Replies |
| Telegram       | Telegram Bot API                          | Bot webhook + commands         |
| Database       | PostgreSQL with pgvector                  | Vector search                  |

---

## 📁 Guide Structure

Each feature guide includes:

1. **Overview** - What the feature does
2. **Current State** - What already exists in HSA
3. **Gap Analysis** - What needs to be built
4. **Database Schema** - New tables and modifications
5. **API Design** - Endpoints and edge functions
6. **UI Components** - Admin and customer interfaces
7. **Integration Points** - How it connects to existing system
8. **Implementation Steps** - Phased approach
9. **Advantages** - Business benefits
10. **Verification Plan** - How to test

---

**Next Steps:** Implement **Booking & Order Management** ([02_Booking_Order_Management.md](./02_Booking_Order_Management.md)) — the next highest-priority feature.
