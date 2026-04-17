# 🎫 HSA - Help Desk Support Application

**Multi-Tenant SaaS Customer Support & Omnichannel Messaging Platform**  
**Current Progress:** ~85% Complete  
**Last Updated:** April 17, 2026

---

## 🚀 **Quick Start**

### **For Developers:**

```bash
# Install dependencies
npm install

# Start development server
npm run dev

# Build and start production server
npm run start:prod

# Build and start on port 3001
npm run start:prod:port

# Just build
npm run build:admin

# Just start (after build)
npm run start:admin


# Access admin panel
http://localhost:3000
```

### **For Architecture Understanding:**

📁 **[Doc/](Doc/)** ← Documentation Hub

- `Doc/DEVELOPMENT_PLAN/` - Implementation checklist and phases
- `Doc/TENANT_ARCHITECTURE_VISUAL.md` - Multi-tenancy design
- `Doc/AUTHENTICATION/` - Auth system documentation

---

## 📊 **Current Status**

| Phase                    | Completion | Status              |
| ------------------------ | ---------- | ------------------- |
| Phase 1: Foundation      | 100%       | ✅ Complete         |
| Phase 2: Backend         | 100%       | ✅ Complete         |
| Phase 3: Admin Dashboard | 95%        | ✅ Complete         |
| Phase 4: End-User Apps   | 100%       | ✅ Web UIs Complete |
| Phase 5: Advanced        | 75%        | 🟡 In Progress      |
| Phase 6: Production      | 30%        | 🟡 In Progress      |

**Key Accomplishments:**

- ✅ Schema isolation (schema-per-tenant) with 84 database tables
- ✅ Authentication system with JWT tenant context
- ✅ All 4 user roles (customer, agent, manager, admin)
- ✅ Complete role-based web UIs
- ✅ Real-time updates and notifications (7 realtime tables per tenant)
- ✅ AI chatbot with RAG (OpenAI, Gemini, Groq, Anthropic)
- ✅ Omnichannel messaging (WhatsApp, Telegram, Instagram, Messenger, TikTok)
- ✅ Auto-assignment algorithms with SLA management
- ✅ Arabic RTL support
- ✅ 32 Edge Functions for webhooks, AI, and platform operations
- ✅ 302 API routes in Next.js admin app

**Remaining Work:**

- Enhanced analytics dashboards
- Performance optimization and caching
- Complete production monitoring setup
- Mobile app development

---

## 📁 **Repository Structure**

```
HSA/
├── apps/admin/                 💻 NEXT.JS ADMIN APPLICATION
│   ├── app/
│   │   ├── api/               (Backend API routes)
│   │   ├── (agent)/           (Agent role pages)
│   │   ├── (customer)/        (Customer role pages)
│   │   ├── (manager)/         (Manager role pages)
│   │   ├── dashboard/         (System admin dashboard)
│   │   └── tenants/           (Tenant management)
│   ├── components/
│   │   ├── realtime/          (Live updates, notifications)
│   │   ├── shared/            (Common components)
│   │   └── tenants/           (Tenant UI components)
│   ├── lib/
│   │   ├── auth/              (Route config, auth helpers)
│   │   └── api/               (API utilities)
│   └── middleware.ts          (Auth, rate limiting)
│
├── supabase/
│   ├── migrations/            🗄️ DATABASE MIGRATIONS
│   ├── functions/             ⚡ 32 EDGE FUNCTIONS
│   │   ├── ai-chat/           (Multi-provider AI chatbot)
│   │   ├── ai-chat-rag/       (RAG-enhanced AI)
│   │   ├── whatsapp-webhook/  (WhatsApp Business API)
│   │   ├── telegram-webhook/  (Telegram Bot API)
│   │   ├── instagram-webhook/ (Instagram Messaging)
│   │   ├── messenger-webhook/ (Facebook Messenger)
│   │   ├── tiktok-webhook/    (TikTok Business)
│   │   ├── auto-assignment/   (Ticket routing)
│   │   ├── sla-management/    (SLA tracking)
│   │   ├── provision-tenant/  (Tenant provisioning)
│   │   └── notifications/     (Push notifications)
│   ├── BACKEND/               📚 BACKEND DOCUMENTATION
│   │   ├── tables.md          (84 tenant schema tables)
│   │   ├── tables_details.md  (Full column details)
│   │   ├── functions_summary.md (DB functions catalog)
│   │   └── Triggers.md        (26 triggers per tenant)
│   └── functions/_shared/     🔧 SHARED UTILITIES
│       ├── ai-context.ts      (AI context types)
│       ├── prompt-builder.ts  (AI prompt generation)
│       └── *-providers/       (Channel integrations)
│
├── Doc/                        📚 DOCUMENTATION
│   ├── DEVELOPMENT_PLAN/      (Implementation checklist)
│   ├── AUTHENTICATION/        (Auth system docs)
│   └── Database Architecture/ (Schema design)
│
└── scripts/                    🔧 SQL UTILITIES
```

---

## 🎯 **Role-Based Features**

### **System Admin**

- Tenant management (create, configure, users)
- Global user management
- System settings and templates
- Cross-tenant analytics

### **Support Manager**

- Team performance dashboards
- SLA compliance monitoring
- Agent workload management
- Escalation handling

### **Support Agent**

- Real-time ticket queue
- Ticket claim and assignment
- Customer communication
- Knowledge base access

### **Customer**

- Submit and track tickets
- Conversation thread with support
- Ticket history and status

---

## 🔑 **Key Features**

### **Multi-Tenancy:**

- ✅ Schema-per-tenant isolation (public + tenant_<name> schemas)
- ✅ Template schema cloning with 84 tables
- ✅ Automatic tenant provisioning via Edge Function
- ✅ Secure data separation with RLS policies
- ✅ Multiple live tenants (taiz, binameen, akkmm, amro, noor, etc.)

### **Authentication:**

- ✅ JWT with schema context
- ✅ 4 user roles (customer, agent, manager, admin)
- ✅ System admin bypass
- ✅ Session monitoring
- ✅ CSRF protection
- ✅ Rate limiting

### **Security:**

- ✅ Schema isolation with service_role key in Edge Functions
- ✅ Role-based access control (RBAC)
- ✅ Middleware validation
- ✅ Audit logging
- ✅ Account lockout
- ✅ RLS policies (19 policies on tenant schema)
- ✅ Persistent sessions with tenant context

---

## 📖 **Essential Documentation**

### **Development:**

- [`Doc/DEVELOPMENT_PLAN/IMPLEMENTATION_CHECKLIST.md`](Doc/DEVELOPMENT_PLAN/IMPLEMENTATION_CHECKLIST.md) - Progress tracker
- [`Doc/DEVELOPMENT_PLAN/PROJECT_SUMMARY.md`](Doc/DEVELOPMENT_PLAN/PROJECT_SUMMARY.md) - Project overview

### **Architecture:**

- [`Doc/TENANT_ARCHITECTURE_VISUAL.md`](Doc/TENANT_ARCHITECTURE_VISUAL.md) - Multi-tenancy design
- [`Doc/SCHEMA_ISOLATION_IMPLEMENTATION.md`](Doc/SCHEMA_ISOLATION_IMPLEMENTATION.md) - Schema isolation
- [`Doc/AUTH_TENANT_INTEGRATION.md`](Doc/AUTH_TENANT_INTEGRATION.md) - Auth integration

### **Reference:**

- [`Doc/INDEX.md`](Doc/INDEX.md) - Complete documentation index
- [`backend_specs/`](backend_specs/) - API specifications

---

## 🚀 **Getting Started**

### **1. Prerequisites:**

- Node.js 18+
- Supabase account and project
- Environment variables configured

### **2. Set Up Development Environment:**

```bash
# Install dependencies
npm install

# Copy environment template
cp apps/admin/.env.example apps/admin/.env.local

# Configure Supabase credentials in .env.local
# NEXT_PUBLIC_SUPABASE_URL=your-url
# NEXT_PUBLIC_SUPABASE_ANON_KEY=your-key
# SUPABASE_SERVICE_ROLE_KEY=your-service-key

# Start development server
npm run dev
```

### **3. Access the Application:**

- **Admin Panel:** http://localhost:3000
- **Login:** Use Supabase Auth credentials

---

## 💡 **Technology Stack**

| Layer              | Technology                                |
| ------------------ | ----------------------------------------- |
| **Frontend**       | Next.js 14, React, TailwindCSS, shadcn/ui |
| **Backend**        | Supabase (PostgreSQL, Auth, Realtime)     |
| **Edge Functions** | Deno (32 functions: AI, webhooks, platform) |
| **Database**       | PostgreSQL with schema-per-tenant isolation |
| **Auth**           | Supabase Auth + JWT with tenant claims    |
| **AI Providers**   | OpenAI, Gemini, Groq, Anthropic (with fallback) |
| **Messaging**      | WhatsApp, Telegram, Instagram, Messenger, TikTok |
| **Monorepo**       | Turborepo                                 |

---

## 🎯 **Development Roadmap**

### **Completed** ✅

- Schema isolation with 84 tables per tenant
- Full authentication system with persistent sessions
- All 4 user roles with dedicated UIs (302 API routes)
- Real-time updates (7 realtime tables per tenant)
- Multi-provider AI chatbot with RAG
- Omnichannel messaging (5 platforms)
- Auto-assignment algorithms with SLA prediction
- Arabic RTL support
- Knowledge base with vector embeddings
- Broadcast messaging with AI enhancement

### **In Progress** 🟡

- Advanced analytics dashboards
- Performance optimization
- Enhanced monitoring and alerting

### **Next** ⏳

- Production deployment setup
- Monitoring and alerting
- Performance optimization

---

## 📊 **Project Statistics**

| Metric              | Value |
| ------------------- | ----- |
| **Database Tables** | 84 per tenant |
| **Edge Functions**  | 32    |
| **API Routes**      | 302   |
| **UI Pages**        | 30+   |
| **Components**      | 100+  |
| **Live Tenants**    | 13+   |
| **Realtime Tables** | 7 per tenant |
| **DB Triggers**     | 26 per tenant |
| **Progress**        | ~85%  |

---

**Status:** 🟢 Active Development  
**Next Milestone:** Analytics Enhancement + Performance Optimization

---

**Built with:** Next.js 14, Supabase, TypeScript, TailwindCSS, shadcn/ui  
**Architecture:** Multi-tenant with PostgreSQL Schema Isolation  
**Security:** RBAC, JWT Claims, Rate Limiting, Audit Logging
