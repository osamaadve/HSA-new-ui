# Firebase → Supabase Migration Analysis
## es_ecommerce_client → HSA Multi-Tenant Ecommerce

> **Date:** April 2026  
> **Scope:** Full migration of Flutter ecommerce app from Firebase/Node.js backend to Supabase + Next.js API (HSA multi-tenant system)  
> **Goal:** Each HSA tenant gets a fully functional ecommerce module powered by the migrated es_ecommerce_client

---

## TABLE OF CONTENTS

1. [Current Architecture Overview](#1-current-architecture-overview)
2. [Firebase Services Inventory](#2-firebase-services-inventory)
3. [Firestore Collections → Supabase Tables Mapping](#3-firestore-collections--supabase-tables-mapping)
4. [Supabase Schema Design (Per-Tenant)](#4-supabase-schema-design-per-tenant)
5. [API Layer Migration (Server → HSA Next.js API)](#5-api-layer-migration-server--hsa-nextjs-api)
6. [Authentication Migration](#6-authentication-migration)
7. [Storage Migration](#7-storage-migration)
8. [Real-time & Notifications Migration](#8-real-time--notifications-migration)
9. [Flutter Client Changes](#9-flutter-client-changes)
10. [Migration Phases & Execution Plan](#10-migration-phases--execution-plan)
11. [Risk Assessment & Mitigations](#11-risk-assessment--mitigations)

---

## 1. CURRENT ARCHITECTURE OVERVIEW

### Current Stack (Firebase)
```
┌─────────────────────┐     ┌──────────────────────┐     ┌──────────────────┐
│  es_ecommerce_client│────▶│  es_ecommerce_server  │────▶│  Firebase         │
│  (Flutter App)      │     │  (Node.js + Functions) │     │  - Firestore     │
│                     │────▶│                        │     │  - Auth          │
│  - GetX state mgmt  │     │  Routes:               │     │  - Storage       │
│  - Dio HTTP client  │     │  /api/auth             │     │  - FCM           │
│  - cloud_firestore  │     │  /api/user             │     │  - Functions     │
│  - firebase_auth    │     │  /api/orders           │     └──────────────────┘
│  - firebase_storage │     │  /api/favorites        │
│                     │     │  /api/reviews          │
│                     │     │  /api/delivery         │
│                     │     │  /api/coupons          │
│                     │     │  /api/cart             │
│                     │     │  /api/webhooks         │
└─────────────────────┘     └──────────────────────┘
```

### Target Stack (Supabase/HSA)
```
┌─────────────────────┐     ┌──────────────────────┐     ┌──────────────────┐
│  es_ecommerce_client│────▶│  HSA (Next.js)        │────▶│  Supabase        │
│  (Flutter App)      │     │  apps/admin/app/api/  │     │  - PostgreSQL    │
│  NEW BRANCH         │     │                        │     │  - Auth (GoTrue) │
│                     │     │  NEW API Routes:       │     │  - Storage       │
│  - supabase_flutter │     │  /api/ecommerce/...    │     │  - Realtime      │
│  - Dio HTTP client  │     │                        │     │  - Edge Functions│
│  - Remove Firebase  │     │  Per-tenant schema:    │     └──────────────────┘
│    SDK entirely     │     │  tenant_xxx.products   │
│                     │     │  tenant_xxx.orders     │
│                     │     │  tenant_xxx.users      │
└─────────────────────┘     └──────────────────────┘
```

---

## 2. FIREBASE SERVICES INVENTORY

### 2.1 Firestore (Database) — PRIMARY
**Used by:** Both client (direct reads) and server (Admin SDK writes)

| Firestore Collection       | Access Pattern                     | Client Direct? | Server API? |
|---------------------------|------------------------------------|----------------|-------------|
| `Products`                 | Public read, Admin write            | ✅ Direct read  | ❌          |
| `Categories`               | Public read, Admin write            | ✅ Direct read  | ❌          |
| `Brands`                   | Public read, Admin write            | ✅ Direct read  | ❌          |
| `Banners`                  | Public read, Admin write            | ✅ Direct read  | ❌          |
| `Attributes`               | Public read, Admin write            | ✅ Direct read  | ❌          |
| `Units`                    | Public read, Admin write            | ✅ Direct read  | ❌          |
| `branches`                 | Public read, Admin write            | ✅ Direct read  | ❌          |
| `Coupons`                  | Public read, Admin write            | ✅ Direct read  | ❌          |
| `Orders`                   | Owner/Admin/Delivery read           | ✅ Pagination   | ✅ CRUD     |
| `Users` (capital U)        | Admin panel users                   | ✅ Direct read  | ✅ Write    |
| `users` (lowercase)        | Client app users (backend-managed)  | ✅ Read own     | ✅ CRUD     |
| `users/{id}/addresses`     | User addresses (subcollection)      | ✅ Read own     | ✅ CRUD     |
| `users/{id}/Orders`        | User orders (subcollection)         | ✅ Read own     | ✅ Write    |
| `favorites/{userId}`       | User favorites (backend-managed)    | ✅ Read own     | ✅ CRUD     |
| `Reviews`                  | Public read, backend write          | ✅ Read         | ✅ CRUD     |
| `Products/{id}/reviews`    | Product reviews (subcollection)     | ✅ Read         | ✅ Write    |
| `Chats`                    | Owner/Admin read/write              | ✅ CRUD         | ❌          |
| `Settings`                 | Public read, Admin write            | ✅ Direct read  | ❌          |
| `Notifications`            | User/Admin                          | ✅ Read         | ✅ Write    |
| `DeliveryProfiles`         | Admin/Delivery boys                 | ✅ CRUD         | ❌          |
| `DeliveryAssignments`      | Admin/Delivery boys                 | ✅ CRUD         | ❌          |
| `Images`                   | Admin media management              | ✅ Admin CRUD   | ❌          |
| `Roles`                    | RBAC system                         | ✅ Read         | ❌          |
| `Permissions`              | RBAC system                         | ✅ Read         | ❌          |
| `Campaigns`                | Admin only                          | ✅ Admin        | ❌          |
| `AuditLogs`                | Admin read-only                     | ✅ Read         | ❌          |
| `StatsOrders`              | Admin dashboard                     | ✅ Admin        | ❌          |
| `StatsOrderByStatus`       | Admin dashboard                     | ✅ Admin        | ❌          |
| `StatsProducts`            | Admin dashboard                     | ✅ Admin        | ❌          |
| `StatsCategories`          | Admin dashboard                     | ✅ Admin        | ❌          |
| `StatsBrands`              | Admin dashboard                     | ✅ Admin        | ❌          |
| `StatsRetailers`           | Admin dashboard                     | ✅ Admin        | ❌          |
| `search_analytics`         | Search suggestions                  | ✅ Read         | ❌          |
| `product_analytics`        | Recommendations                     | ✅ Read         | ❌          |
| `user_behavior`            | User/Admin behavior tracking        | ✅ Read own     | ❌          |
| `DeliveryMetrics`          | Admin metrics                       | ✅ Admin read   | ❌          |
| `LocationUpdates`          | Location tracking                   | ✅ Admin read   | ❌          |
| `NotificationTemplates`    | Template management                 | ✅ Admin        | ❌          |
| `otpVerifications`         | Backend only                        | ❌              | ✅          |
| `otpRequests`              | Backend only                        | ❌              | ✅          |
| `phoneVerifications`       | Backend only                        | ❌              | ✅          |

### 2.2 Firebase Authentication
- **Email/Password** sign-in (admin panel, delivery app)
- **Google Sign-In** (client app)
- **Custom JWT** (WhatsApp OTP auth via backend)
- **Firebase Auth token** used for Firestore security rules

### 2.3 Firebase Storage
- Product images (thumbnails + galleries)
- Category images
- Brand images
- Banner images
- User profile pictures
- Review media (photos)
- General media management (`Images` collection)

### 2.4 Firebase Cloud Functions (Gen 2)
- Express.js API deployed as single Cloud Function (`exports.api`)
- Routes: auth, user, admin, account, orders, favorites, reviews, delivery, coupons, webhooks, cart
- Scheduled jobs: cleanup, delivery metrics

### 2.5 Firebase Cloud Messaging (FCM)
- Push notifications to users
- Order status updates
- Delivery assignment notifications
- `deviceToken` stored per user

---

## 3. FIRESTORE COLLECTIONS → SUPABASE TABLES MAPPING

### 3.1 Core Ecommerce Tables (NEW — to be added to tenant schema)

Each table below must be created in the HSA `template` schema so it's cloned to every new tenant.

#### `ecom_products`
```sql
CREATE TABLE template.ecom_products (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  lower_title text NOT NULL,  -- for case-insensitive search
  sku text,
  description text,
  price numeric(12,2) NOT NULL DEFAULT 0,
  sale_price numeric(12,2),
  thumbnail text NOT NULL DEFAULT '',
  images text[] DEFAULT '{}',
  product_type text NOT NULL DEFAULT 'simple' CHECK (product_type IN ('simple', 'digital', 'variable')),
  
  -- Inventory
  stock integer NOT NULL DEFAULT 0,
  is_out_of_stock boolean DEFAULT false,
  sold_quantity integer DEFAULT 0,
  
  -- Relations (IDs)
  brand_id uuid REFERENCES template.ecom_brands(id) ON DELETE SET NULL,
  unit_id uuid REFERENCES template.ecom_units(id) ON DELETE SET NULL,
  tags text[] DEFAULT '{}',
  category_ids uuid[] DEFAULT '{}',
  
  -- Attributes & Variations (JSONB for flexibility)
  attributes jsonb DEFAULT '[]',   -- [{name, values[]}]
  variations jsonb DEFAULT '[]',   -- [{id, sku, image, price, salePrice, stock, soldQuantity, attributeValues{}}]
  
  -- Status & Visibility
  is_recommended boolean DEFAULT false,
  is_featured boolean DEFAULT false,
  is_active boolean DEFAULT true,
  is_draft boolean DEFAULT false,
  is_deleted boolean DEFAULT false,
  
  -- Sale Dates
  on_sale boolean DEFAULT false,
  sale_start_date timestamptz,
  sale_end_date timestamptz,
  
  -- Stats
  views integer DEFAULT 0,
  likes integer DEFAULT 0,
  rating numeric(3,2) DEFAULT 0,
  rating_count integer DEFAULT 0,
  reviews_count integer DEFAULT 0,
  five_star_count integer DEFAULT 0,
  four_star_count integer DEFAULT 0,
  three_star_count integer DEFAULT 0,
  two_star_count integer DEFAULT 0,
  one_star_count integer DEFAULT 0,
  
  -- Multi-Branch
  branch_ids uuid[] DEFAULT '{}',
  branch_specific_info jsonb DEFAULT '{}',  -- {branchId: {stock, branchPrice, branchSalePrice, isAvailable, ...}}
  default_branch uuid,
  is_branch_specific boolean DEFAULT false,
  
  -- Audit
  created_by uuid,
  created_at timestamptz DEFAULT now(),
  updated_by uuid,
  updated_at timestamptz DEFAULT now()
);
```

#### `ecom_categories`
```sql
CREATE TABLE template.ecom_categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  image_url text DEFAULT '',
  parent_id uuid REFERENCES template.ecom_categories(id) ON DELETE SET NULL,
  is_active boolean DEFAULT true,
  is_featured boolean DEFAULT false,
  priority integer DEFAULT 1,
  number_of_products integer DEFAULT 0,
  view_count integer DEFAULT 0,
  
  -- Multi-Branch
  available_branches uuid[] DEFAULT NULL,
  branch_priority jsonb DEFAULT NULL,  -- {branchId: priorityInt}
  is_branch_specific boolean DEFAULT NULL,
  
  -- Audit
  created_by uuid,
  created_at timestamptz DEFAULT now(),
  updated_by uuid,
  updated_at timestamptz DEFAULT now()
);
```

#### `ecom_brands`
```sql
CREATE TABLE template.ecom_brands (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  image_url text DEFAULT '',
  is_featured boolean DEFAULT false,
  is_active boolean DEFAULT true,
  products_count integer DEFAULT 0,
  view_count integer DEFAULT 0,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);
```

#### `ecom_brand_categories` (junction table)
```sql
CREATE TABLE template.ecom_brand_categories (
  brand_id uuid REFERENCES template.ecom_brands(id) ON DELETE CASCADE,
  category_id uuid REFERENCES template.ecom_categories(id) ON DELETE CASCADE,
  PRIMARY KEY (brand_id, category_id)
);
```

#### `ecom_product_categories` (junction table)
```sql
CREATE TABLE template.ecom_product_categories (
  product_id uuid REFERENCES template.ecom_products(id) ON DELETE CASCADE,
  category_id uuid REFERENCES template.ecom_categories(id) ON DELETE CASCADE,
  PRIMARY KEY (product_id, category_id)
);
```

#### `ecom_attributes`
```sql
CREATE TABLE template.ecom_attributes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  attribute_values text[] DEFAULT '{}',
  is_active boolean DEFAULT true,
  is_searchable boolean DEFAULT true,
  is_filterable boolean DEFAULT true,
  is_color_attribute boolean DEFAULT false,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);
```

#### `ecom_units`
```sql
CREATE TABLE template.ecom_units (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  unit_name text NOT NULL,
  abbreviation text NOT NULL,
  unit_type text NOT NULL DEFAULT 'unitLess',
  conversion_factor numeric(12,4) DEFAULT 1,
  is_base_unit boolean DEFAULT false,
  is_active boolean DEFAULT true,
  search_keywords text[],
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);
```

#### `ecom_banners`
```sql
CREATE TABLE template.ecom_banners (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  image_url text NOT NULL,
  title text DEFAULT '',
  description text DEFAULT '',
  target_type text DEFAULT 'homeScreen',
  target_id text,
  target_title text,
  custom_url text,
  is_active boolean DEFAULT true,
  is_featured boolean DEFAULT false,
  start_date timestamptz,
  end_date timestamptz,
  views integer DEFAULT 0,
  clicks integer DEFAULT 0,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);
```

#### `ecom_branches`
```sql
CREATE TABLE template.ecom_branches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  code text NOT NULL UNIQUE,
  description text DEFAULT '',
  
  -- Location
  address text DEFAULT '',
  city text DEFAULT '',
  state text DEFAULT '',
  country text DEFAULT '',
  postal_code text DEFAULT '',
  latitude numeric(10,7) DEFAULT 0,
  longitude numeric(10,7) DEFAULT 0,
  
  -- Contact
  phone text DEFAULT '',
  email text DEFAULT '',
  manager_name text DEFAULT '',
  manager_id uuid,
  
  -- Business
  timezone text DEFAULT 'UTC',
  operating_hours jsonb DEFAULT '{}',
  supported_payment_methods text[] DEFAULT '{}',
  supported_shipping_methods text[] DEFAULT '{}',
  
  -- Settings
  is_active boolean DEFAULT true,
  is_main_branch boolean DEFAULT false,
  allow_online_orders boolean DEFAULT true,
  allow_pickup boolean DEFAULT true,
  allow_delivery boolean DEFAULT true,
  
  -- Delivery
  delivery_radius numeric(8,2) DEFAULT 10,
  minimum_order_amount numeric(12,2) DEFAULT 0,
  delivery_fee numeric(12,2) DEFAULT 0,
  free_delivery_threshold numeric(12,2) DEFAULT 0,
  
  -- Audit
  created_by uuid,
  created_at timestamptz DEFAULT now(),
  updated_by uuid,
  updated_at timestamptz DEFAULT now()
);
```

#### `ecom_coupons`
```sql
CREATE TABLE template.ecom_coupons (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text NOT NULL UNIQUE,
  description text DEFAULT '',
  discount_type text DEFAULT 'percentage' CHECK (discount_type IN ('percentage', 'flat')),
  discount_value numeric(12,2) NOT NULL,
  start_date timestamptz,
  end_date timestamptz,
  usage_limit integer DEFAULT -1,
  usage_count integer DEFAULT 0,
  is_active boolean DEFAULT true,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);
```

#### `ecom_orders`
```sql
CREATE TABLE template.ecom_orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_number text NOT NULL,  -- human-readable order ID
  user_id uuid NOT NULL,
  user_name text DEFAULT '',
  user_email text DEFAULT '',
  user_device_token text DEFAULT '',
  
  -- Line items stored as JSONB array
  products jsonb NOT NULL DEFAULT '[]',  -- [{productId, title, price, salePrice, image, quantity, variationId, selectedVariation, unitId, unitName, branchId, ...}]
  
  -- Pricing
  sub_total numeric(12,2) NOT NULL DEFAULT 0,
  shipping_amount numeric(12,2) DEFAULT 0,
  tax_rate numeric(5,4) DEFAULT 0,
  tax_amount numeric(12,2) DEFAULT 0,
  coupon jsonb,  -- snapshot of coupon used
  coupon_discount_amount numeric(12,2) DEFAULT 0,
  points_used integer DEFAULT 0,
  points_discount_amount numeric(12,2) DEFAULT 0,
  total_discount_amount numeric(12,2) DEFAULT 0,
  total_amount numeric(12,2) NOT NULL DEFAULT 0,
  
  -- Status
  order_status text DEFAULT 'pending',
  payment_status text DEFAULT 'unpaid',
  order_date timestamptz DEFAULT now(),
  shipping_date timestamptz,
  
  -- Addresses (JSONB snapshots)
  shipping_address jsonb NOT NULL DEFAULT '{}',
  billing_address jsonb,
  billing_address_same_as_shipping boolean DEFAULT true,
  
  -- Shipping
  shipping_info jsonb DEFAULT '{}',  -- {carrier, trackingNumber, shippingStatus, shippingMethod, estimatedDelivery, deliveredAt}
  activities jsonb DEFAULT '[]',     -- [{status, timestamp, note, changedBy}]
  
  -- Payment
  payment_method_type text DEFAULT 'cash',
  payment_method text DEFAULT '',
  payment_intent_id text,
  payment_method_id text,
  amount_captured numeric(12,2) DEFAULT 0,
  currency text DEFAULT 'usd',
  last_payment_error text,
  payment_error_code text,
  
  -- Multi-Branch
  branch_id uuid REFERENCES template.ecom_branches(id) ON DELETE SET NULL,
  branch_name text,
  fulfillment_type text DEFAULT 'delivery' CHECK (fulfillment_type IN ('delivery', 'pickup')),
  pickup_branch_id uuid,
  pickup_branch_name text,
  pickup_scheduled_time timestamptz,
  
  -- Delivery Assignment
  is_assigned boolean DEFAULT false,
  assigned_delivery_boy_id uuid,
  assigned_delivery_boy_name text,
  assigned_at timestamptz,
  assignment_id uuid,
  delivery_instructions text,
  
  -- Meta
  item_count integer DEFAULT 0,
  admin_note text DEFAULT '',
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);
```

#### `ecom_reviews`
```sql
CREATE TABLE template.ecom_reviews (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id uuid NOT NULL REFERENCES template.ecom_products(id) ON DELETE CASCADE,
  product_name text DEFAULT '',
  product_image text DEFAULT '',
  user_id uuid NOT NULL,
  user_name text NOT NULL,
  user_profile_image text,
  rating numeric(2,1) NOT NULL CHECK (rating >= 0 AND rating <= 5),
  review_text text DEFAULT '',
  media_urls text[] DEFAULT '{}',
  is_approved boolean DEFAULT true,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);
```

#### `ecom_favorites`
```sql
CREATE TABLE template.ecom_favorites (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  product_ids uuid[] DEFAULT '{}',
  updated_at timestamptz DEFAULT now(),
  UNIQUE(user_id)
);
```

#### `ecom_user_addresses`
```sql
CREATE TABLE template.ecom_user_addresses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  name text NOT NULL,
  phone_number text DEFAULT '',
  street text DEFAULT '',
  city text DEFAULT '',
  state text DEFAULT '',
  postal_code text DEFAULT '',
  country text DEFAULT '',
  is_selected boolean DEFAULT false,
  created_at timestamptz DEFAULT now()
);
```

#### `ecom_settings`
```sql
CREATE TABLE template.ecom_settings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tax_rate numeric(5,4) DEFAULT 0,
  shipping_cost numeric(12,2) DEFAULT 0,
  free_shipping_threshold numeric(12,2) DEFAULT 0,
  app_name text DEFAULT '',
  app_logo text DEFAULT '',
  
  -- Points system
  points_per_purchase numeric(8,2) DEFAULT 0,
  points_per_review numeric(8,2) DEFAULT 0,
  points_per_rating numeric(8,2) DEFAULT 0,
  points_to_dollar_conversion numeric(8,2) DEFAULT 100,
  is_tax_shipping_enabled boolean DEFAULT true,
  is_point_base_enabled boolean DEFAULT true,
  
  -- Currency
  currency_symbol text DEFAULT '$',
  currency_code text DEFAULT 'USD',
  currency_name text DEFAULT 'US Dollar'
);
```

#### `ecom_chats`
```sql
CREATE TABLE template.ecom_chats (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  participants jsonb DEFAULT '[]',
  participant_ids uuid[] DEFAULT '{}',
  last_message text DEFAULT '',
  last_message_type text DEFAULT 'text',
  last_message_time timestamptz DEFAULT now(),
  last_message_status text DEFAULT 'failed',
  is_group_chat boolean DEFAULT false,
  last_message_sender_id uuid,
  chat_type text DEFAULT 'support',
  reference_id text DEFAULT '',
  created_at timestamptz DEFAULT now()
);
```

#### `ecom_chat_messages`
```sql
CREATE TABLE template.ecom_chat_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  chat_id uuid NOT NULL REFERENCES template.ecom_chats(id) ON DELETE CASCADE,
  sender_id uuid NOT NULL,
  message_type text DEFAULT 'text',
  content text DEFAULT '',
  media_url text,
  status text DEFAULT 'sent',
  created_at timestamptz DEFAULT now()
);
```

#### `ecom_notifications`
```sql
CREATE TABLE template.ecom_notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid,
  target_users uuid[] DEFAULT '{}',
  title text NOT NULL,
  body text DEFAULT '',
  data jsonb DEFAULT '{}',
  is_read boolean DEFAULT false,
  read_at timestamptz,
  created_at timestamptz DEFAULT now()
);
```

### 3.2 Delivery Module Tables

#### `ecom_delivery_profiles`
```sql
CREATE TABLE template.ecom_delivery_profiles (
  id uuid PRIMARY KEY,  -- same as user ID
  is_available boolean DEFAULT false,
  is_online boolean DEFAULT false,
  current_location jsonb,  -- {latitude, longitude, heading, speed, accuracy, timestamp}
  active_assignments integer DEFAULT 0,
  completed_orders integer DEFAULT 0,
  total_deliveries integer DEFAULT 0,
  cancelled_deliveries integer DEFAULT 0,
  current_month_earnings numeric(12,2) DEFAULT 0,
  total_earnings numeric(12,2) DEFAULT 0,
  average_rating numeric(3,2) DEFAULT 0,
  total_ratings integer DEFAULT 0,
  completion_rate numeric(5,2) DEFAULT 0,
  ratings jsonb DEFAULT '{}',
  bio text DEFAULT '',
  profile_image_url text DEFAULT '',
  languages text[] DEFAULT '{}',
  working_hours jsonb DEFAULT '{}',
  working_days text[] DEFAULT '{}',
  working_areas text[] DEFAULT '{}',
  vehicle_type text,
  vehicle_plate text,
  last_active_at timestamptz,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);
```

#### `ecom_delivery_assignments`
```sql
CREATE TABLE template.ecom_delivery_assignments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES template.ecom_orders(id),
  delivery_boy_id uuid NOT NULL,
  status text DEFAULT 'pending',
  accepted_at timestamptz,
  rejected_at timestamptz,
  picked_up_at timestamptz,
  delivered_at timestamptz,
  status_history jsonb DEFAULT '[]',
  customer_info jsonb DEFAULT '{}',
  delivery_proof jsonb,
  earnings numeric(12,2) DEFAULT 0,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);
```

### 3.3 Analytics & Stats Tables

#### `ecom_stats_orders`
```sql
CREATE TABLE template.ecom_stats_orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  period text NOT NULL,  -- 'daily', 'weekly', 'monthly'
  date date NOT NULL,
  total_orders integer DEFAULT 0,
  total_revenue numeric(12,2) DEFAULT 0,
  average_order_value numeric(12,2) DEFAULT 0,
  data jsonb DEFAULT '{}',
  created_at timestamptz DEFAULT now()
);
```

#### `ecom_search_analytics`
```sql
CREATE TABLE template.ecom_search_analytics (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  search_term text NOT NULL,
  search_count integer DEFAULT 1,
  results_count integer DEFAULT 0,
  last_searched_at timestamptz DEFAULT now(),
  UNIQUE(search_term)
);
```

#### `ecom_product_analytics`
```sql
CREATE TABLE template.ecom_product_analytics (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id uuid NOT NULL REFERENCES template.ecom_products(id) ON DELETE CASCADE,
  views integer DEFAULT 0,
  cart_additions integer DEFAULT 0,
  purchases integer DEFAULT 0,
  data jsonb DEFAULT '{}',
  updated_at timestamptz DEFAULT now(),
  UNIQUE(product_id)
);
```

---

## 4. SUPABASE SCHEMA DESIGN (PER-TENANT)

### 4.1 How It Integrates with HSA

HSA uses **schema-based tenant isolation**:
- `public` schema = shared platform tables (tenants, subscriptions, etc.)
- `template` schema = base tables cloned to each tenant
- `tenant_xxx` schema = per-tenant isolated data

**The ecommerce tables above must be added to the `template` schema** so every new tenant automatically gets them via `clone_schema('template', 'tenant_xxx')`.

### 4.2 Ecommerce Users → Tenant Users

The existing HSA tenant schema likely already has a `users` table for the SaaS platform. The ecommerce app users should:
- **Option A (Recommended):** Extend the existing tenant `users` table with ecommerce-specific columns (points, order_count, device_token, verification_status, auth_provider, etc.)
- **Option B:** Create a separate `ecom_users` table linked to the tenant users table via FK

**Recommendation: Option A** — Add ecommerce fields to existing users table to avoid data duplication and simplify auth.

Additional ecommerce user fields needed:
```sql
ALTER TABLE template.users ADD COLUMN IF NOT EXISTS points integer DEFAULT 0;
ALTER TABLE template.users ADD COLUMN IF NOT EXISTS order_count integer DEFAULT 0;
ALTER TABLE template.users ADD COLUMN IF NOT EXISTS device_token text DEFAULT '';
ALTER TABLE template.users ADD COLUMN IF NOT EXISTS pin text DEFAULT '';
ALTER TABLE template.users ADD COLUMN IF NOT EXISTS verification_status text DEFAULT 'pending';
ALTER TABLE template.users ADD COLUMN IF NOT EXISTS auth_provider text;
ALTER TABLE template.users ADD COLUMN IF NOT EXISTS phone_verified boolean DEFAULT false;
ALTER TABLE template.users ADD COLUMN IF NOT EXISTS phone_verified_at timestamptz;
ALTER TABLE template.users ADD COLUMN IF NOT EXISTS two_factor_enabled boolean DEFAULT false;
ALTER TABLE template.users ADD COLUMN IF NOT EXISTS failed_login_attempts integer DEFAULT 0;
ALTER TABLE template.users ADD COLUMN IF NOT EXISTS locked_until timestamptz;
ALTER TABLE template.users ADD COLUMN IF NOT EXISTS reviewed_products uuid[] DEFAULT '{}';
```

### 4.3 Row-Level Security (RLS) Policies

Each ecommerce table needs RLS policies:

```sql
-- Products: public read, admin write
ALTER TABLE template.ecom_products ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Public can read active products" ON template.ecom_products FOR SELECT USING (is_active = true AND is_deleted = false);
CREATE POLICY "Admins can manage products" ON template.ecom_products FOR ALL USING (/* admin check */);

-- Orders: owner read, admin all
ALTER TABLE template.ecom_orders ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users can read own orders" ON template.ecom_orders FOR SELECT USING (user_id = auth.uid());
CREATE POLICY "Admins can manage orders" ON template.ecom_orders FOR ALL USING (/* admin check */);

-- Similar patterns for all tables...
```

### 4.4 Indexes

```sql
-- Products
CREATE INDEX idx_ecom_products_brand ON template.ecom_products(brand_id);
CREATE INDEX idx_ecom_products_active ON template.ecom_products(is_active) WHERE is_active = true;
CREATE INDEX idx_ecom_products_featured ON template.ecom_products(is_featured) WHERE is_featured = true;
CREATE INDEX idx_ecom_products_branch_ids ON template.ecom_products USING GIN(branch_ids);
CREATE INDEX idx_ecom_products_category_ids ON template.ecom_products USING GIN(category_ids);
CREATE INDEX idx_ecom_products_lower_title ON template.ecom_products(lower_title);
CREATE INDEX idx_ecom_products_created_at ON template.ecom_products(created_at DESC);

-- Orders
CREATE INDEX idx_ecom_orders_user ON template.ecom_orders(user_id);
CREATE INDEX idx_ecom_orders_status ON template.ecom_orders(order_status);
CREATE INDEX idx_ecom_orders_branch ON template.ecom_orders(branch_id);
CREATE INDEX idx_ecom_orders_created_at ON template.ecom_orders(created_at DESC);

-- Reviews
CREATE INDEX idx_ecom_reviews_product ON template.ecom_reviews(product_id);
CREATE INDEX idx_ecom_reviews_user ON template.ecom_reviews(user_id);

-- Categories
CREATE INDEX idx_ecom_categories_parent ON template.ecom_categories(parent_id);
CREATE INDEX idx_ecom_categories_active ON template.ecom_categories(is_active);

-- User addresses
CREATE INDEX idx_ecom_user_addresses_user ON template.ecom_user_addresses(user_id);

-- Delivery
CREATE INDEX idx_ecom_delivery_assignments_order ON template.ecom_delivery_assignments(order_id);
CREATE INDEX idx_ecom_delivery_assignments_boy ON template.ecom_delivery_assignments(delivery_boy_id);
```

---

## 5. API LAYER MIGRATION (Server → HSA Next.js API)

### 5.1 Current Server Routes → New HSA API Routes

All server routes from `es_ecommerce_server` must be recreated as Next.js API routes in `HSA/apps/admin/app/api/ecommerce/`.

| Current Route (es_ecommerce_server) | New HSA Route                                | Priority |
|-------------------------------------|----------------------------------------------|----------|
| `POST /api/auth/register`           | `POST /api/ecommerce/auth/register`          | P0       |
| `POST /api/auth/login`              | `POST /api/ecommerce/auth/login`             | P0       |
| `POST /api/auth/refresh`            | `POST /api/ecommerce/auth/refresh`           | P0       |
| `POST /api/auth/send-otp`           | `POST /api/ecommerce/auth/send-otp`          | P0       |
| `POST /api/auth/verify-otp`         | `POST /api/ecommerce/auth/verify-otp`        | P0       |
| `GET /api/user/profile`             | `GET /api/ecommerce/user/profile`            | P0       |
| `PUT /api/user/profile`             | `PUT /api/ecommerce/user/profile`            | P0       |
| `GET /api/user/addresses`           | `GET /api/ecommerce/user/addresses`          | P0       |
| `POST /api/user/addresses`          | `POST /api/ecommerce/user/addresses`         | P0       |
| `PUT /api/user/addresses/:id`       | `PUT /api/ecommerce/user/addresses/[id]`     | P0       |
| `DELETE /api/user/addresses/:id`    | `DELETE /api/ecommerce/user/addresses/[id]`  | P0       |
| `POST /api/orders`                  | `POST /api/ecommerce/orders`                 | P0       |
| `GET /api/orders/:id`               | `GET /api/ecommerce/orders/[id]`             | P0       |
| `PUT /api/orders/:id`               | `PUT /api/ecommerce/orders/[id]`             | P0       |
| `GET /api/favorites`                | `GET /api/ecommerce/favorites`               | P1       |
| `POST /api/favorites`               | `POST /api/ecommerce/favorites`              | P1       |
| `DELETE /api/favorites/:productId`  | `DELETE /api/ecommerce/favorites/[productId]`| P1       |
| `POST /api/reviews`                 | `POST /api/ecommerce/reviews`                | P1       |
| `GET /api/reviews/product/:id`      | `GET /api/ecommerce/reviews/product/[id]`    | P1       |
| `GET /api/coupons/validate`         | `GET /api/ecommerce/coupons/validate`        | P1       |
| `GET /api/delivery/*`               | `GET /api/ecommerce/delivery/*`              | P2       |
| `POST /api/webhooks/*`              | `POST /api/ecommerce/webhooks/*`             | P2       |
| `POST /api/cart/*`                  | `POST /api/ecommerce/cart/*`                 | P2       |

### 5.2 HSA API Route Structure

Each route must be **tenant-aware** — it must:
1. Extract tenant context from the request (via subdomain, header, or JWT claim)
2. Set the Supabase search_path to the tenant schema
3. Execute queries against the tenant-specific tables

```typescript
// Example: HSA/apps/admin/app/api/ecommerce/products/route.ts
import { createSupabaseRouteHandlerClient } from '@/lib/supabase'
import { getTenantContext } from '@/lib/context/schema-context-manager'

export async function GET(request: Request) {
  const tenant = await getTenantContext(request)
  const supabase = createSupabaseRouteHandlerClient()
  
  // Set tenant schema
  await supabase.rpc('set_tenant_context', { tenant_schema_name: tenant.schemaName })
  
  const { data: products } = await supabase
    .from('ecom_products')
    .select('*')
    .eq('is_active', true)
    .order('created_at', { ascending: false })
  
  return Response.json({ products })
}
```

### 5.3 RPC Functions for Complex Operations

For operations that need atomicity or complex logic:

```sql
-- Create order with stock validation
CREATE OR REPLACE FUNCTION template.create_ecom_order(order_data jsonb)
RETURNS jsonb AS $$ ... $$;

-- Apply coupon with validation
CREATE OR REPLACE FUNCTION template.validate_ecom_coupon(coupon_code text, order_total numeric)
RETURNS jsonb AS $$ ... $$;

-- Update product rating after review
CREATE OR REPLACE FUNCTION template.update_product_rating()
RETURNS TRIGGER AS $$ ... $$;
```

---

## 6. AUTHENTICATION MIGRATION

### 6.1 Current Auth Flow
- **Firebase Auth** for admin panel & delivery app (email/password, Google)
- **Custom JWT** for client app (WhatsApp OTP via backend)
- Both types use Bearer tokens for API calls

### 6.2 Target Auth Flow
- **Supabase Auth (GoTrue)** replaces Firebase Auth
- Supabase supports: email/password, Google OAuth, phone OTP
- Tenant-scoped authentication

### 6.3 Changes Required

| Component | Current | Target |
|-----------|---------|--------|
| Client SDK | `firebase_auth` | `supabase_flutter` |
| Token Type | Firebase ID Token / Custom JWT | Supabase JWT |
| Google Sign-In | Firebase Google Provider | Supabase Google OAuth |
| Phone Auth | Custom WhatsApp OTP | Supabase Phone OTP (Twilio) or custom edge function |
| Token Storage | Firebase SDK handles | `supabase_flutter` handles |
| Token Refresh | Firebase SDK / custom refresh endpoint | Supabase auto-refresh |
| User Creation | Firebase createUser + Firestore doc | Supabase auth.signUp + DB trigger |
| Password Reset | Firebase sendPasswordResetEmail | Supabase resetPasswordForEmail |

### 6.4 WhatsApp OTP Decision

Supabase doesn't natively support WhatsApp OTP. Options:
- **Option A:** Use Supabase phone OTP (SMS via Twilio) instead of WhatsApp
- **Option B:** Keep custom WhatsApp OTP flow via HSA Edge Function + custom JWT
- **Option C:** Use Supabase custom auth hook to integrate WhatsApp provider

**Recommendation:** Start with Option A (SMS OTP) for MVP, add WhatsApp as Option B later.

---

## 7. STORAGE MIGRATION

### 7.1 Current: Firebase Storage
- Images stored in Firebase Storage buckets
- URLs reference `firebasestorage.googleapis.com`
- Upload via `firebase_storage` Flutter SDK

### 7.2 Target: Supabase Storage
- Create per-tenant storage buckets or use path-based isolation

```
storage/
  ecommerce/
    {tenant_id}/
      products/
      categories/
      brands/
      banners/
      users/
      reviews/
```

### 7.3 Changes Required
- Replace `TFirebaseStorageService` with `SupabaseStorageService`
- Update all image upload/download logic
- Existing Firebase Storage URLs continue to work (no data migration needed for existing images)
- New uploads go to Supabase Storage
- Consider CDN integration for performance

---

## 8. REAL-TIME & NOTIFICATIONS MIGRATION

### 8.1 Firestore Real-time Listeners → Supabase Realtime

| Feature | Current (Firestore) | Target (Supabase) |
|---------|--------------------|--------------------|
| Order status updates | `onSnapshot` listener | Supabase Realtime `postgres_changes` |
| Chat messages | `onSnapshot` on Chats collection | Supabase Realtime on `ecom_chat_messages` |
| Delivery tracking | `onSnapshot` on DeliveryAssignments | Supabase Realtime on `ecom_delivery_assignments` |
| Product updates | `onSnapshot` (limited use) | Supabase Realtime (optional) |

### 8.2 Push Notifications (FCM → Supabase Edge Functions)

FCM can still be used alongside Supabase:
- Store `device_token` in user profile
- Trigger notifications via Supabase Edge Functions or database triggers
- Use `firebase_messaging` Flutter package (FCM) — this is independent of Firebase backend

**FCM does NOT require Firebase as your database.** You can keep FCM for push notifications while using Supabase for everything else.

---

## 9. FLUTTER CLIENT CHANGES

### 9.1 Package Changes

**Remove:**
- `cloud_firestore`
- `firebase_auth`
- `firebase_storage`
- `firebase_core`

**Add:**
- `supabase_flutter`

**Keep:**
- `firebase_messaging` (for FCM push notifications)
- `dio` (HTTP client for API calls)
- `get` (state management)

### 9.2 Files to Modify (Systematic)

#### A. Configuration & Initialization
| File | Change |
|------|--------|
| `lib/main.dart` | Replace Firebase.initializeApp → Supabase.initialize |
| `lib/firebase_options.dart` | DELETE (no longer needed) |
| `lib/core/initialization/*` | Update initialization sequence |
| `pubspec.yaml` | Update dependencies |
| `.env` | Add Supabase URL + anon key + tenant config |

#### B. Data Layer — Models (17 files)
Every model with `fromDocSnapshot` / `fromQuerySnapshot` / `Timestamp` needs updating:

| Model File | Changes |
|------------|---------|
| `features/shop/models/product_model.dart` | Remove `cloud_firestore` import, remove `fromDocSnapshot`/`fromQuerySnapshot`, update `_parseDate` to handle ISO strings only |
| `features/shop/models/order_model.dart` | Same pattern |
| `features/shop/models/category_model.dart` | Same pattern |
| `features/shop/models/brand_model.dart` | Same pattern |
| `features/shop/models/banner_model.dart` | Same pattern |
| `features/shop/models/coupon_model.dart` | Same pattern |
| `features/shop/models/branch_model.dart` | Same pattern |
| `features/shop/models/unit_model.dart` | Same pattern |
| `features/shop/models/attribute_model.dart` | Same pattern |
| `features/shop/models/product_review_model.dart` | Same pattern |
| `features/personalization/models/user_model.dart` | Same + remove Firebase Auth references |
| `features/personalization/models/address_model.dart` | Same pattern |
| `features/personalization/models/setting_model.dart` | Same pattern |
| `features/chat/models/chat_model.dart` | Same pattern |
| `features/chat/models/message_model.dart` | Same pattern |
| `features/delivery/models/delivery_assignment_model.dart` | Same pattern |
| `features/delivery/models/delivery_profile_model.dart` | Same pattern |

**Key pattern:** Replace `Timestamp` → standard `DateTime` parsing; remove Firestore-specific factory methods; keep `fromJson`/`toJson` (rename fields from camelCase to snake_case to match Postgres convention OR use a mapping layer).

#### C. Data Layer — Repositories (19 files)
Every repository needs full rewrite from Firestore → Supabase/API:

| Repository | Strategy |
|------------|----------|
| `repositories/product/product_repository.dart` | Replace Firestore queries → Supabase client OR API calls |
| `repositories/categories/category_repository.dart` | Replace Firestore → Supabase client |
| `repositories/brands/brand_repository.dart` | Replace Firestore → Supabase client |
| `repositories/banners/banner_repository.dart` | Replace Firestore → Supabase client |
| `repositories/order/order_repository.dart` | Already uses API service (partial). Full migration to HSA API |
| `repositories/user/user_repository.dart` | Replace Firestore → API calls |
| `repositories/address/` | Replace Firestore → API calls |
| `repositories/coupon/coupons_repository.dart` | Replace Firestore → Supabase/API |
| `repositories/reviews/` | Replace Firestore → API calls |
| `repositories/chat/chat_repository.dart` | Replace Firestore → Supabase client |
| `repositories/attributes/` | Replace Firestore → Supabase client |
| `repositories/branch/` | Replace Firestore → Supabase client |
| `repositories/units/` | Replace Firestore → Supabase client |
| `repositories/settings/` | Replace Firestore → Supabase client |
| `repositories/stats/` | Replace Firestore → Supabase client |
| `repositories/media/` | Replace Firebase Storage → Supabase Storage |
| `repositories/authentication/*` | Full rewrite for Supabase Auth |
| `data/services/api_service.dart` | Update base URL to HSA API; update token logic |
| `data/services/cloud_storage/` | Replace Firebase Storage → Supabase Storage |

#### D. Data Layer — Services
| Service | Change |
|---------|--------|
| `api_service.dart` | Update base URL to HSA tenant API endpoint; use Supabase JWT |
| `cloud_storage/firebase_storage_service.dart` | Rewrite → `supabase_storage_service.dart` |
| `backend_health_service.dart` | Update health check endpoint |

#### E. Controllers (minimal changes)
Controllers mostly call repositories — if repositories are updated, controllers need minimal changes. Main updates:
- Authentication controllers: use Supabase Auth instead of Firebase Auth
- Any controller with direct Firestore references

#### F. Multi-Tenant Configuration
Add tenant context to the Flutter app:
```dart
class TenantConfig {
  final String tenantId;
  final String schemaName;
  final String apiBaseUrl;  // e.g., https://tenant-subdomain.hsa-domain.com/api/ecommerce
  final String supabaseUrl;
  final String supabaseAnonKey;
}
```

### 9.3 Supabase Client Setup in Flutter

```dart
// Replace Firebase initialization
await Supabase.initialize(
  url: tenantConfig.supabaseUrl,
  anonKey: tenantConfig.supabaseAnonKey,
  headers: {
    'x-tenant-id': tenantConfig.tenantId,
    'x-schema-name': tenantConfig.schemaName,
  },
);
```

---

## 10. MIGRATION PHASES & EXECUTION PLAN

### Phase 0: Preparation (1 week)
- [ ] Create new branch `feature/supabase-migration` from es_ecommerce_client
- [ ] Document all current Firebase collection schemas with sample data
- [ ] Set up Supabase project (or use existing HSA Supabase)
- [ ] Review and finalize this analysis document

### Phase 1: Database Schema (1-2 weeks)
- [ ] Create Supabase migration SQL for all ecom_* tables in template schema
- [ ] Add ecommerce columns to existing template.users table
- [ ] Create all indexes
- [ ] Create all RLS policies
- [ ] Create RPC functions for complex operations
- [ ] Create triggers (e.g., update_product_rating on review insert)
- [ ] Test schema cloning works with `clone_schema`
- [ ] Verify tenant provisioning includes ecommerce tables

### Phase 2: HSA API Layer (2-3 weeks)
- [ ] Create `/api/ecommerce/` route structure in HSA
- [ ] Implement tenant-aware middleware
- [ ] Port auth endpoints (register, login, OTP, refresh, logout)
- [ ] Port user endpoints (profile, addresses)
- [ ] Port order endpoints (create, read, update, list)
- [ ] Port favorites endpoints
- [ ] Port review endpoints
- [ ] Port coupon validation endpoint
- [ ] Port delivery endpoints
- [ ] Add API tests

### Phase 3: Flutter Client — Core Migration (2-3 weeks)
- [ ] Update pubspec.yaml (add supabase_flutter, remove firebase packages except messaging)
- [ ] Create SupabaseService singleton
- [ ] Create TenantConfig model and initialization
- [ ] Rewrite authentication repositories for Supabase Auth
- [ ] Update all models (remove Firestore-specific code)
- [ ] Rewrite product repository (Supabase client for reads)
- [ ] Rewrite category, brand, banner, attribute, unit repositories
- [ ] Update order repository to use HSA API
- [ ] Rewrite user & address repositories
- [ ] Rewrite favorites & reviews repositories
- [ ] Rewrite settings repository

### Phase 4: Flutter Client — Supporting Features (1-2 weeks)
- [ ] Rewrite storage service for Supabase Storage
- [ ] Update chat repository for Supabase Realtime
- [ ] Update delivery module repositories
- [ ] Implement Supabase Realtime listeners (orders, chat, delivery)
- [ ] Update search functionality
- [ ] Update push notification flow (keep FCM, update token management)
- [ ] Update API service base URL and auth headers

### Phase 5: Testing & QA (1-2 weeks)
- [ ] End-to-end testing of all user flows
- [ ] Test multi-tenant isolation (data from tenant A not visible to tenant B)
- [ ] Performance testing (Supabase query performance vs Firestore)
- [ ] Test offline behavior
- [ ] Test auth flows (register, login, OTP, token refresh, logout)
- [ ] Test order flow (browse → cart → checkout → payment → status tracking)
- [ ] Test delivery assignment flow
- [ ] Test admin panel compatibility

### Phase 6: Data Migration (if needed) (1 week)
- [ ] Script to export existing Firebase data
- [ ] Script to import into Supabase tenant schema
- [ ] Validate migrated data integrity
- [ ] Handle Firebase Storage URL references in migrated data

---

## 11. RISK ASSESSMENT & MITIGATIONS

| Risk | Severity | Mitigation |
|------|----------|------------|
| **Data loss during migration** | HIGH | Keep Firebase running in parallel during migration; validate data integrity |
| **Firestore query patterns don't map to SQL** | MEDIUM | Use JSONB columns for nested/flexible data (attributes, variations, branch_specific_info) |
| **Performance regression** | MEDIUM | Add proper indexes; use Supabase connection pooling; benchmark critical queries |
| **WhatsApp OTP breaks** | MEDIUM | Keep custom auth as Edge Function; fallback to SMS OTP |
| **Tenant isolation breach** | HIGH | Thorough RLS testing; schema-level isolation; security audit |
| **Real-time feature regression** | LOW | Supabase Realtime is mature; test thoroughly |
| **FCM still works without Firebase backend** | LOW | FCM is independent; only needs google-services.json |
| **Breaking changes in admin panel** | MEDIUM | Admin panel (HSA) needs new ecommerce management screens |
| **Schema cloning performance** | LOW | Test clone_schema with all ecom_* tables |
| **Field naming convention mismatch** | LOW | Create a mapping utility (camelCase ↔ snake_case) in Flutter |

---

## SUMMARY

### Total New Supabase Tables: ~22 tables per tenant
### Total API Routes to Create: ~25+ endpoints
### Total Flutter Files to Modify: ~50+ files
### Estimated Timeline: 8-12 weeks

### Key Decisions Needed:
1. **WhatsApp OTP:** Keep custom flow or switch to SMS?
2. **Field naming:** Use snake_case in DB and add mapper in Flutter, or keep camelCase in DB?
3. **Direct Supabase vs API:** For read-only data (products, categories), use Supabase client directly from Flutter or go through HSA API?
4. **Admin panel:** Build new ecommerce admin screens in HSA, or keep existing Firebase admin panel temporarily?
5. **Data migration:** Migrate existing Firebase data or start fresh per tenant?
