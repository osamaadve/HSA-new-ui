# HSA Feature Integration Guides

> **Version:** 1.0  
> **Last Updated:** February 2026  
> **Status:** Reference Documentation

---

## 📋 Table of Contents

| #   | Feature                                                                    | Status     | Priority | Guide                                                              |
| --- | -------------------------------------------------------------------------- | ---------- | -------- | ------------------------------------------------------------------ |
| 1   | [24/7 Customer Response](#1-247-customer-response)                         | 🟡 Partial | High     | [01_Multi_Platform_Messaging.md](./01_Multi_Platform_Messaging.md) |
| 2   | [Booking & Order Management](#2-booking--order-management)                 | 🔴 New     | High     | [02_Booking_Order_Management.md](./02_Booking_Order_Management.md) |
| 3   | [Product & Service Display](#3-product--service-display)                   | ✅ Exists  | Medium   | [03_Product_Service_Display.md](./03_Product_Service_Display.md)   |
| 4   | [Order Confirmation & Notifications](#4-order-confirmation--notifications) | 🟡 Partial | High     | [04_Notifications_Alerts.md](./04_Notifications_Alerts.md)         |
| 5   | [Chatbot Integration](#5-chatbot-integration)                              | ✅ Exists  | Low      | [05_Chatbot_Integration.md](./05_Chatbot_Integration.md)           |
| 6   | [Mass Messaging](#6-mass-messaging)                                        | 🔴 New     | Medium   | [06_Mass_Messaging.md](./06_Mass_Messaging.md)                     |
| 7   | [Unified Publishing](#7-unified-publishing)                                | 🔴 New     | Medium   | [07_Unified_Publishing.md](./07_Unified_Publishing.md)             |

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
│  │   WHATSAPP  │  │  MESSENGER  │  │   AI CHAT   │  │   TICKETS   │       │
│  │   ───────   │  │   ────────  │  │   ───────   │  │   ────────  │       │
│  │ ✅ WAHA     │  │ ✅ Meta API │  │ ✅ Gemini   │  │ ✅ Full     │       │
│  │ ✅ Meta API │  │ ✅ Webhook  │  │ ✅ Groq     │  │   lifecycle │       │
│  │ ✅ Twilio   │  │ ✅ Postback │  │ ✅ RAG      │  │ ✅ SLA      │       │
│  └─────────────┘  └─────────────┘  └─────────────┘  └─────────────┘       │
│                                                                             │
│  ┌─────────────┐  ┌─────────────┐  ┌─────────────┐  ┌─────────────┐       │
│  │  KNOWLEDGE  │  │   TEAMS     │  │   USERS     │  │ CIVIL SVCS  │       │
│  │   BASE      │  │   ────      │  │   ─────     │  │   ────────  │       │
│  │ ✅ Articles │  │ ✅ Auto     │  │ ✅ 4 Roles  │  │ ✅ Catalog  │       │
│  │ ✅ Vectors  │  │   assignment│  │ ✅ RBAC     │  │ ✅ Districts│       │
│  │ ✅ RAG      │  │ ✅ Escalate │  │ ✅ Auth     │  │ ✅ Sections │       │
│  └─────────────┘  └─────────────┘  └─────────────┘  └─────────────┘       │
│                                                                             │
└─────────────────────────────────────────────────────────────────────────────┘
```

---

## 1. 24/7 Customer Response

**Goal:** Reply to customer messages across WhatsApp, TikTok, Messenger, Telegram, Instagram, website, app, and Facebook comments.

### Current State

| Platform          | Status         | Implementation                                       |
| ----------------- | -------------- | ---------------------------------------------------- |
| WhatsApp          | ✅ Complete    | `whatsapp-webhook`, `whatsapp-send` edge functions   |
| Messenger         | ✅ Complete    | `messenger-webhook`, `messenger-send` edge functions |
| Website Chat      | ✅ Complete    | `ai-chat-rag` edge function + widget                 |
| Telegram          | 🔴 Not Started | Needs new edge function                              |
| Instagram DM      | 🔴 Not Started | Same Meta API as Messenger                           |
| TikTok            | 🔴 Not Started | TikTok for Business API                              |
| Facebook Comments | 🔴 Not Started | Meta Graph API                                       |
| Mobile App        | 🔴 Not Started | SDK integration                                      |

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

**Goal:** Showcase products and services directly through chat and portal.

### Current State

- ✅ `service_catalog` table with 8 sections, 29+ services
- ✅ Knowledge base with embeddings for AI search
- ✅ Service details: fees, documents, workflow steps
- 🔴 No product inventory table
- 🔴 No image gallery per service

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

### Current State

- ✅ WhatsApp message queue infrastructure
- ✅ Per-tenant channel configuration
- 🔴 No broadcast UI
- 🔴 No bulk message API
- 🔴 No email integration
- 🔴 No audience segmentation

**See:** [06_Mass_Messaging.md](./06_Mass_Messaging.md)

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

| Feature              | Business Value | Technical Effort | Priority Score |
| -------------------- | -------------- | ---------------- | -------------- |
| Telegram Integration | High           | Low              | ⭐⭐⭐⭐⭐     |
| Instagram DM         | High           | Low              | ⭐⭐⭐⭐⭐     |
| Mass Messaging       | High           | Medium           | ⭐⭐⭐⭐       |
| Order Management     | High           | High             | ⭐⭐⭐⭐       |
| Notifications        | Medium         | Medium           | ⭐⭐⭐         |
| TikTok Integration   | Medium         | Medium           | ⭐⭐⭐         |
| Unified Publishing   | Medium         | High             | ⭐⭐           |
| Invoice Generation   | Low            | Medium           | ⭐⭐           |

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

**Next Steps:** Review individual guides for detailed implementation plans.
