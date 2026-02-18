# HSA Feature Integration Guides

> **Version:** 1.3  
> **Last Updated:** February 15, 2026  
> **Status:** Reference Documentation  
> **Next Feature:** Booking & Order Management (02)

---

## 📋 Table of Contents

| #   | Feature                                                                    | Status      | Priority | Guide                                                              |
| --- | -------------------------------------------------------------------------- | ----------- | -------- | ------------------------------------------------------------------ |
| 1   | [24/7 Customer Response](#1-247-customer-response)                         | 🟡 Partial  | High     | [01_Multi_Platform_Messaging.md](./01_Multi_Platform_Messaging.md) |
| 2   | [Booking & Order Management](#2-booking--order-management)                 | 🔴 New      | High     | [02_Booking_Order_Management.md](./02_Booking_Order_Management.md) |
| 3   | [Product & Service Display](#3-product--service-display)                   | ✅ Exists   | Medium   | [03_Product_Service_Display.md](./03_Product_Service_Display.md)   |
| 4   | [Order Confirmation & Notifications](#4-order-confirmation--notifications) | 🟡 Partial  | High     | [04_Notifications_Alerts.md](./04_Notifications_Alerts.md)         |
| 5   | [Chatbot Integration](#5-chatbot-integration)                              | ✅ Exists   | Low      | [05_Chatbot_Integration.md](./05_Chatbot_Integration.md)           |
| 6   | [Mass Messaging](#6-mass-messaging)                                        | ✅ Complete | Medium   | [06_Mass_Messaging.md](./06_Mass_Messaging.md)                     |
| 7   | [Unified Publishing](#7-unified-publishing)                                | 🔴 New      | Medium   | [07_Unified_Publishing.md](./07_Unified_Publishing.md)             |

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

### Current State

- ✅ `service_catalog` table with 8 sections, 29+ services
- ✅ Knowledge base with embeddings for AI search
- ✅ Service details: fees, documents, workflow steps
- 🔴 No `products` table for commercial/e-commerce tenants
- 🔴 No product inventory or images
- 🔴 No image gallery per service
- 🔴 Landing page services section not linked to catalog (uses static JSONB)

> **Dependency:** Landing page Dynamic Section Binding (Phase 5) will be implemented after core product/service features are complete.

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

### Current State

- ✅ AI chatbot with Gemini + Groq fallback
- ✅ RAG knowledge search (768-dim embeddings)
- ✅ Ticket creation from chat
- ✅ Human handoff requests
- ✅ Entity extraction (names, phones, dates)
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

## 📊 Implementation Priority Matrix

| Feature              | Business Value | Technical Effort | Priority Score | Status      |
| -------------------- | -------------- | ---------------- | -------------- | ----------- |
| Instagram DM         | High           | Low              | ⭐⭐⭐⭐⭐     | ✅ Complete |
| Telegram Integration | High           | Low              | ⭐⭐⭐⭐⭐     | ✅ Complete |
| Mass Messaging       | High           | Medium           | ⭐⭐⭐⭐       | ✅ Complete |
| Order Management     | High           | High             | ⭐⭐⭐⭐       | � **NEXT**  |
| Notifications        | Medium         | Medium           | ⭐⭐⭐         | 🔴 Pending  |
| TikTok Integration   | Medium         | Medium           | ⭐⭐⭐         | ✅ Complete |
| Unified Publishing   | Medium         | High             | ⭐⭐           | 🔴 Pending  |
| Invoice Generation   | Low            | Medium           | ⭐⭐           | 🔴 Pending  |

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
