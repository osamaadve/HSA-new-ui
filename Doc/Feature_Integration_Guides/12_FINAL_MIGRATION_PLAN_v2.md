# FINAL Migration Plan — Firebase → Supabase/HSA

## es_ecommerce_client → HSA Multi-Tenant Ecommerce Module

> **Date:** April 2026 | **Status:** All decisions finalized, audit resolved
> **Supersedes:** `MIGRATION_ANALYSIS_FIREBASE_TO_SUPABASE.md` (v1 draft), `FINAL_MIGRATION_PLAN.md` (v1 incremental)

---

## 1. OVERVIEW & FINALIZED DECISIONS

### 1.1 Decision Register

| #   | Area                     | Decision                                                                                                                                                          |
| --- | ------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | **Auth**                 | Phone-based Supabase Auth (Layer 3). WhatsApp OTP via custom SMS hook. No email required.                                                                         |
| 2   | **Customer Data**        | `ecom_customer_profiles` linked to `template.users` (role=customer)                                                                                               |
| 3   | **Delivery Agents**      | Add `delivery_agent` to users role constraint + `ecom_delivery_profiles`                                                                                          |
| 4   | **Products**             | Use existing `template.products` + ALTER to add ecom columns                                                                                                      |
| 5   | **Categories**           | Use existing `template.product_categories` + ALTER                                                                                                                |
| 6   | **Multi-Category**       | `product_category_assignments` junction table                                                                                                                     |
| 7   | **Bilingual**            | Already has `name_ar`/`name_en`. Flutter adds locale switching.                                                                                                   |
| 8   | **AI Context**           | Basic product info only. New ecom columns ignored by AI context builder.                                                                                          |
| 9   | **Branches**             | New `ecom_branches` table. `company_profile` for base info. No FK between them.                                                                                   |
| 10  | **Chat**                 | Replaced by Flutter ticket UI → HSA ticketing API                                                                                                                 |
| 11  | **Notifications**        | ALTER existing `template.notifications` constraint for ecom types                                                                                                 |
| 12  | **Push**                 | Supabase Database Webhooks → Edge Function → Expo Push API (replaces FCM)                                                                                         |
| 13  | **Storage**              | Existing HSA media management (`POST /api/media/upload`)                                                                                                          |
| 14  | **Tenant ID**            | Hardcoded per Flutter flavor in `TenantConfig`                                                                                                                    |
| 15  | **Schema Resolution**    | `user_tenant_mapping` → HSA API determines schema                                                                                                                 |
| 16  | **Public Data**          | API-only (no direct Supabase reads from Flutter)                                                                                                                  |
| 17  | **Data Migration**       | None — fresh per tenant                                                                                                                                           |
| 18  | **Analytics**            | Deferred                                                                                                                                                          |
| 19  | **Admin Panel**          | New ecom screens in HSA                                                                                                                                           |
| 20  | **Districts**            | `template.districts` confirmed exists (hierarchical: governorate → district → subdistrict)                                                                        |
| 21  | **BrandConfig**          | Replaced entirely by `TenantConfig` (branding + Supabase + tenant ID + locale)                                                                                    |
| 22  | **Payment SDKs**         | Keep `flutter_stripe` + `webview_flutter`. Remove `flutter_paypal`. Gateway keys live in `ecom_payment_gateways` per tenant.                                      |
| 23  | **Crashlytics**          | Removed. No replacement in this migration.                                                                                                                        |
| 24  | **Cloud Functions**      | `cloud_functions` package removed. No callable functions used.                                                                                                    |
| 25  | **Country Code**         | Per-tenant configurable via `TenantConfig.defaultCountryCode`                                                                                                     |
| 26  | **Billing Address**      | `billing_address` JSONB column added to `ecom_orders`                                                                                                             |
| 27  | **User Security Fields** | Removed (GoTrue handles: passwords, refresh tokens, lockout, 2FA). Keep only fields mapping to `users` + `ecom_customer_profiles`.                                |
| 28  | **PIN Auth**             | Dropped entirely                                                                                                                                                  |
| 29  | **RBAC**                 | `roleIds`/`customPermissions` removed from Flutter. HSA permission system handles RBAC. `role` field in `users` (customer, delivery_agent) suffices for ecom app. |
| 30  | **Old Backend**          | `es_ecommerce_server` deprecated entirely. All endpoints covered by HSA API. Account linking handled natively by Supabase `linkIdentity`/`unlinkIdentity`.        |

### 1.2 Architecture

```
Flutter App ── Auth (Phone OTP) ──▶ Supabase Auth (GoTrue)
    │                                       │
    │ All data via API                      ▼ user_tenant_mapping
    ▼                                       │ resolves tenant
HSA Next.js API ──────────────────▶ tenant_xxx schema
  /api/ecommerce/*                    .products (existing+altered)
  withEcommerceContext()               .ecom_orders (new)
                                       .ecom_branches (new)
                                       .ecom_customer_profiles (new)
                                       ... all ecom_* tables
```

### 1.3 Final Metrics

| Metric                         | Count                                                          |
| ------------------------------ | -------------------------------------------------------------- |
| **Existing tables altered**    | 4 (`users`, `products`, `product_categories`, `notifications`) |
| **New tables created**         | 25                                                             |
| **Total DB tables**            | 29                                                             |
| **HSA API routes**             | ~50 endpoints                                                  |
| **RPC functions**              | 7                                                              |
| **Triggers**                   | 25                                                             |
| **Indexes**                    | 40+                                                            |
| **Edge functions**             | 2 (`sms-otp-hook`, `send-push`)                                |
| **Flutter files to delete**    | ~15                                                            |
| **Flutter packages to remove** | ~12 (Firebase suite + chat + PayPal)                           |
| **Estimated timeline**         | 10–14 weeks                                                    |

---

## 2. ALTER EXISTING TABLES

### 2.1 `template.users` — Add `delivery_agent` Role + Phone

```sql
ALTER TABLE template.users DROP CONSTRAINT IF EXISTS users_role_check;
ALTER TABLE template.users ADD CONSTRAINT users_role_check
  CHECK (role IN ('system_admin','support_manager','support_agent','customer','delivery_agent'));

ALTER TABLE template.users ADD COLUMN IF NOT EXISTS phone text;
CREATE INDEX IF NOT EXISTS idx_users_phone ON template.users(phone) WHERE phone IS NOT NULL;
```

### 2.2 `template.products` — Add Ecommerce Columns

Existing columns: `id`, `category_id`, `name_ar`, `name_en`, `description_ar`, `description_en`, `price`, `sale_price`, `stock_quantity`, `tags`, `specifications`, `is_featured`, `is_active`, `created_at`, `updated_at`.

```sql
-- SKU & Type
ALTER TABLE template.products ADD COLUMN IF NOT EXISTS sku text;
ALTER TABLE template.products ADD COLUMN IF NOT EXISTS product_type text DEFAULT 'simple'
  CHECK (product_type IN ('simple','digital','variable'));

-- Images
ALTER TABLE template.products ADD COLUMN IF NOT EXISTS thumbnail text DEFAULT '';
ALTER TABLE template.products ADD COLUMN IF NOT EXISTS images text[] DEFAULT '{}';

-- Inventory extended
ALTER TABLE template.products ADD COLUMN IF NOT EXISTS is_out_of_stock boolean DEFAULT false;
ALTER TABLE template.products ADD COLUMN IF NOT EXISTS sold_quantity integer DEFAULT 0;

-- Brand & Unit FKs (tables in §3)
ALTER TABLE template.products ADD COLUMN IF NOT EXISTS brand_id uuid;
ALTER TABLE template.products ADD COLUMN IF NOT EXISTS unit_id uuid;

-- Attributes & Variations (JSONB)
ALTER TABLE template.products ADD COLUMN IF NOT EXISTS attributes jsonb DEFAULT '[]';
ALTER TABLE template.products ADD COLUMN IF NOT EXISTS variations jsonb DEFAULT '[]';

-- Visibility
ALTER TABLE template.products ADD COLUMN IF NOT EXISTS is_recommended boolean DEFAULT false;
ALTER TABLE template.products ADD COLUMN IF NOT EXISTS is_draft boolean DEFAULT false;
ALTER TABLE template.products ADD COLUMN IF NOT EXISTS is_deleted boolean DEFAULT false;

-- Sale period
ALTER TABLE template.products ADD COLUMN IF NOT EXISTS on_sale boolean DEFAULT false;
ALTER TABLE template.products ADD COLUMN IF NOT EXISTS sale_start_date timestamptz;
ALTER TABLE template.products ADD COLUMN IF NOT EXISTS sale_end_date timestamptz;

-- Stats / Ratings
ALTER TABLE template.products ADD COLUMN IF NOT EXISTS views integer DEFAULT 0;
ALTER TABLE template.products ADD COLUMN IF NOT EXISTS likes integer DEFAULT 0;
ALTER TABLE template.products ADD COLUMN IF NOT EXISTS rating numeric(3,2) DEFAULT 0;
ALTER TABLE template.products ADD COLUMN IF NOT EXISTS rating_count integer DEFAULT 0;
ALTER TABLE template.products ADD COLUMN IF NOT EXISTS reviews_count integer DEFAULT 0;
ALTER TABLE template.products ADD COLUMN IF NOT EXISTS five_star integer DEFAULT 0;
ALTER TABLE template.products ADD COLUMN IF NOT EXISTS four_star integer DEFAULT 0;
ALTER TABLE template.products ADD COLUMN IF NOT EXISTS three_star integer DEFAULT 0;
ALTER TABLE template.products ADD COLUMN IF NOT EXISTS two_star integer DEFAULT 0;
ALTER TABLE template.products ADD COLUMN IF NOT EXISTS one_star integer DEFAULT 0;

-- Multi-Branch
ALTER TABLE template.products ADD COLUMN IF NOT EXISTS branch_ids uuid[] DEFAULT '{}';
ALTER TABLE template.products ADD COLUMN IF NOT EXISTS branch_specific_info jsonb DEFAULT '{}';
ALTER TABLE template.products ADD COLUMN IF NOT EXISTS default_branch_id uuid;
ALTER TABLE template.products ADD COLUMN IF NOT EXISTS is_branch_specific boolean DEFAULT false;

-- Search
ALTER TABLE template.products ADD COLUMN IF NOT EXISTS lower_name_ar text;
ALTER TABLE template.products ADD COLUMN IF NOT EXISTS lower_name_en text;
ALTER TABLE template.products ADD COLUMN IF NOT EXISTS search_vector tsvector;

-- Audit
ALTER TABLE template.products ADD COLUMN IF NOT EXISTS created_by uuid;
ALTER TABLE template.products ADD COLUMN IF NOT EXISTS updated_by uuid;
```

**`category_id` coexistence rule:** The existing `category_id` FK stays for AI backward compatibility. Ecommerce uses `product_category_assignments` junction table. When a product is saved via ecom admin, `category_id` is synced to the primary category via trigger (§4).

```sql
COMMENT ON COLUMN template.products.category_id IS
  'Legacy single-category FK used by AI context builder. '
  'Ecommerce uses product_category_assignments junction table for multi-category support. '
  'Synced automatically via trg_sync_primary_cat trigger.';
```

### 2.3 `template.product_categories` — Add Ecommerce Columns

```sql
ALTER TABLE template.product_categories ADD COLUMN IF NOT EXISTS priority integer DEFAULT 1;
ALTER TABLE template.product_categories ADD COLUMN IF NOT EXISTS number_of_products integer DEFAULT 0;
ALTER TABLE template.product_categories ADD COLUMN IF NOT EXISTS view_count integer DEFAULT 0;
ALTER TABLE template.product_categories ADD COLUMN IF NOT EXISTS available_branches uuid[] DEFAULT NULL;
ALTER TABLE template.product_categories ADD COLUMN IF NOT EXISTS branch_priority jsonb DEFAULT NULL;
ALTER TABLE template.product_categories ADD COLUMN IF NOT EXISTS is_branch_specific boolean DEFAULT false;
ALTER TABLE template.product_categories ADD COLUMN IF NOT EXISTS created_by uuid;
ALTER TABLE template.product_categories ADD COLUMN IF NOT EXISTS updated_by uuid;
```

### 2.4 `template.notifications` — Add Ecommerce Types

```sql
ALTER TABLE template.notifications DROP CONSTRAINT IF EXISTS notifications_type_check;
ALTER TABLE template.notifications ADD CONSTRAINT notifications_type_check
  CHECK (type IN (
    -- Existing ticketing
    'ticket_created','ticket_assigned','ticket_resolved','ticket_closed',
    'ticket_reopened','ticket_comment','sla_breach','sla_warning',
    'team_mention','customer_reply',
    -- Ecommerce
    'order_placed','order_confirmed','order_processing','order_shipped',
    'order_out_for_delivery','order_delivered','order_cancelled','order_refunded',
    'delivery_assigned','delivery_accepted','delivery_picked_up',
    'delivery_completed','delivery_failed',
    'review_received','review_approved',
    'coupon_received','points_earned','points_redeemed',
    'price_drop','back_in_stock','promotion'
  ));
```

---

## 3. NEW ECOMMERCE TABLES

> 25 new tables total. Listed in dependency order.

### 3.1 `ecom_branches`

```sql
CREATE TABLE template.ecom_branches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name_ar text NOT NULL,
  name_en text,
  code text NOT NULL UNIQUE,
  description_ar text DEFAULT '',
  description_en text DEFAULT '',
  address_ar text DEFAULT '',
  address_en text DEFAULT '',
  city_ar text DEFAULT '',
  city_en text DEFAULT '',
  state text DEFAULT '',
  country text DEFAULT '',
  postal_code text DEFAULT '',
  latitude numeric(10,7) DEFAULT 0,
  longitude numeric(10,7) DEFAULT 0,
  phone text DEFAULT '',
  email text DEFAULT '',
  manager_id uuid REFERENCES template.users(id) ON DELETE SET NULL,
  timezone text DEFAULT 'Asia/Baghdad',
  operating_hours jsonb DEFAULT '{}',
  supported_payment_methods text[] DEFAULT '{cash}',
  is_active boolean DEFAULT true,
  is_main_branch boolean DEFAULT false,
  allow_online_orders boolean DEFAULT true,
  allow_pickup boolean DEFAULT true,
  allow_delivery boolean DEFAULT true,
  delivery_radius_km numeric(8,2) DEFAULT 10,
  minimum_order_amount numeric(12,2) DEFAULT 0,
  delivery_fee numeric(12,2) DEFAULT 0,
  free_delivery_threshold numeric(12,2) DEFAULT 0,
  estimated_delivery_minutes integer DEFAULT 45,
  created_by uuid,
  created_at timestamptz DEFAULT now(),
  updated_by uuid,
  updated_at timestamptz DEFAULT now()
);
```

### 3.2 `ecom_customer_profiles`

```sql
CREATE TABLE template.ecom_customer_profiles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL UNIQUE REFERENCES template.users(id) ON DELETE CASCADE,
  phone text,
  phone_verified boolean DEFAULT false,
  phone_verified_at timestamptz,
  display_name text,
  avatar_url text,
  date_of_birth date,
  gender text CHECK (gender IN ('male','female',NULL)),
  preferred_language text DEFAULT 'ar' CHECK (preferred_language IN ('ar','en')),
  points integer DEFAULT 0,
  total_orders integer DEFAULT 0,
  total_spent numeric(12,2) DEFAULT 0,
  wallet_balance numeric(12,2) DEFAULT 0 CHECK (wallet_balance >= 0),
  reviewed_products uuid[] DEFAULT '{}',
  device_token text,
  device_platform text CHECK (device_platform IN ('android','ios',NULL)),
  notifications_enabled boolean DEFAULT true,
  default_branch_id uuid REFERENCES template.ecom_branches(id) ON DELETE SET NULL,
  default_address_id uuid,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);
```

### 3.3 `product_category_assignments`

```sql
CREATE TABLE template.product_category_assignments (
  product_id uuid NOT NULL REFERENCES template.products(id) ON DELETE CASCADE,
  category_id uuid NOT NULL REFERENCES template.product_categories(id) ON DELETE CASCADE,
  is_primary boolean DEFAULT false,
  sort_order integer DEFAULT 0,
  PRIMARY KEY (product_id, category_id)
);
```

### 3.4 `ecom_brands`

```sql
CREATE TABLE template.ecom_brands (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name_ar text NOT NULL,
  name_en text,
  image_url text DEFAULT '',
  image_media_id uuid REFERENCES template.media_files(id) ON DELETE SET NULL,
  is_featured boolean DEFAULT false,
  is_active boolean DEFAULT true,
  products_count integer DEFAULT 0,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

ALTER TABLE template.products
  ADD CONSTRAINT fk_products_brand FOREIGN KEY (brand_id)
  REFERENCES template.ecom_brands(id) ON DELETE SET NULL;
```

### 3.5 `ecom_units`

```sql
CREATE TABLE template.ecom_units (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name_ar text NOT NULL,
  name_en text,
  abbreviation_ar text NOT NULL,
  abbreviation_en text,
  unit_type text DEFAULT 'unitless'
    CHECK (unit_type IN ('weight','volume','length','count','unitless')),
  conversion_factor numeric(12,4) DEFAULT 1,
  is_base_unit boolean DEFAULT false,
  is_active boolean DEFAULT true,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

ALTER TABLE template.products
  ADD CONSTRAINT fk_products_unit FOREIGN KEY (unit_id)
  REFERENCES template.ecom_units(id) ON DELETE SET NULL;
```

### 3.6 `ecom_attributes`

```sql
CREATE TABLE template.ecom_attributes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name_ar text NOT NULL,
  name_en text,
  attribute_values_ar text[] DEFAULT '{}',
  attribute_values_en text[] DEFAULT '{}',
  is_active boolean DEFAULT true,
  is_searchable boolean DEFAULT true,
  is_filterable boolean DEFAULT true,
  is_color_attribute boolean DEFAULT false,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);
```

### 3.7 `ecom_addresses`

```sql
CREATE TABLE template.ecom_addresses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES template.users(id) ON DELETE CASCADE,
  label text DEFAULT 'home',
  recipient_name text,
  phone_number text,
  street text DEFAULT '',
  building text DEFAULT '',
  floor text DEFAULT '',
  apartment text DEFAULT '',
  district_id uuid REFERENCES template.districts(id) ON DELETE SET NULL,
  city text DEFAULT '',
  state text DEFAULT '',
  postal_code text DEFAULT '',
  country text DEFAULT 'Iraq',
  latitude numeric(10,7),
  longitude numeric(10,7),
  notes text DEFAULT '',
  is_default boolean DEFAULT false,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

ALTER TABLE template.ecom_customer_profiles
  ADD CONSTRAINT fk_customer_default_address FOREIGN KEY (default_address_id)
  REFERENCES template.ecom_addresses(id) ON DELETE SET NULL;
```

### 3.8 `ecom_banners`

```sql
CREATE TABLE template.ecom_banners (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  image_url text NOT NULL,
  image_media_id uuid REFERENCES template.media_files(id) ON DELETE SET NULL,
  title_ar text DEFAULT '',
  title_en text DEFAULT '',
  description_ar text DEFAULT '',
  description_en text DEFAULT '',
  target_type text DEFAULT 'none'
    CHECK (target_type IN ('none','product','category','brand','url','screen')),
  target_id uuid,
  custom_url text,
  is_active boolean DEFAULT true,
  is_featured boolean DEFAULT false,
  priority integer DEFAULT 0,
  start_date timestamptz,
  end_date timestamptz,
  views integer DEFAULT 0,
  clicks integer DEFAULT 0,
  branch_id uuid REFERENCES template.ecom_branches(id) ON DELETE SET NULL,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);
```

### 3.9 `ecom_coupons`

```sql
CREATE TABLE template.ecom_coupons (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text NOT NULL UNIQUE,
  description_ar text DEFAULT '',
  description_en text DEFAULT '',
  discount_type text DEFAULT 'percentage' CHECK (discount_type IN ('percentage','flat')),
  discount_value numeric(12,2) NOT NULL,
  minimum_order_amount numeric(12,2) DEFAULT 0,
  maximum_discount numeric(12,2),
  start_date timestamptz,
  end_date timestamptz,
  usage_limit integer DEFAULT -1,
  per_user_limit integer DEFAULT 1,
  usage_count integer DEFAULT 0,
  applicable_product_ids uuid[] DEFAULT NULL,
  applicable_category_ids uuid[] DEFAULT NULL,
  applicable_branch_ids uuid[] DEFAULT NULL,
  is_active boolean DEFAULT true,
  created_by uuid,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);
```

### 3.10 `ecom_coupon_usage`

```sql
CREATE TABLE template.ecom_coupon_usage (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  coupon_id uuid NOT NULL REFERENCES template.ecom_coupons(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES template.users(id) ON DELETE CASCADE,
  order_id uuid,
  discount_amount numeric(12,2) NOT NULL,
  used_at timestamptz DEFAULT now(),
  UNIQUE (coupon_id, user_id, order_id)
);
```

### 3.11 `ecom_orders`

```sql
CREATE TABLE template.ecom_orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_number text NOT NULL,
  user_id uuid NOT NULL REFERENCES template.users(id) ON DELETE RESTRICT,
  subtotal numeric(12,2) NOT NULL DEFAULT 0,
  shipping_amount numeric(12,2) DEFAULT 0,
  tax_rate numeric(5,4) DEFAULT 0,
  tax_amount numeric(12,2) DEFAULT 0,
  coupon_id uuid REFERENCES template.ecom_coupons(id) ON DELETE SET NULL,
  coupon_code text,
  coupon_discount numeric(12,2) DEFAULT 0,
  points_used integer DEFAULT 0,
  points_discount numeric(12,2) DEFAULT 0,
  total_discount numeric(12,2) DEFAULT 0,
  total_amount numeric(12,2) NOT NULL DEFAULT 0,
  order_status text DEFAULT 'pending'
    CHECK (order_status IN ('pending','confirmed','processing','ready_for_pickup',
      'out_for_delivery','delivered','cancelled','refunded','returned')),
  payment_status text DEFAULT 'unpaid'
    CHECK (payment_status IN ('unpaid','paid','refunded','partially_refunded','failed')),
  order_date timestamptz DEFAULT now(),
  confirmed_at timestamptz,
  shipped_at timestamptz,
  delivered_at timestamptz,
  cancelled_at timestamptz,
  shipping_address jsonb NOT NULL DEFAULT '{}',
  billing_address jsonb DEFAULT NULL,
  billing_same_as_shipping boolean DEFAULT true,
  fulfillment_type text DEFAULT 'delivery'
    CHECK (fulfillment_type IN ('delivery','pickup')),
  branch_id uuid REFERENCES template.ecom_branches(id) ON DELETE SET NULL,
  branch_name_ar text,
  pickup_scheduled_time timestamptz,
  payment_method text DEFAULT 'cash',
  payment_intent_id text,
  currency text DEFAULT 'IQD',
  delivery_agent_id uuid REFERENCES template.users(id) ON DELETE SET NULL,
  delivery_agent_name text,
  assigned_at timestamptz,
  activities jsonb DEFAULT '[]',
  item_count integer DEFAULT 0,
  admin_note text DEFAULT '',
  customer_note text DEFAULT '',
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

CREATE SEQUENCE IF NOT EXISTS template.ecom_order_number_seq START 1;

ALTER TABLE template.ecom_coupon_usage
  ADD CONSTRAINT fk_coupon_usage_order FOREIGN KEY (order_id)
  REFERENCES template.ecom_orders(id) ON DELETE SET NULL;
```

**`shipping_address` JSONB structure** (includes embedded shipping/carrier info):

```json
{
  "recipient_name": "...",
  "phone": "...",
  "street": "...",
  "city": "...",
  "state": "...",
  "country": "Iraq",
  "latitude": 0,
  "longitude": 0,
  "shipping_carrier": "DHL",
  "tracking_number": "1234567890",
  "shipping_method": "express",
  "estimated_delivery": "2026-04-10T00:00:00Z"
}
```

### 3.12 `ecom_order_items`

```sql
CREATE TABLE template.ecom_order_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES template.ecom_orders(id) ON DELETE CASCADE,
  product_id uuid REFERENCES template.products(id) ON DELETE SET NULL,
  product_name_ar text NOT NULL,
  product_name_en text,
  product_image text,
  sku text,
  unit_price numeric(12,2) NOT NULL,
  sale_price numeric(12,2),
  quantity integer NOT NULL DEFAULT 1,
  line_total numeric(12,2) NOT NULL,
  variation_id text,
  variation_data jsonb,
  unit_id uuid,
  unit_name text,
  branch_id uuid,
  created_at timestamptz DEFAULT now()
);
```

### 3.13 `ecom_reviews`

```sql
CREATE TABLE template.ecom_reviews (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id uuid NOT NULL REFERENCES template.products(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES template.users(id) ON DELETE CASCADE,
  order_id uuid REFERENCES template.ecom_orders(id) ON DELETE SET NULL,
  rating integer NOT NULL CHECK (rating >= 1 AND rating <= 5),
  review_text text DEFAULT '',
  media_urls text[] DEFAULT '{}',
  is_approved boolean DEFAULT true,
  is_verified_purchase boolean DEFAULT false,
  admin_response text,
  admin_response_at timestamptz,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now(),
  UNIQUE (product_id, user_id, order_id)
);
```

### 3.14 `ecom_favorites`

```sql
CREATE TABLE template.ecom_favorites (
  user_id uuid NOT NULL REFERENCES template.users(id) ON DELETE CASCADE,
  product_id uuid NOT NULL REFERENCES template.products(id) ON DELETE CASCADE,
  created_at timestamptz DEFAULT now(),
  PRIMARY KEY (user_id, product_id)
);
```

### 3.15 `ecom_delivery_profiles`

```sql
CREATE TABLE template.ecom_delivery_profiles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL UNIQUE REFERENCES template.users(id) ON DELETE CASCADE,
  is_available boolean DEFAULT false,
  is_online boolean DEFAULT false,
  current_latitude numeric(10,7),
  current_longitude numeric(10,7),
  location_updated_at timestamptz,
  active_assignments integer DEFAULT 0,
  completed_deliveries integer DEFAULT 0,
  cancelled_deliveries integer DEFAULT 0,
  average_rating numeric(3,2) DEFAULT 0,
  total_ratings integer DEFAULT 0,
  current_month_earnings numeric(12,2) DEFAULT 0,
  total_earnings numeric(12,2) DEFAULT 0,
  vehicle_type text CHECK (vehicle_type IN ('motorcycle','car','bicycle','on_foot',NULL)),
  vehicle_plate text,
  working_hours jsonb DEFAULT '{}',
  working_areas text[] DEFAULT '{}',
  assigned_branch_id uuid REFERENCES template.ecom_branches(id) ON DELETE SET NULL,
  payout_info jsonb DEFAULT '{}',
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);
```

`payout_info` JSONB format: `{ "method": "bank_transfer"|"mobile_wallet", "bank_name": "...", "account_number": "...", "account_holder": "...", "iban": "...", "wallet_phone": "...", "wallet_provider": "zaincash" }`

### 3.16 `ecom_delivery_assignments`

```sql
CREATE TABLE template.ecom_delivery_assignments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES template.ecom_orders(id) ON DELETE CASCADE,
  delivery_agent_id uuid NOT NULL REFERENCES template.users(id) ON DELETE CASCADE,
  status text DEFAULT 'pending'
    CHECK (status IN ('pending','accepted','rejected','picked_up',
      'in_transit','delivered','failed','cancelled')),
  accepted_at timestamptz,
  picked_up_at timestamptz,
  delivered_at timestamptz,
  delivery_proof_image text,
  delivery_proof_signature text,
  recipient_name text,
  delivery_fee numeric(12,2) DEFAULT 0,
  tip numeric(12,2) DEFAULT 0,
  customer_rating integer CHECK (customer_rating >= 1 AND customer_rating <= 5),
  customer_feedback text,
  status_history jsonb DEFAULT '[]',
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);
```

### 3.17 `ecom_delivery_proofs`

```sql
CREATE TABLE template.ecom_delivery_proofs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  assignment_id uuid NOT NULL REFERENCES template.ecom_delivery_assignments(id) ON DELETE CASCADE,
  delivery_agent_id uuid NOT NULL REFERENCES template.users(id) ON DELETE CASCADE,
  photo_urls text[] DEFAULT '{}',
  primary_photo_url text,
  signature_url text,
  delivery_notes text,
  customer_notes text,
  recipient_name text,
  recipient_phone text,
  customer_present boolean DEFAULT true,
  delivery_method text DEFAULT 'hand_to_customer'
    CHECK (delivery_method IN ('hand_to_customer','left_at_door','with_neighbor','reception','other')),
  latitude numeric(10,7),
  longitude numeric(10,7),
  gps_accuracy numeric(8,2),
  photo_count integer DEFAULT 0,
  device_info text,
  app_version text,
  created_at timestamptz DEFAULT now()
);
```

### 3.18 `ecom_settings`

```sql
CREATE TABLE template.ecom_settings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tax_rate numeric(5,4) DEFAULT 0,
  default_shipping_cost numeric(12,2) DEFAULT 0,
  free_shipping_threshold numeric(12,2) DEFAULT 0,
  currency_code text DEFAULT 'IQD',
  currency_symbol text DEFAULT 'د.ع',
  currency_name_ar text DEFAULT 'دينار عراقي',
  currency_name_en text DEFAULT 'Iraqi Dinar',
  points_per_purchase numeric(8,2) DEFAULT 0,
  points_per_review numeric(8,2) DEFAULT 0,
  points_to_currency_rate numeric(8,2) DEFAULT 100,
  is_points_enabled boolean DEFAULT false,
  app_name_ar text DEFAULT '',
  app_name_en text DEFAULT '',
  app_logo_url text DEFAULT '',
  primary_color text DEFAULT '#4CAF50',
  auto_confirm_orders boolean DEFAULT false,
  allow_guest_checkout boolean DEFAULT false,
  minimum_order_amount numeric(12,2) DEFAULT 0,
  is_ecommerce_enabled boolean DEFAULT false,
  is_delivery_tracking_enabled boolean DEFAULT true,
  is_reviews_enabled boolean DEFAULT true,
  is_coupons_enabled boolean DEFAULT true,
  order_number_prefix text DEFAULT 'ORD',
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now(),
  CONSTRAINT ecom_settings_singleton CHECK (id = '00000000-0000-0000-0000-000000000001'::uuid)
);
```

### 3.19 `ecom_notification_templates`

```sql
CREATE TABLE template.ecom_notification_templates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  type text NOT NULL,
  title_ar text NOT NULL,
  title_en text,
  body_ar text NOT NULL,
  body_en text,
  data_schema jsonb DEFAULT '{}',
  channel text DEFAULT 'push' CHECK (channel IN ('push','whatsapp','both')),
  is_active boolean DEFAULT true,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);
```

### 3.20 `ecom_cart` + `ecom_cart_items`

```sql
CREATE TABLE template.ecom_cart (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL UNIQUE REFERENCES template.users(id) ON DELETE CASCADE,
  branch_id uuid REFERENCES template.ecom_branches(id) ON DELETE SET NULL,
  coupon_code text,
  customer_note text DEFAULT '',
  updated_at timestamptz DEFAULT now()
);

CREATE TABLE template.ecom_cart_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  cart_id uuid NOT NULL REFERENCES template.ecom_cart(id) ON DELETE CASCADE,
  product_id uuid NOT NULL REFERENCES template.products(id) ON DELETE CASCADE,
  quantity integer NOT NULL DEFAULT 1 CHECK (quantity > 0),
  variation_id text,
  variation_data jsonb,
  added_at timestamptz DEFAULT now(),
  UNIQUE (cart_id, product_id, variation_id)
);
```

### 3.21 `ecom_payment_gateways`

```sql
CREATE TABLE template.ecom_payment_gateways (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  gateway_code text NOT NULL UNIQUE,
  display_name_ar text NOT NULL,
  display_name_en text,
  description_ar text DEFAULT '',
  description_en text DEFAULT '',
  icon_url text DEFAULT '',
  config jsonb DEFAULT '{}',
  is_active boolean DEFAULT false,
  is_default boolean DEFAULT false,
  supported_currencies text[] DEFAULT '{IQD}',
  minimum_amount numeric(12,2) DEFAULT 0,
  maximum_amount numeric(12,2),
  processing_fee_type text DEFAULT 'none'
    CHECK (processing_fee_type IN ('none','flat','percentage')),
  processing_fee_value numeric(12,4) DEFAULT 0,
  sort_order integer DEFAULT 0,
  available_for text[] DEFAULT '{customer}',
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);
```

### 3.22 `ecom_payment_transactions`

```sql
CREATE TABLE template.ecom_payment_transactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES template.ecom_orders(id) ON DELETE RESTRICT,
  user_id uuid NOT NULL REFERENCES template.users(id) ON DELETE RESTRICT,
  gateway_id uuid REFERENCES template.ecom_payment_gateways(id) ON DELETE SET NULL,
  gateway_code text NOT NULL,
  transaction_type text NOT NULL
    CHECK (transaction_type IN ('charge','refund','partial_refund','void','capture')),
  status text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending','processing','completed','failed','cancelled','expired')),
  amount numeric(12,2) NOT NULL,
  currency text DEFAULT 'IQD',
  processing_fee numeric(12,2) DEFAULT 0,
  net_amount numeric(12,2),
  gateway_transaction_id text,
  gateway_reference text,
  gateway_response jsonb DEFAULT '{}',
  checkout_url text,
  return_url text,
  failure_code text,
  failure_message text,
  parent_transaction_id uuid REFERENCES template.ecom_payment_transactions(id),
  refund_reason text,
  ip_address text,
  user_agent text,
  metadata jsonb DEFAULT '{}',
  initiated_at timestamptz DEFAULT now(),
  completed_at timestamptz,
  failed_at timestamptz,
  expires_at timestamptz,
  created_at timestamptz DEFAULT now()
);
```

### 3.23 `ecom_saved_payment_methods`

```sql
CREATE TABLE template.ecom_saved_payment_methods (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES template.users(id) ON DELETE CASCADE,
  gateway_code text NOT NULL,
  label text,
  card_brand text,
  card_last_four text,
  card_exp_month integer,
  card_exp_year integer,
  wallet_phone text,
  gateway_customer_id text,
  gateway_payment_method_id text,
  is_default boolean DEFAULT false,
  is_active boolean DEFAULT true,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);
```

### 3.24 `ecom_search_analytics`

```sql
CREATE TABLE template.ecom_search_analytics (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  query text NOT NULL,
  normalized_query text NOT NULL,
  user_id uuid REFERENCES template.users(id) ON DELETE SET NULL,
  results_count integer DEFAULT 0,
  clicked_product_id uuid REFERENCES template.products(id) ON DELETE SET NULL,
  created_at timestamptz DEFAULT now()
);
```

---

## 4. INDEXES, RLS, TRIGGERS, FUNCTIONS & RPCs

### 4.1 Indexes

```sql
-- Products
CREATE INDEX IF NOT EXISTS idx_products_brand ON template.products(brand_id);
CREATE INDEX IF NOT EXISTS idx_products_unit ON template.products(unit_id);
CREATE INDEX IF NOT EXISTS idx_products_branch_ids ON template.products USING GIN(branch_ids);
CREATE INDEX IF NOT EXISTS idx_products_lower_name_ar ON template.products(lower_name_ar);
CREATE INDEX IF NOT EXISTS idx_products_lower_name_en ON template.products(lower_name_en);
CREATE INDEX IF NOT EXISTS idx_products_on_sale ON template.products(on_sale) WHERE on_sale = true;
CREATE INDEX IF NOT EXISTS idx_products_not_deleted ON template.products(is_deleted) WHERE is_deleted = false;
CREATE INDEX IF NOT EXISTS idx_products_search ON template.products USING GIN(search_vector);

-- Category assignments
CREATE INDEX IF NOT EXISTS idx_pca_product ON template.product_category_assignments(product_id);
CREATE INDEX IF NOT EXISTS idx_pca_category ON template.product_category_assignments(category_id);

-- Customer profiles
CREATE INDEX IF NOT EXISTS idx_ecom_cp_user ON template.ecom_customer_profiles(user_id);
CREATE INDEX IF NOT EXISTS idx_ecom_cp_phone ON template.ecom_customer_profiles(phone);

-- Orders
CREATE INDEX IF NOT EXISTS idx_ecom_orders_user ON template.ecom_orders(user_id);
CREATE INDEX IF NOT EXISTS idx_ecom_orders_status ON template.ecom_orders(order_status);
CREATE INDEX IF NOT EXISTS idx_ecom_orders_branch ON template.ecom_orders(branch_id);
CREATE INDEX IF NOT EXISTS idx_ecom_orders_date ON template.ecom_orders(order_date DESC);
CREATE INDEX IF NOT EXISTS idx_ecom_orders_number ON template.ecom_orders(order_number);
CREATE INDEX IF NOT EXISTS idx_ecom_orders_agent ON template.ecom_orders(delivery_agent_id) WHERE delivery_agent_id IS NOT NULL;

-- Order items
CREATE INDEX IF NOT EXISTS idx_ecom_oi_order ON template.ecom_order_items(order_id);
CREATE INDEX IF NOT EXISTS idx_ecom_oi_product ON template.ecom_order_items(product_id);

-- Reviews & Favorites
CREATE INDEX IF NOT EXISTS idx_ecom_reviews_product ON template.ecom_reviews(product_id);
CREATE INDEX IF NOT EXISTS idx_ecom_reviews_user ON template.ecom_reviews(user_id);
CREATE INDEX IF NOT EXISTS idx_ecom_favorites_user ON template.ecom_favorites(user_id);

-- Addresses
CREATE INDEX IF NOT EXISTS idx_ecom_addresses_user ON template.ecom_addresses(user_id);

-- Coupons
CREATE INDEX IF NOT EXISTS idx_ecom_coupons_code ON template.ecom_coupons(code);
CREATE INDEX IF NOT EXISTS idx_ecom_coupons_active ON template.ecom_coupons(is_active) WHERE is_active = true;

-- Banners
CREATE INDEX IF NOT EXISTS idx_ecom_banners_active ON template.ecom_banners(is_active, priority DESC) WHERE is_active = true;

-- Delivery
CREATE INDEX IF NOT EXISTS idx_ecom_dp_user ON template.ecom_delivery_profiles(user_id);
CREATE INDEX IF NOT EXISTS idx_ecom_da_order ON template.ecom_delivery_assignments(order_id);
CREATE INDEX IF NOT EXISTS idx_ecom_da_agent ON template.ecom_delivery_assignments(delivery_agent_id);
CREATE INDEX IF NOT EXISTS idx_ecom_da_status ON template.ecom_delivery_assignments(status);
CREATE INDEX IF NOT EXISTS idx_ecom_dp_assignment ON template.ecom_delivery_proofs(assignment_id);
CREATE INDEX IF NOT EXISTS idx_ecom_dp_agent ON template.ecom_delivery_proofs(delivery_agent_id);

-- Branches
CREATE INDEX IF NOT EXISTS idx_ecom_branches_active ON template.ecom_branches(is_active) WHERE is_active = true;
CREATE INDEX IF NOT EXISTS idx_ecom_branches_code ON template.ecom_branches(code);

-- Cart
CREATE INDEX IF NOT EXISTS idx_ecom_cart_user ON template.ecom_cart(user_id);
CREATE INDEX IF NOT EXISTS idx_ecom_ci_cart ON template.ecom_cart_items(cart_id);

-- Payment
CREATE INDEX IF NOT EXISTS idx_ecom_pg_active ON template.ecom_payment_gateways(is_active) WHERE is_active = true;
CREATE INDEX IF NOT EXISTS idx_ecom_pt_order ON template.ecom_payment_transactions(order_id);
CREATE INDEX IF NOT EXISTS idx_ecom_pt_user ON template.ecom_payment_transactions(user_id);
CREATE INDEX IF NOT EXISTS idx_ecom_pt_status ON template.ecom_payment_transactions(status);
CREATE INDEX IF NOT EXISTS idx_ecom_pt_gateway_txn ON template.ecom_payment_transactions(gateway_transaction_id);
CREATE INDEX IF NOT EXISTS idx_ecom_spm_user ON template.ecom_saved_payment_methods(user_id);

-- Notification templates
CREATE INDEX IF NOT EXISTS idx_ecom_nt_type ON template.ecom_notification_templates(type);

-- Search analytics
CREATE INDEX IF NOT EXISTS idx_ecom_sa_query ON template.ecom_search_analytics(normalized_query);
CREATE INDEX IF NOT EXISTS idx_ecom_sa_created ON template.ecom_search_analytics(created_at DESC);
```

### 4.2 RLS Policies

```sql
-- Orders
ALTER TABLE template.ecom_orders ENABLE ROW LEVEL SECURITY;
CREATE POLICY "customer_own_orders" ON template.ecom_orders FOR SELECT
  USING (user_id = (SELECT id FROM template.users WHERE auth_user_id = auth.uid()));
CREATE POLICY "agent_assigned_orders" ON template.ecom_orders FOR SELECT
  USING (delivery_agent_id = (SELECT id FROM template.users WHERE auth_user_id = auth.uid()));

-- Customer profiles
ALTER TABLE template.ecom_customer_profiles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "customer_own_profile" ON template.ecom_customer_profiles FOR ALL
  USING (user_id = (SELECT id FROM template.users WHERE auth_user_id = auth.uid()));

-- Addresses
ALTER TABLE template.ecom_addresses ENABLE ROW LEVEL SECURITY;
CREATE POLICY "customer_own_addresses" ON template.ecom_addresses FOR ALL
  USING (user_id = (SELECT id FROM template.users WHERE auth_user_id = auth.uid()));

-- Favorites
ALTER TABLE template.ecom_favorites ENABLE ROW LEVEL SECURITY;
CREATE POLICY "customer_own_favorites" ON template.ecom_favorites FOR ALL
  USING (user_id = (SELECT id FROM template.users WHERE auth_user_id = auth.uid()));

-- Reviews
ALTER TABLE template.ecom_reviews ENABLE ROW LEVEL SECURITY;
CREATE POLICY "public_reads_reviews" ON template.ecom_reviews FOR SELECT USING (is_approved = true);
CREATE POLICY "customer_writes_review" ON template.ecom_reviews FOR INSERT
  WITH CHECK (user_id = (SELECT id FROM template.users WHERE auth_user_id = auth.uid()));

-- Public read-only tables
ALTER TABLE template.ecom_branches ENABLE ROW LEVEL SECURITY;
CREATE POLICY "read_branches" ON template.ecom_branches FOR SELECT USING (is_active = true);
ALTER TABLE template.ecom_brands ENABLE ROW LEVEL SECURITY;
CREATE POLICY "read_brands" ON template.ecom_brands FOR SELECT USING (is_active = true);
ALTER TABLE template.ecom_banners ENABLE ROW LEVEL SECURITY;
CREATE POLICY "read_banners" ON template.ecom_banners FOR SELECT USING (is_active = true);
ALTER TABLE template.ecom_coupons ENABLE ROW LEVEL SECURITY;
CREATE POLICY "read_coupons" ON template.ecom_coupons FOR SELECT USING (is_active = true);
ALTER TABLE template.ecom_units ENABLE ROW LEVEL SECURITY;
CREATE POLICY "read_units" ON template.ecom_units FOR SELECT USING (is_active = true);
ALTER TABLE template.ecom_attributes ENABLE ROW LEVEL SECURITY;
CREATE POLICY "read_attrs" ON template.ecom_attributes FOR SELECT USING (is_active = true);
ALTER TABLE template.ecom_settings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "read_settings" ON template.ecom_settings FOR SELECT USING (true);

-- Delivery
ALTER TABLE template.ecom_delivery_profiles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "agent_own_dp" ON template.ecom_delivery_profiles FOR ALL
  USING (user_id = (SELECT id FROM template.users WHERE auth_user_id = auth.uid()));
ALTER TABLE template.ecom_delivery_assignments ENABLE ROW LEVEL SECURITY;
CREATE POLICY "agent_own_da" ON template.ecom_delivery_assignments FOR SELECT
  USING (delivery_agent_id = (SELECT id FROM template.users WHERE auth_user_id = auth.uid()));
ALTER TABLE template.ecom_delivery_proofs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "agent_own_proofs" ON template.ecom_delivery_proofs FOR ALL
  USING (delivery_agent_id = (SELECT id FROM template.users WHERE auth_user_id = auth.uid()));

-- Cart
ALTER TABLE template.ecom_cart ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own_cart" ON template.ecom_cart FOR ALL
  USING (user_id = (SELECT id FROM template.users WHERE auth_user_id = auth.uid()));
ALTER TABLE template.ecom_cart_items ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own_cart_items" ON template.ecom_cart_items FOR ALL
  USING (cart_id IN (SELECT id FROM template.ecom_cart
    WHERE user_id = (SELECT id FROM template.users WHERE auth_user_id = auth.uid())));

-- Payment
ALTER TABLE template.ecom_payment_transactions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "customer_own_transactions" ON template.ecom_payment_transactions
  FOR SELECT USING (user_id = (SELECT id FROM template.users WHERE auth_user_id = auth.uid()));
ALTER TABLE template.ecom_saved_payment_methods ENABLE ROW LEVEL SECURITY;
CREATE POLICY "customer_own_methods" ON template.ecom_saved_payment_methods
  FOR ALL USING (user_id = (SELECT id FROM template.users WHERE auth_user_id = auth.uid()));

-- Search analytics
ALTER TABLE template.ecom_search_analytics ENABLE ROW LEVEL SECURITY;
CREATE POLICY "insert_search" ON template.ecom_search_analytics FOR INSERT WITH CHECK (true);
```

### 4.3 Triggers (25 total)

```sql
-- 1. updated_at auto-set (shared function)
CREATE OR REPLACE FUNCTION template.ecom_set_updated_at()
RETURNS TRIGGER AS $$ BEGIN NEW.updated_at = now(); RETURN NEW; END; $$ LANGUAGE plpgsql;

-- Apply to 14 tables:
CREATE TRIGGER trg_ecom_orders_ts BEFORE UPDATE ON template.ecom_orders FOR EACH ROW EXECUTE FUNCTION template.ecom_set_updated_at();
CREATE TRIGGER trg_ecom_branches_ts BEFORE UPDATE ON template.ecom_branches FOR EACH ROW EXECUTE FUNCTION template.ecom_set_updated_at();
CREATE TRIGGER trg_ecom_coupons_ts BEFORE UPDATE ON template.ecom_coupons FOR EACH ROW EXECUTE FUNCTION template.ecom_set_updated_at();
CREATE TRIGGER trg_ecom_reviews_ts BEFORE UPDATE ON template.ecom_reviews FOR EACH ROW EXECUTE FUNCTION template.ecom_set_updated_at();
CREATE TRIGGER trg_ecom_banners_ts BEFORE UPDATE ON template.ecom_banners FOR EACH ROW EXECUTE FUNCTION template.ecom_set_updated_at();
CREATE TRIGGER trg_ecom_dp_ts BEFORE UPDATE ON template.ecom_delivery_profiles FOR EACH ROW EXECUTE FUNCTION template.ecom_set_updated_at();
CREATE TRIGGER trg_ecom_da_ts BEFORE UPDATE ON template.ecom_delivery_assignments FOR EACH ROW EXECUTE FUNCTION template.ecom_set_updated_at();
CREATE TRIGGER trg_ecom_cp_ts BEFORE UPDATE ON template.ecom_customer_profiles FOR EACH ROW EXECUTE FUNCTION template.ecom_set_updated_at();
CREATE TRIGGER trg_ecom_settings_ts BEFORE UPDATE ON template.ecom_settings FOR EACH ROW EXECUTE FUNCTION template.ecom_set_updated_at();
CREATE TRIGGER trg_ecom_pg_ts BEFORE UPDATE ON template.ecom_payment_gateways FOR EACH ROW EXECUTE FUNCTION template.ecom_set_updated_at();
CREATE TRIGGER trg_ecom_spm_ts BEFORE UPDATE ON template.ecom_saved_payment_methods FOR EACH ROW EXECUTE FUNCTION template.ecom_set_updated_at();
CREATE TRIGGER trg_ecom_nt_ts BEFORE UPDATE ON template.ecom_notification_templates FOR EACH ROW EXECUTE FUNCTION template.ecom_set_updated_at();
CREATE TRIGGER trg_ecom_cart_ts BEFORE UPDATE ON template.ecom_cart FOR EACH ROW EXECUTE FUNCTION template.ecom_set_updated_at();
CREATE TRIGGER trg_ecom_addresses_ts BEFORE UPDATE ON template.ecom_addresses FOR EACH ROW EXECUTE FUNCTION template.ecom_set_updated_at();

-- 2. Product lower_name auto-fill
CREATE OR REPLACE FUNCTION template.products_set_lower_names()
RETURNS TRIGGER AS $$
BEGIN
  NEW.lower_name_ar = LOWER(NEW.name_ar);
  NEW.lower_name_en = LOWER(COALESCE(NEW.name_en, ''));
  RETURN NEW;
END; $$ LANGUAGE plpgsql;

CREATE TRIGGER trg_products_lower BEFORE INSERT OR UPDATE OF name_ar, name_en ON template.products
  FOR EACH ROW EXECUTE FUNCTION template.products_set_lower_names();

-- 3. Full-text search vector
CREATE OR REPLACE FUNCTION template.products_update_search_vector()
RETURNS TRIGGER AS $$
BEGIN
  NEW.search_vector :=
    setweight(to_tsvector('simple', COALESCE(NEW.name_ar, '')), 'A') ||
    setweight(to_tsvector('simple', COALESCE(NEW.name_en, '')), 'A') ||
    setweight(to_tsvector('simple', COALESCE(NEW.description_ar, '')), 'B') ||
    setweight(to_tsvector('simple', COALESCE(NEW.description_en, '')), 'B') ||
    setweight(to_tsvector('simple', COALESCE(NEW.sku, '')), 'C') ||
    setweight(to_tsvector('simple', array_to_string(COALESCE(NEW.tags, '{}'), ' ')), 'C');
  RETURN NEW;
END; $$ LANGUAGE plpgsql;

CREATE TRIGGER trg_products_search_vector
  BEFORE INSERT OR UPDATE OF name_ar, name_en, description_ar, description_en, sku, tags
  ON template.products FOR EACH ROW EXECUTE FUNCTION template.products_update_search_vector();

-- 4. Auto-update product rating after review
CREATE OR REPLACE FUNCTION template.ecom_update_product_rating()
RETURNS TRIGGER AS $$
DECLARE v_pid uuid; v_stats RECORD;
BEGIN
  v_pid = COALESCE(NEW.product_id, OLD.product_id);
  SELECT COUNT(*) as cnt, COALESCE(AVG(rating),0) as avg_r,
    COUNT(*) FILTER (WHERE rating=5) as s5, COUNT(*) FILTER (WHERE rating=4) as s4,
    COUNT(*) FILTER (WHERE rating=3) as s3, COUNT(*) FILTER (WHERE rating=2) as s2,
    COUNT(*) FILTER (WHERE rating=1) as s1
  INTO v_stats FROM template.ecom_reviews WHERE product_id=v_pid AND is_approved=true;
  UPDATE template.products SET rating=ROUND(v_stats.avg_r::numeric,2), rating_count=v_stats.cnt,
    reviews_count=v_stats.cnt, five_star=v_stats.s5, four_star=v_stats.s4,
    three_star=v_stats.s3, two_star=v_stats.s2, one_star=v_stats.s1
  WHERE id=v_pid;
  RETURN COALESCE(NEW, OLD);
END; $$ LANGUAGE plpgsql;

CREATE TRIGGER trg_review_rating AFTER INSERT OR UPDATE OR DELETE ON template.ecom_reviews
  FOR EACH ROW EXECUTE FUNCTION template.ecom_update_product_rating();

-- 5. Auto-create ecom profiles on user insert
CREATE OR REPLACE FUNCTION template.ecom_auto_create_profile()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.role = 'customer' THEN
    INSERT INTO template.ecom_customer_profiles (user_id) VALUES (NEW.id) ON CONFLICT DO NOTHING;
  END IF;
  IF NEW.role = 'delivery_agent' THEN
    INSERT INTO template.ecom_delivery_profiles (user_id) VALUES (NEW.id) ON CONFLICT DO NOTHING;
  END IF;
  RETURN NEW;
END; $$ LANGUAGE plpgsql;

CREATE TRIGGER trg_auto_ecom_profile AFTER INSERT ON template.users
  FOR EACH ROW EXECUTE FUNCTION template.ecom_auto_create_profile();

-- 6. Order status push notification
CREATE OR REPLACE FUNCTION template.ecom_notify_order_status()
RETURNS TRIGGER AS $$
DECLARE v_tmpl RECORD; v_cust RECORD; v_title text; v_body text;
BEGIN
  IF OLD.order_status = NEW.order_status THEN RETURN NEW; END IF;
  SELECT * INTO v_tmpl FROM template.ecom_notification_templates
    WHERE type='order_'||NEW.order_status AND is_active=true LIMIT 1;
  IF NOT FOUND THEN RETURN NEW; END IF;
  SELECT * INTO v_cust FROM template.ecom_customer_profiles WHERE user_id=NEW.user_id;
  v_title := REPLACE(COALESCE(v_tmpl.title_ar,''),'{{order_number}}',NEW.order_number);
  v_body := REPLACE(COALESCE(v_tmpl.body_ar,''),'{{order_number}}',NEW.order_number);
  INSERT INTO template.notifications (user_id,type,title,message,data,is_read)
    VALUES (NEW.user_id,'order_'||NEW.order_status,v_title,v_body,
      jsonb_build_object('order_id',NEW.id,'order_number',NEW.order_number),false);
  IF v_cust.device_token IS NOT NULL AND v_cust.notifications_enabled THEN
    PERFORM net.http_post(
      url:=current_setting('app.supabase_url')||'/functions/v1/send-push',
      headers:=jsonb_build_object('Content-Type','application/json',
        'Authorization','Bearer '||current_setting('app.service_role_key')),
      body:=jsonb_build_object('token',v_cust.device_token,
        'title',v_title,'body',v_body,'data',jsonb_build_object('order_id',NEW.id)));
  END IF;
  RETURN NEW;
END; $$ LANGUAGE plpgsql;

CREATE TRIGGER trg_order_push AFTER UPDATE OF order_status ON template.ecom_orders
  FOR EACH ROW EXECUTE FUNCTION template.ecom_notify_order_status();

-- 7. Auto-update order payment status from transactions
CREATE OR REPLACE FUNCTION template.ecom_update_order_payment_status()
RETURNS TRIGGER AS $$
DECLARE v_total_paid numeric(12,2); v_total_refunded numeric(12,2); v_order_total numeric(12,2);
BEGIN
  IF NEW.status != 'completed' THEN RETURN NEW; END IF;
  SELECT total_amount INTO v_order_total FROM template.ecom_orders WHERE id = NEW.order_id;
  SELECT COALESCE(SUM(amount),0) INTO v_total_paid
    FROM template.ecom_payment_transactions
    WHERE order_id=NEW.order_id AND transaction_type='charge' AND status='completed';
  SELECT COALESCE(SUM(amount),0) INTO v_total_refunded
    FROM template.ecom_payment_transactions
    WHERE order_id=NEW.order_id AND transaction_type IN ('refund','partial_refund') AND status='completed';
  UPDATE template.ecom_orders SET payment_status = CASE
    WHEN v_total_refunded >= v_total_paid THEN 'refunded'
    WHEN v_total_refunded > 0 THEN 'partially_refunded'
    WHEN v_total_paid >= v_order_total THEN 'paid'
    ELSE 'unpaid' END
  WHERE id = NEW.order_id;
  RETURN NEW;
END; $$ LANGUAGE plpgsql;

CREATE TRIGGER trg_payment_status AFTER INSERT OR UPDATE OF status ON template.ecom_payment_transactions
  FOR EACH ROW EXECUTE FUNCTION template.ecom_update_order_payment_status();

-- 8. Order status transition validation
CREATE OR REPLACE FUNCTION template.ecom_validate_order_status_transition()
RETURNS TRIGGER AS $$
DECLARE
  v_valid_transitions jsonb := '{
    "pending": ["confirmed","cancelled"],
    "confirmed": ["processing","cancelled"],
    "processing": ["ready_for_pickup","out_for_delivery","cancelled"],
    "ready_for_pickup": ["out_for_delivery","delivered","cancelled"],
    "out_for_delivery": ["delivered","failed","cancelled"],
    "delivered": ["returned","refunded"],
    "failed": ["pending","cancelled"],
    "cancelled": [],
    "refunded": [],
    "returned": ["refunded"]
  }'::jsonb;
  v_allowed jsonb;
BEGIN
  IF OLD.order_status = NEW.order_status THEN RETURN NEW; END IF;
  v_allowed := v_valid_transitions->OLD.order_status;
  IF v_allowed IS NULL OR NOT v_allowed ? NEW.order_status THEN
    RAISE EXCEPTION 'Invalid order status transition: % → %', OLD.order_status, NEW.order_status;
  END IF;
  RETURN NEW;
END; $$ LANGUAGE plpgsql;

CREATE TRIGGER trg_order_status_transition
  BEFORE UPDATE OF order_status ON template.ecom_orders
  FOR EACH ROW EXECUTE FUNCTION template.ecom_validate_order_status_transition();

-- 9. Sync primary category to products.category_id
CREATE OR REPLACE FUNCTION template.ecom_sync_primary_category()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.is_primary THEN
    UPDATE template.products SET category_id = NEW.category_id WHERE id = NEW.product_id;
    UPDATE template.product_category_assignments
      SET is_primary = false
      WHERE product_id = NEW.product_id AND category_id != NEW.category_id AND is_primary = true;
  END IF;
  RETURN NEW;
END; $$ LANGUAGE plpgsql;

CREATE TRIGGER trg_sync_primary_cat
  AFTER INSERT OR UPDATE OF is_primary ON template.product_category_assignments
  FOR EACH ROW WHEN (NEW.is_primary = true)
  EXECUTE FUNCTION template.ecom_sync_primary_category();

-- 10. Award points on delivery
CREATE OR REPLACE FUNCTION template.ecom_award_points_on_delivery()
RETURNS TRIGGER AS $$
DECLARE v_settings RECORD; v_earned integer;
BEGIN
  IF OLD.order_status = NEW.order_status THEN RETURN NEW; END IF;
  IF NEW.order_status != 'delivered' THEN RETURN NEW; END IF;
  SELECT * INTO v_settings FROM template.ecom_settings LIMIT 1;
  IF NOT COALESCE(v_settings.is_points_enabled, false) THEN RETURN NEW; END IF;
  IF COALESCE(v_settings.points_per_purchase, 0) = 0 THEN RETURN NEW; END IF;
  v_earned := FLOOR(NEW.total_amount * v_settings.points_per_purchase);
  IF v_earned > 0 THEN
    UPDATE template.ecom_customer_profiles SET points = points + v_earned WHERE user_id = NEW.user_id;
  END IF;
  RETURN NEW;
END; $$ LANGUAGE plpgsql;

CREATE TRIGGER trg_award_points_delivery
  AFTER UPDATE OF order_status ON template.ecom_orders
  FOR EACH ROW WHEN (NEW.order_status = 'delivered')
  EXECUTE FUNCTION template.ecom_award_points_on_delivery();

-- 11. Award points on review
CREATE OR REPLACE FUNCTION template.ecom_award_points_on_review()
RETURNS TRIGGER AS $$
DECLARE v_settings RECORD; v_earned integer;
BEGIN
  SELECT * INTO v_settings FROM template.ecom_settings LIMIT 1;
  IF NOT COALESCE(v_settings.is_points_enabled, false) THEN RETURN NEW; END IF;
  IF COALESCE(v_settings.points_per_review, 0) = 0 THEN RETURN NEW; END IF;
  v_earned := FLOOR(v_settings.points_per_review);
  UPDATE template.ecom_customer_profiles SET points = points + v_earned WHERE user_id = NEW.user_id;
  RETURN NEW;
END; $$ LANGUAGE plpgsql;

CREATE TRIGGER trg_award_points_review
  AFTER INSERT ON template.ecom_reviews
  FOR EACH ROW EXECUTE FUNCTION template.ecom_award_points_on_review();
```

### 4.4 Post-Auth User Provisioning (public schema)

```sql
CREATE OR REPLACE FUNCTION public.handle_ecom_new_auth_user()
RETURNS TRIGGER AS $$
DECLARE v_tenant_id uuid; v_schema text;
BEGIN
  IF NEW.raw_user_meta_data->>'source' != 'ecommerce_app' THEN RETURN NEW; END IF;
  v_tenant_id := (NEW.raw_user_meta_data->>'tenant_id')::uuid;
  SELECT schema_name INTO v_schema FROM public.tenants WHERE id = v_tenant_id;
  IF v_schema IS NULL THEN RETURN NEW; END IF;

  INSERT INTO public.user_tenant_mapping (user_id, tenant_id, role, is_active)
    VALUES (NEW.id, v_tenant_id, 'customer', true) ON CONFLICT DO NOTHING;

  EXECUTE format(
    'INSERT INTO %I.users (auth_user_id, email, full_name, role, phone)
     VALUES ($1, $2, $3, ''customer'', $4) ON CONFLICT (auth_user_id) DO NOTHING',
    v_schema
  ) USING NEW.id, COALESCE(NEW.email,''), COALESCE(NEW.raw_user_meta_data->>'full_name',''), NEW.phone;

  RETURN NEW;
END; $$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE TRIGGER on_ecom_auth_user_created AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_ecom_new_auth_user();
```

### 4.5 RPC Functions (7 total)

#### `ecom_validate_coupon`

```sql
CREATE OR REPLACE FUNCTION template.ecom_validate_coupon(
  p_code text, p_user_id uuid, p_order_total numeric
) RETURNS jsonb AS $$
DECLARE v_c RECORD; v_usage int; v_disc numeric(12,2);
BEGIN
  SELECT * INTO v_c FROM template.ecom_coupons WHERE code=p_code AND is_active=true
    AND (start_date IS NULL OR start_date<=now()) AND (end_date IS NULL OR end_date>=now())
    AND (usage_limit=-1 OR usage_count<usage_limit);
  IF NOT FOUND THEN RETURN '{"valid":false,"error":"Invalid or expired coupon"}'::jsonb; END IF;
  SELECT COUNT(*) INTO v_usage FROM template.ecom_coupon_usage WHERE coupon_id=v_c.id AND user_id=p_user_id;
  IF v_usage >= v_c.per_user_limit THEN RETURN '{"valid":false,"error":"Usage limit reached"}'::jsonb; END IF;
  IF p_order_total < COALESCE(v_c.minimum_order_amount,0) THEN
    RETURN jsonb_build_object('valid',false,'error','Min order: '||v_c.minimum_order_amount); END IF;
  IF v_c.discount_type='percentage' THEN
    v_disc := LEAST(p_order_total*(v_c.discount_value/100),COALESCE(v_c.maximum_discount,p_order_total));
  ELSE v_disc := LEAST(v_c.discount_value,p_order_total); END IF;
  RETURN jsonb_build_object('valid',true,'coupon_id',v_c.id,'discount_type',v_c.discount_type,
    'discount_value',v_c.discount_value,'calculated_discount',v_disc);
END; $$ LANGUAGE plpgsql;
```

#### `ecom_create_order`

```sql
CREATE OR REPLACE FUNCTION template.ecom_create_order(
  p_user_id uuid, p_items jsonb, p_shipping_address jsonb,
  p_branch_id uuid DEFAULT NULL, p_fulfillment_type text DEFAULT 'delivery',
  p_payment_method text DEFAULT 'cash', p_coupon_code text DEFAULT NULL,
  p_customer_note text DEFAULT '', p_points_to_use integer DEFAULT 0
) RETURNS jsonb AS $$
DECLARE
  v_oid uuid := gen_random_uuid();
  v_onum text;
  v_item RECORD; v_prod RECORD; v_coupon RECORD; v_settings RECORD; v_branch RECORD;
  v_sub numeric(12,2) := 0; v_cnt int := 0;
  v_cdis numeric(12,2) := 0; v_pdis numeric(12,2) := 0;
  v_tax numeric(12,2) := 0; v_ship numeric(12,2) := 0;
  v_total numeric(12,2) := 0;
  v_up numeric(12,2); v_lt numeric(12,2);
BEGIN
  SELECT * INTO v_settings FROM template.ecom_settings LIMIT 1;
  v_onum := COALESCE(v_settings.order_number_prefix, 'ORD') || '-' ||
    LPAD(nextval(current_schema() || '.ecom_order_number_seq')::text, 6, '0');

  FOR v_item IN SELECT * FROM jsonb_to_recordset(p_items)
    AS x(product_id uuid, quantity integer, variation_id text)
  LOOP
    SELECT * INTO v_prod FROM template.products
      WHERE id=v_item.product_id AND is_active=true AND is_deleted=false
      FOR UPDATE;
    IF NOT FOUND THEN
      RETURN jsonb_build_object('success',false,'error','Product not found: '||v_item.product_id);
    END IF;
    IF v_prod.stock_quantity < v_item.quantity THEN
      RETURN jsonb_build_object('success',false,'error',
        'Insufficient stock: '||v_prod.name_ar||' (avail: '||v_prod.stock_quantity||')');
    END IF;

    v_up := CASE WHEN v_prod.on_sale AND v_prod.sale_price IS NOT NULL
      THEN v_prod.sale_price ELSE v_prod.price END;
    v_lt := v_up * v_item.quantity;
    v_sub := v_sub + v_lt; v_cnt := v_cnt + v_item.quantity;

    INSERT INTO template.ecom_order_items (order_id,product_id,product_name_ar,product_name_en,
      product_image,sku,unit_price,sale_price,quantity,line_total,variation_id,branch_id)
    VALUES (v_oid,v_prod.id,v_prod.name_ar,v_prod.name_en,v_prod.thumbnail,v_prod.sku,
      v_prod.price, CASE WHEN v_prod.on_sale THEN v_prod.sale_price END,
      v_item.quantity,v_lt,v_item.variation_id,p_branch_id);

    UPDATE template.products SET stock_quantity=stock_quantity-v_item.quantity,
      sold_quantity=COALESCE(sold_quantity,0)+v_item.quantity,
      is_out_of_stock=(stock_quantity-v_item.quantity<=0)
    WHERE id=v_prod.id;
  END LOOP;

  -- Coupon
  IF p_coupon_code IS NOT NULL THEN
    SELECT * INTO v_coupon FROM template.ecom_coupons WHERE code=p_coupon_code AND is_active=true
      AND (start_date IS NULL OR start_date<=now()) AND (end_date IS NULL OR end_date>=now())
      AND (usage_limit=-1 OR usage_count<usage_limit);
    IF FOUND AND v_sub >= COALESCE(v_coupon.minimum_order_amount,0) THEN
      IF v_coupon.discount_type='percentage' THEN
        v_cdis := LEAST(v_sub*(v_coupon.discount_value/100),COALESCE(v_coupon.maximum_discount,v_sub));
      ELSE v_cdis := LEAST(v_coupon.discount_value,v_sub); END IF;
      UPDATE template.ecom_coupons SET usage_count=usage_count+1 WHERE id=v_coupon.id;
      INSERT INTO template.ecom_coupon_usage (coupon_id,user_id,order_id,discount_amount)
        VALUES (v_coupon.id,p_user_id,v_oid,v_cdis);
    END IF;
  END IF;

  -- Points
  IF p_points_to_use>0 AND COALESCE(v_settings.is_points_enabled,false) THEN
    v_pdis := p_points_to_use/NULLIF(v_settings.points_to_currency_rate,0);
    v_pdis := LEAST(v_pdis, v_sub-v_cdis);
    UPDATE template.ecom_customer_profiles SET points=points-p_points_to_use
      WHERE user_id=p_user_id AND points>=p_points_to_use;
  END IF;

  -- Tax & Shipping
  v_tax := (v_sub-v_cdis-v_pdis)*COALESCE(v_settings.tax_rate,0);
  IF p_fulfillment_type='delivery' AND p_branch_id IS NOT NULL THEN
    SELECT * INTO v_branch FROM template.ecom_branches WHERE id=p_branch_id;
    IF FOUND THEN
      v_ship := COALESCE(v_branch.delivery_fee,0);
      IF v_branch.free_delivery_threshold>0 AND v_sub>=v_branch.free_delivery_threshold THEN v_ship:=0; END IF;
    END IF;
  ELSIF p_fulfillment_type='delivery' THEN
    v_ship := COALESCE(v_settings.default_shipping_cost,0);
  END IF;
  v_total := v_sub-v_cdis-v_pdis+v_tax+v_ship;

  INSERT INTO template.ecom_orders (id,order_number,user_id,subtotal,shipping_amount,
    tax_rate,tax_amount,coupon_id,coupon_code,coupon_discount,points_used,points_discount,
    total_discount,total_amount,shipping_address,fulfillment_type,branch_id,
    branch_name_ar,payment_method,item_count,customer_note,activities)
  VALUES (v_oid,v_onum,p_user_id,v_sub,v_ship,COALESCE(v_settings.tax_rate,0),v_tax,
    v_coupon.id,p_coupon_code,v_cdis,p_points_to_use,v_pdis,v_cdis+v_pdis,v_total,
    p_shipping_address,p_fulfillment_type,p_branch_id,
    (SELECT name_ar FROM template.ecom_branches WHERE id=p_branch_id),
    p_payment_method,v_cnt,p_customer_note,
    jsonb_build_array(jsonb_build_object('status','pending','timestamp',now()::text,'note','Order placed')));

  UPDATE template.ecom_customer_profiles SET total_orders=total_orders+1,total_spent=total_spent+v_total
    WHERE user_id=p_user_id;
  DELETE FROM template.ecom_cart WHERE user_id=p_user_id;

  RETURN jsonb_build_object('success',true,'order_id',v_oid,'order_number',v_onum,'total_amount',v_total);
END; $$ LANGUAGE plpgsql;
```

#### `ecom_cancel_order`

```sql
CREATE OR REPLACE FUNCTION template.ecom_cancel_order(
  p_order_id uuid, p_user_id uuid, p_reason text DEFAULT ''
) RETURNS jsonb AS $$
DECLARE v_order RECORD; v_item RECORD;
BEGIN
  SELECT * INTO v_order FROM template.ecom_orders WHERE id = p_order_id AND user_id = p_user_id;
  IF NOT FOUND THEN RETURN '{"success":false,"error":"Order not found"}'::jsonb; END IF;
  IF v_order.order_status NOT IN ('pending','confirmed') THEN
    RETURN jsonb_build_object('success',false,'error','Cannot cancel order in status: '||v_order.order_status); END IF;

  FOR v_item IN SELECT * FROM template.ecom_order_items WHERE order_id = p_order_id LOOP
    UPDATE template.products SET stock_quantity = stock_quantity + v_item.quantity,
      sold_quantity = GREATEST(COALESCE(sold_quantity,0) - v_item.quantity, 0), is_out_of_stock = false
    WHERE id = v_item.product_id;
  END LOOP;

  IF v_order.coupon_id IS NOT NULL THEN
    UPDATE template.ecom_coupons SET usage_count = GREATEST(usage_count-1,0) WHERE id = v_order.coupon_id;
    DELETE FROM template.ecom_coupon_usage WHERE order_id = p_order_id AND coupon_id = v_order.coupon_id;
  END IF;

  IF v_order.points_used > 0 THEN
    UPDATE template.ecom_customer_profiles SET points = points + v_order.points_used WHERE user_id = p_user_id;
  END IF;

  UPDATE template.ecom_orders SET order_status = 'cancelled', cancelled_at = now(),
    activities = activities || jsonb_build_array(jsonb_build_object(
      'status','cancelled','timestamp',now()::text,'note',COALESCE(p_reason,'Cancelled by customer')))
  WHERE id = p_order_id;

  UPDATE template.ecom_customer_profiles SET total_orders = GREATEST(total_orders-1,0),
    total_spent = GREATEST(total_spent - v_order.total_amount, 0) WHERE user_id = p_user_id;

  RETURN '{"success":true}'::jsonb;
END; $$ LANGUAGE plpgsql;
```

#### `ecom_get_category_tree`

```sql
CREATE OR REPLACE FUNCTION template.ecom_get_category_tree(p_branch_id uuid DEFAULT NULL)
RETURNS jsonb AS $$
  WITH RECURSIVE tree AS (
    SELECT id, parent_id, name_ar, name_en, description_ar, description_en,
           image_media_id, is_featured, is_active, priority, number_of_products, 0 as depth
    FROM template.product_categories
    WHERE parent_id IS NULL AND is_active = true
      AND (p_branch_id IS NULL OR NOT is_branch_specific OR p_branch_id = ANY(available_branches))
    UNION ALL
    SELECT c.id, c.parent_id, c.name_ar, c.name_en, c.description_ar, c.description_en,
           c.image_media_id, c.is_featured, c.is_active, c.priority, c.number_of_products, t.depth+1
    FROM template.product_categories c JOIN tree t ON c.parent_id = t.id WHERE c.is_active = true
  )
  SELECT jsonb_agg(row_to_json(tree) ORDER BY depth, priority) FROM tree;
$$ LANGUAGE sql;
```

#### `ecom_get_recommendations`

```sql
CREATE OR REPLACE FUNCTION template.ecom_get_recommendations(
  p_product_id uuid DEFAULT NULL, p_user_id uuid DEFAULT NULL,
  p_type text DEFAULT 'related', p_limit integer DEFAULT 10
) RETURNS jsonb AS $$
DECLARE v_result jsonb;
BEGIN
  CASE p_type
    WHEN 'frequently_bought_together' THEN
      SELECT jsonb_agg(row_to_json(p)) INTO v_result FROM (
        SELECT DISTINCT pr.id, pr.name_ar, pr.name_en, pr.price, pr.sale_price,
               pr.thumbnail, pr.on_sale, pr.rating, COUNT(*) as co_occurrence
        FROM template.ecom_order_items oi1
        JOIN template.ecom_order_items oi2 ON oi1.order_id = oi2.order_id AND oi1.product_id != oi2.product_id
        JOIN template.products pr ON pr.id = oi2.product_id
        WHERE oi1.product_id = p_product_id AND pr.is_active = true AND pr.is_deleted = false
        GROUP BY pr.id ORDER BY co_occurrence DESC LIMIT p_limit) p;
    WHEN 'related' THEN
      SELECT jsonb_agg(row_to_json(p)) INTO v_result FROM (
        SELECT DISTINCT pr.id, pr.name_ar, pr.name_en, pr.price, pr.sale_price, pr.thumbnail, pr.on_sale, pr.rating
        FROM template.product_category_assignments pca1
        JOIN template.product_category_assignments pca2 ON pca1.category_id = pca2.category_id
        JOIN template.products pr ON pr.id = pca2.product_id
        WHERE pca1.product_id = p_product_id AND pca2.product_id != p_product_id
          AND pr.is_active = true AND pr.is_deleted = false
        ORDER BY pr.rating DESC, pr.sold_quantity DESC LIMIT p_limit) p;
    WHEN 'trending' THEN
      SELECT jsonb_agg(row_to_json(p)) INTO v_result FROM (
        SELECT pr.id, pr.name_ar, pr.name_en, pr.price, pr.sale_price, pr.thumbnail, pr.on_sale, pr.rating,
               SUM(oi.quantity) as recent_sales
        FROM template.ecom_order_items oi
        JOIN template.ecom_orders o ON o.id = oi.order_id
        JOIN template.products pr ON pr.id = oi.product_id
        WHERE o.order_date >= now() - interval '30 days' AND o.order_status NOT IN ('cancelled','refunded')
          AND pr.is_active = true AND pr.is_deleted = false
        GROUP BY pr.id ORDER BY recent_sales DESC LIMIT p_limit) p;
    WHEN 'personalized' THEN
      SELECT jsonb_agg(row_to_json(p)) INTO v_result FROM (
        SELECT DISTINCT pr.id, pr.name_ar, pr.name_en, pr.price, pr.sale_price, pr.thumbnail, pr.on_sale, pr.rating
        FROM template.ecom_order_items oi
        JOIN template.ecom_orders o ON o.id = oi.order_id
        JOIN template.product_category_assignments pca1 ON pca1.product_id = oi.product_id
        JOIN template.product_category_assignments pca2 ON pca2.category_id = pca1.category_id
        JOIN template.products pr ON pr.id = pca2.product_id
        WHERE o.user_id = p_user_id AND pr.is_active = true AND pr.is_deleted = false
          AND pr.id NOT IN (SELECT product_id FROM template.ecom_order_items oi2
            JOIN template.ecom_orders o2 ON o2.id = oi2.order_id WHERE o2.user_id = p_user_id)
        ORDER BY pr.rating DESC LIMIT p_limit) p;
  END CASE;
  RETURN COALESCE(v_result, '[]'::jsonb);
END; $$ LANGUAGE plpgsql;
```

#### `ecom_popular_searches`

```sql
CREATE OR REPLACE FUNCTION template.ecom_popular_searches(p_limit integer DEFAULT 10)
RETURNS jsonb AS $$
  SELECT jsonb_agg(row_to_json(s)) FROM (
    SELECT normalized_query as query, COUNT(*) as search_count
    FROM template.ecom_search_analytics WHERE created_at >= now() - interval '7 days'
    GROUP BY normalized_query ORDER BY search_count DESC LIMIT p_limit
  ) s;
$$ LANGUAGE sql;
```

### 4.6 Seed Data

```sql
-- Default settings (singleton)
INSERT INTO template.ecom_settings (
  id, tax_rate, default_shipping_cost, free_shipping_threshold,
  currency_code, currency_symbol, currency_name_ar, currency_name_en,
  is_ecommerce_enabled, order_number_prefix
) VALUES (
  '00000000-0000-0000-0000-000000000001',
  0, 0, 0, 'IQD', 'د.ع', 'دينار عراقي', 'Iraqi Dinar', true, 'ORD'
) ON CONFLICT DO NOTHING;

-- Default COD payment gateway
INSERT INTO template.ecom_payment_gateways (
  gateway_code, display_name_ar, display_name_en, is_active, is_default, sort_order
) VALUES (
  'cod', 'الدفع عند الاستلام', 'Cash on Delivery', true, true, 0
) ON CONFLICT (gateway_code) DO NOTHING;
```

### 4.7 Realtime Publication

```sql
ALTER PUBLICATION supabase_realtime ADD TABLE template.ecom_orders;
ALTER PUBLICATION supabase_realtime ADD TABLE template.ecom_delivery_assignments;
ALTER PUBLICATION supabase_realtime ADD TABLE template.ecom_cart;
-- Auto-cloned to tenant schemas by clone_schema
```

### 4.8 Tenant Provisioning

`clone_schema` (verified compatible) handles all cloning: tables, sequences, RPCs, triggers, indexes, RLS, realtime, grants. Call with seed data:

```sql
SELECT public.clone_schema(
  'template', 'tenant_xxx', true,
  ARRAY['teams','ticket_priorities','ticket_categories','ecom_settings','ecom_payment_gateways']
);
```

### 4.9 Soft Delete Convention

All product queries **MUST** include `WHERE is_deleted = false`. Soft delete does not cascade to FKs — orphaned favorites/cart items filtered at query time.

---

## 5. AUTHENTICATION & PUSH NOTIFICATIONS

### 5.1 Auth Methods

| Method               | Who                  | Notes                                |
| -------------------- | -------------------- | ------------------------------------ |
| Phone OTP (WhatsApp) | Customers            | Primary — §5.2 flow                  |
| Email/Password       | Delivery agents      | `signInWithPassword` (admin-created) |
| Google OAuth         | Customers (optional) | `signInWithOAuth(provider:'google')` |

Additional API routes: `POST /auth/login-email`, `POST /auth/register-email`, `POST /auth/google`, `POST /auth/forgot-password`. Same `handle_ecom_new_auth_user` trigger (§4.4) handles all. Delivery agent registration is admin-initiated (HSA panel), not self-service.

### 5.2 Phone OTP Flow

```
1. Flutter → POST /api/ecommerce/auth/request-otp { phone, tenant_id }
2. HSA API validates phone → calls supabase.auth.signInWithOtp({ phone })
3. Supabase generates OTP → custom SMS hook intercepts
4. Hook calls whatsapp-send edge function → WhatsApp delivers OTP
5. Flutter → supabase.auth.verifyOtp({ phone, token, type: sms })
6. Supabase creates auth.users → trigger provisions tenant user + profile
7. Flutter receives Supabase JWT session
```

### 5.3 Edge Function: `sms-otp-hook`

```typescript
// supabase/functions/sms-otp-hook/index.ts
import { serve } from "https://deno.land/std@0.208.0/http/server.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

serve(async (req) => {
  const payload = await req.json();
  const phone = payload.user?.phone;
  const otp = payload.sms?.otp;
  if (!phone || !otp) return new Response("Missing data", { status: 400 });

  const tenantId = payload.user?.user_metadata?.tenant_id;
  const message = `🔐 رمز التحقق: *${otp}*\nلا تشاركه. صالح 5 دقائق.`;

  await fetch(`${SUPABASE_URL}/functions/v1/whatsapp-send`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`,
    },
    body: JSON.stringify({
      tenant_id: tenantId,
      phone_number: phone,
      message,
      message_type: "text",
      store_message: false,
    }),
  });
  return new Response(JSON.stringify({ success: true }), { status: 200 });
});
```

**Supabase config:**

```toml
[auth.sms]
enabled = true
provider = "hook"
hook_url = "https://<ref>.supabase.co/functions/v1/sms-otp-hook"
hook_secret = "<secret>"
```

### 5.4 HSA API: Request OTP

```typescript
// apps/admin/app/api/ecommerce/auth/request-otp/route.ts
export async function POST(request: Request) {
  const { phone, tenant_id } = await request.json();
  const { error } = await supabase.auth.signInWithOtp({
    phone,
    options: { data: { tenant_id, source: "ecommerce_app" } },
  });
  // Return success/error
}
```

### 5.5 Push Notifications — Expo Push via Edge Function

**Architecture:** Supabase Database Webhooks → Edge Function → Expo Push API (handles FCM + APNs).

```
1. Order status changes → trigger inserts into notifications table
2. Supabase Database Webhook fires on notifications INSERT
3. Webhook calls send-push edge function
4. Edge function calls Expo Push API
5. Flutter stores Expo push token (not FCM token)
```

**Edge function `send-push`:**

```typescript
// supabase/functions/send-push/index.ts
Deno.serve(async (req) => {
  const { token, title, body, data } = await req.json();
  const res = await fetch("https://exp.host/--/api/v2/push/send", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${Deno.env.get("EXPO_ACCESS_TOKEN")}`,
    },
    body: JSON.stringify({ to: token, sound: "default", title, body, data }),
  });
  return new Response(JSON.stringify(await res.json()), {
    headers: { "Content-Type": "application/json" },
  });
});
```

### 5.6 Supabase Realtime

| Table                       | Use Case          | Subscriber               |
| --------------------------- | ----------------- | ------------------------ |
| `ecom_orders`               | Order status      | Customer, delivery agent |
| `ecom_delivery_assignments` | Assignment status | Delivery agent           |
| `ecom_cart`                 | Cross-device sync | Customer                 |

```dart
Supabase.instance.client.channel('order-$orderId')
  .onPostgresChanges(
    event: PostgresChangeEvent.update,
    schema: TenantConfig.current.schemaName,
    table: 'ecom_orders',
    filter: PostgresChangeFilter(
      type: PostgresChangeFilterType.eq, column: 'id', value: orderId),
    callback: (payload) { /* update UI */ },
  ).subscribe();
```

---

## 6. HSA API ROUTES, MIDDLEWARE & CONTRACTS

### 6.1 `withEcommerceContext` Middleware

Built on existing `withSchemaContext` from `apps/admin/lib/api/with-schema-context.ts`:

```typescript
// apps/admin/lib/api/with-ecommerce-context.ts
export function withEcommerceContext(
  handler: EcomApiHandler,
  options: { requireAuth?: boolean } = {},
) {
  return async (request, params) => {
    // 1. Resolve tenant from x-tenant-id header or JWT user_metadata.tenant_id
    const tenantId =
      request.headers.get("x-tenant-id") ||
      session?.user?.user_metadata?.tenant_id;
    if (!tenantId) return error(400, "MISSING_TENANT");

    // 2. Look up schema
    const { data: tenant } = await supabase
      .from("tenants")
      .select("schema_name, is_active")
      .eq("id", tenantId)
      .single();
    if (!tenant?.is_active) return error(403, "TENANT_INACTIVE");

    // 3. Validate ecom module enabled
    const { data: settings } = await supabaseAdmin
      .from(`${tenant.schema_name}.ecom_settings`)
      .select("is_ecommerce_enabled")
      .single();
    if (!settings?.is_ecommerce_enabled) return error(403, "ECOM_NOT_ENABLED");

    // 4. If auth required, validate JWT
    let userId = null;
    if (options.requireAuth) {
      const session = await getSession(request);
      if (!session) return error(401, "UNAUTHORIZED");
      userId = session.user.id;
    }

    // 5. Call handler with context
    return handler(
      request,
      { tenantId, schemaName: tenant.schema_name, userId },
      params,
    );
  };
}
```

### 6.2 Error Response Contract

```typescript
// Success
{ "success": true, "data": { ... }, "message"?: "..." }

// List with pagination
{ "success": true, "data": [...], "pagination": { "page": 1, "per_page": 20, "total": 150, "total_pages": 8 } }

// Error
{ "success": false, "error": { "code": "VALIDATION_ERROR", "message": "...", "details"?: [...] } }
```

Error codes: `VALIDATION_ERROR`, `UNAUTHORIZED`, `FORBIDDEN`, `NOT_FOUND`, `CONFLICT`, `RATE_LIMITED`, `INTERNAL_ERROR`, `INSUFFICIENT_STOCK`, `INVALID_COUPON`, `ORDER_CANCELLED`.

### 6.3 Pagination Contract — Offset-Based

**Request:** `GET /products?page=1&per_page=20&sort=created_at&order=desc`

**Response:**

```json
{
  "success": true,
  "data": [...],
  "pagination": { "page": 1, "per_page": 20, "total": 150, "total_pages": 8, "has_next": true, "has_prev": false }
}
```

### 6.4 Rate Limiting

Uses existing HSA `apps/admin/lib/security/rate-limiter.ts`. Add ecom-specific profiles:

```typescript
ecomPublic: { limit: 200, windowMs: 60 * 1000 },    // 200 req/min for browsing
ecomAuth: { limit: 60, windowMs: 60 * 1000 },        // 60 req/min authenticated
ecomOtp: { limit: 3, windowMs: 60 * 60 * 1000 },     // 3 OTP per hour
ecomCheckout: { limit: 10, windowMs: 60 * 1000 },     // 10 checkout attempts/min
```

### 6.5 CORS

```typescript
const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, x-tenant-id",
};
```

### 6.6 Data Access Strategy — Hybrid

**Direct PostgREST** for simple reads/CRUD. **RPCs** for transactional writes and complex queries.

| Endpoint                                                                                                                                              | Query Style                                                                                                   |
| ----------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| `GET /products`                                                                                                                                       | `.select('*').eq().ilike().order().range()`                                                                   |
| `GET /products/[id]`                                                                                                                                  | `.select('*, brand:ecom_brands(*), categories:product_category_assignments(category:product_categories(*))')` |
| `GET /brands`, `/banners`, `/branches`, `/settings`, `/units`, `/attributes`                                                                          | `.select('*').eq('is_active', true)`                                                                          |
| `GET /reviews/product/[id]`                                                                                                                           | `.select('*').eq('product_id', id).order('created_at')`                                                       |
| `GET /user/profile`                                                                                                                                   | `.select('*, ecom_customer_profiles(*)')`                                                                     |
| `GET /orders`                                                                                                                                         | `.select('*').eq('user_id', userId).order('order_date')`                                                      |
| `GET /orders/[id]`                                                                                                                                    | `.select('*, ecom_order_items(*)')`                                                                           |
| `GET /favorites`                                                                                                                                      | `.select('*, product:products(*)')`                                                                           |
| `GET /cart`                                                                                                                                           | `.select('*, ecom_cart_items(*, product:products(*))')`                                                       |
| `POST/PUT/DELETE /user/addresses/*`                                                                                                                   | `.insert()` / `.update()` / `.delete()`                                                                       |
| `POST /reviews`                                                                                                                                       | `.insert()` (trigger handles product stats)                                                                   |
| RPCs: `ecom_create_order`, `ecom_cancel_order`, `ecom_validate_coupon`, `ecom_get_category_tree`, `ecom_get_recommendations`, `ecom_popular_searches` | `.rpc('function_name', params)`                                                                               |

### 6.7 Route Tables

All under `apps/admin/app/api/ecommerce/`.

#### Auth (Public)

| Method | Route               | Description          |
| ------ | ------------------- | -------------------- |
| POST   | `/auth/request-otp` | Send WhatsApp OTP    |
| POST   | `/auth/login-email` | Delivery agent login |
| POST   | `/auth/google`      | Google OAuth         |

#### Products & Catalog (Public — tenant header)

| Method | Route                                  | Description                           |
| ------ | -------------------------------------- | ------------------------------------- |
| GET    | `/products`                            | List (paginated, filterable)          |
| GET    | `/products/[id]`                       | Detail with relations                 |
| GET    | `/products/featured`                   | Featured products                     |
| GET    | `/products/search?q=`                  | Full-text search                      |
| GET    | `/products/trending`                   | Trending (last 30 days)               |
| GET    | `/products/[id]/recommendations?type=` | Related / frequently bought together  |
| GET    | `/categories`                          | Category tree                         |
| GET    | `/categories/[id]/products`            | Products by category                  |
| GET    | `/brands`                              | All active brands                     |
| GET    | `/brands/[id]/products`                | Products by brand                     |
| GET    | `/banners`                             | Active banners                        |
| GET    | `/branches`                            | Active branches                       |
| GET    | `/settings`                            | Ecommerce settings                    |
| GET    | `/company-profile`                     | Tenant identity (name, logo, contact) |
| GET    | `/attributes`                          | Active attributes                     |
| GET    | `/units`                               | Active units                          |
| GET    | `/search/popular`                      | Popular searches                      |

#### User (Authenticated)

| Method | Route                   | Description                  |
| ------ | ----------------------- | ---------------------------- |
| GET    | `/user/profile`         | Customer profile             |
| PUT    | `/user/profile`         | Update profile               |
| PUT    | `/user/device-token`    | Register push token          |
| GET    | `/user/addresses`       | List addresses               |
| POST   | `/user/addresses`       | Create address               |
| PUT    | `/user/addresses/[id]`  | Update address               |
| DELETE | `/user/addresses/[id]`  | Delete address               |
| GET    | `/user/recommendations` | Personalized recommendations |

#### Orders (Authenticated)

| Method | Route                 | Description        |
| ------ | --------------------- | ------------------ |
| POST   | `/orders`             | Create order (RPC) |
| GET    | `/orders`             | List user's orders |
| GET    | `/orders/[id]`        | Order detail       |
| PUT    | `/orders/[id]/cancel` | Cancel if pending  |

#### Cart (Authenticated)

| Method | Route              | Description                        |
| ------ | ------------------ | ---------------------------------- |
| GET    | `/cart`            | Get cart with items                |
| POST   | `/cart/items`      | Add item                           |
| PUT    | `/cart/items/[id]` | Update quantity                    |
| DELETE | `/cart/items/[id]` | Remove item                        |
| DELETE | `/cart`            | Clear cart                         |
| PUT    | `/cart`            | Update meta (branch, coupon, note) |
| POST   | `/cart/checkout`   | Convert cart → order               |

#### Favorites (Authenticated)

| Method | Route                    | Description               |
| ------ | ------------------------ | ------------------------- |
| GET    | `/favorites`             | List with product details |
| POST   | `/favorites`             | Add                       |
| DELETE | `/favorites/[productId]` | Remove                    |

#### Reviews

| Method | Route                   | Auth          | Description     |
| ------ | ----------------------- | ------------- | --------------- |
| GET    | `/reviews/product/[id]` | Tenant header | Product reviews |
| POST   | `/reviews`              | Bearer        | Submit review   |

#### Coupons (Authenticated)

| Method | Route               | Description     |
| ------ | ------------------- | --------------- |
| POST   | `/coupons/validate` | Validate coupon |

#### Support / Tickets (Authenticated → existing HSA ticketing)

| Method | Route                            | Description       |
| ------ | -------------------------------- | ----------------- |
| POST   | `/support/tickets`               | Create ticket     |
| GET    | `/support/tickets`               | List tickets      |
| GET    | `/support/tickets/[id]`          | Detail + messages |
| POST   | `/support/tickets/[id]/messages` | Send message      |

#### Search Analytics

| Method | Route           | Description        |
| ------ | --------------- | ------------------ |
| POST   | `/search/track` | Track search query |

#### Delivery (delivery_agent role)

| Method | Route                              | Description                  |
| ------ | ---------------------------------- | ---------------------------- |
| GET    | `/delivery/profile`                | Agent profile                |
| PUT    | `/delivery/profile`                | Update availability/location |
| GET    | `/delivery/assignments`            | List assignments             |
| PUT    | `/delivery/assignments/[id]`       | Update status                |
| POST   | `/delivery/assignments/[id]/proof` | Upload delivery proof        |

#### Payment (Authenticated)

| Method | Route                            | Auth           | Description      |
| ------ | -------------------------------- | -------------- | ---------------- |
| GET    | `/payments/gateways`             | Tenant header  | Active gateways  |
| POST   | `/payments/initiate`             | Bearer         | Start payment    |
| GET    | `/payments/status/[txnId]`       | Bearer         | Check status     |
| POST   | `/payments/webhook/[gateway]`    | Webhook secret | Gateway callback |
| GET    | `/payments/methods`              | Bearer         | Saved methods    |
| POST   | `/payments/methods`              | Bearer         | Save method      |
| DELETE | `/payments/methods/[id]`         | Bearer         | Remove method    |
| PUT    | `/payments/methods/[id]/default` | Bearer         | Set default      |

#### Payment Flows

**COD:** Order created with `payment_status=unpaid` → delivery confirms → admin confirms COD collected → transaction `status=completed` → order `payment_status=paid`.

**Redirect-Based (ZainCash, Qi Card, Stripe Checkout):** `POST /payments/initiate` → gateway returns `checkout_url` → Flutter opens WebView → customer pays → webhook callback → transaction + order updated.

**Inline/Token-Based (Stripe Elements, saved cards):** `POST /payments/initiate` → server creates PaymentIntent → Flutter confirms via Stripe SDK → webhook → status updated.

**Wallet (Internal Balance):** `POST /payments/initiate` → check balance → deduct atomically → transaction completed.

**Refund:** Admin `POST /admin/orders/{id}/refund { amount?, reason }` → validate (amount ≤ paid − already refunded) → if digital payment, call gateway refund API → create transaction (type=refund, parent_transaction_id=original) → update order payment_status → if wallet, credit user balance → push notification to customer.

#### Admin API (Manager auth — `withPermissionCheck` + `withManagerContext`)

| Method | Route                                      | Permission                  | Description           |
| ------ | ------------------------------------------ | --------------------------- | --------------------- |
| POST   | `/admin/orders/[id]/confirm-cod`           | `ecommerce.orders.manage`   | Confirm COD           |
| POST   | `/admin/orders/[id]/refund`                | `ecommerce.orders.manage`   | Initiate refund       |
| POST   | `/admin/orders/[id]/confirm-bank-transfer` | `ecommerce.orders.manage`   | Confirm bank transfer |
| GET    | `/admin/payments/transactions`             | `ecommerce.orders.view`     | List transactions     |
| PUT    | `/admin/payments/gateways/[id]`            | `ecommerce.settings.manage` | Update gateway        |

New HSA permission keys: `ecommerce.dashboard`, `ecommerce.products.view`, `ecommerce.products.manage`, `ecommerce.orders.view`, `ecommerce.orders.manage`, `ecommerce.settings.manage`, `ecommerce.delivery.manage`.

#### Gateway Adapter Pattern (TypeScript)

```typescript
interface PaymentGatewayAdapter {
  code: string;
  initiate(params: InitiateParams): Promise<InitiateResult>;
  verify(transactionId: string): Promise<VerifyResult>;
  refund(params: RefundParams): Promise<RefundResult>;
  handleWebhook(payload: unknown, headers: Headers): Promise<WebhookResult>;
  tokenize?(params: TokenizeParams): Promise<TokenResult>;
}

function getGatewayAdapter(
  code: string,
  config: JsonObject,
): PaymentGatewayAdapter {
  switch (code) {
    case "cod":
      return new CodAdapter();
    case "zaincash":
      return new ZainCashAdapter(config);
    case "qi_card":
      return new QiCardAdapter(config);
    case "stripe":
      return new StripeAdapter(config);
    case "tap":
      return new TapAdapter(config);
    case "bank_transfer":
      return new BankTransferAdapter();
    case "wallet":
      return new WalletAdapter();
    default:
      throw new Error(`Unknown gateway: ${code}`);
  }
}
```

**Security:** Never store raw card numbers — only gateway tokens. Gateway credentials in Supabase Vault or env vars. Webhook signatures verified per adapter. `gateway_transaction_id` indexed for idempotent webhook processing. Server always recalculates totals.

---

## 7. FLUTTER CLIENT MIGRATION

### 7.1 Package Changes (`pubspec.yaml`)

**Remove:**

```yaml
firebase_core, firebase_auth, firebase_messaging, cloud_firestore,
firebase_storage, firebase_crashlytics, cloud_functions, google_sign_in,
flutter_paypal,
flutter_chat_ui, flutter_chat_types, flutter_chat_core, audioplayers, audio_waveforms
```

**Add:**

```yaml
supabase_flutter: ^2.x.x
```

**Keep:** `dio`, `get`, `flutter_stripe`, `webview_flutter`, `geolocator`, `pdf`, `printing`, `share_plus`, `json_annotation`, `connectivity_plus`, `get_storage`, `flutter_secure_storage`, all UI packages.

### 7.2 Tenant Config (replaces BrandConfig + BrandRegistry)

```dart
// lib/core/config/tenant_config.dart
class TenantConfig {
  final String tenantId;
  final String supabaseUrl;
  final String supabaseAnonKey;
  final String apiBaseUrl;
  final String appNameEn, appNameAr;
  final String appTaglineEn, appTaglineAr;
  final String companyName;
  final int primaryColorValue, primaryDarkValue, primaryLightValue, accentColorValue;
  final String appIconPath, splashLogoLightPath, splashLogoDarkPath, companyLogoPath;
  final String defaultLocale;       // 'ar' | 'en'
  final String defaultCountryCode;  // '+964'
  final String androidPackageId, iosBundleId, flavorName;

  const TenantConfig({required this.tenantId, ...});
  static late TenantConfig current;
}
```

**Files to delete:** `lib/core/brand/brand_config.dart`, `lib/core/brand/brand_registry.dart`, all `*_brand_config.dart`.

### 7.3 Initialization (`main.dart`)

```dart
void main() {
  TenantConfig.current = const TenantConfig(
    tenantId: 'uuid-here',
    supabaseUrl: 'https://xxx.supabase.co',
    supabaseAnonKey: 'eyJ...',
    apiBaseUrl: 'https://hsa-domain.com/api/ecommerce',
    defaultCountryCode: '+964',
    // ... branding fields
  );
  await Supabase.initialize(
    url: TenantConfig.current.supabaseUrl,
    anonKey: TenantConfig.current.supabaseAnonKey,
  );
  bootstrapApp();
}
```

### 7.4 API Service

```dart
class ApiService {
  late final Dio _dio;

  ApiService() {
    _dio = Dio(BaseOptions(
      baseUrl: TenantConfig.current.apiBaseUrl,
      headers: { 'x-tenant-id': TenantConfig.current.tenantId },
    ));

    _dio.interceptors.add(InterceptorsWrapper(
      onRequest: (options, handler) {
        final session = Supabase.instance.client.auth.currentSession;
        if (session != null) {
          options.headers['Authorization'] = 'Bearer ${session.accessToken}';
        }
        handler.next(options);
      },
      onError: (error, handler) async {
        if (error.response?.statusCode == 401) {
          final response = await Supabase.instance.client.auth.refreshSession();
          if (response.session != null) {
            error.requestOptions.headers['Authorization'] =
              'Bearer ${response.session!.accessToken}';
            final retryResponse = await _dio.fetch(error.requestOptions);
            return handler.resolve(retryResponse);
          } else {
            await Supabase.instance.client.auth.signOut();
            Get.offAllNamed(Routes.login);
          }
        }
        handler.next(error);
      },
    ));
  }
}
```

### 7.5 Auth Service

```dart
class SupabaseAuthService {
  Future<void> requestOtp(String phone) async {
    await _api.post('/ecommerce/auth/request-otp', data: {
      'phone': phone, 'tenant_id': TenantConfig.current.tenantId,
    });
  }
  Future<AuthResponse> verifyOtp(String phone, String otp) async {
    return await _client.auth.verifyOTP(phone: phone, token: otp, type: OtpType.sms);
  }
  Session? get currentSession => _client.auth.currentSession;
  Stream<AuthState> get onAuthStateChange => _client.auth.onAuthStateChange;
  Future<void> signOut() => _client.auth.signOut();
}
```

### 7.6 Model Changes Pattern

Every model: remove `cloud_firestore` import, remove `fromDocSnapshot`/`fromQuerySnapshot`, update `fromJson` to `snake_case`, replace `Timestamp` → `DateTime.parse()`, add bilingual accessors.

```dart
class ProductModel {
  final String id, nameAr, nameEn, descriptionAr, descriptionEn;
  final double price;
  final double? salePrice;

  String get name => AppLocale.isArabic ? nameAr : (nameEn.isEmpty ? nameAr : nameEn);

  factory ProductModel.fromJson(Map<String, dynamic> json) => ProductModel(
    id: json['id'], nameAr: json['name_ar'] ?? '', nameEn: json['name_en'] ?? '',
    price: (json['price'] as num?)?.toDouble() ?? 0,
    salePrice: (json['sale_price'] as num?)?.toDouble(),
    createdAt: DateTime.tryParse(json['created_at'] ?? '') ?? DateTime.now(),
  );
}
```

### 7.7 Offline Caching Strategy

**Tier 1 (always cached):** Cart, user profile, selected branch, app settings → `GetStorage`, synced on app start.
**Tier 2 (cache with 5-min TTL):** Products, categories, brands, banners → memory cache. On network failure, serve stale.
**Tier 3 (no cache):** Orders, favorites, addresses → always from API. Show "no connection" when offline.

**Cart merge strategy:** On login, fetch server cart and merge with local (server wins on conflicts). On changes, call API immediately and update local optimistically. Offline: queue operations in `GetStorage`, replay sequentially on reconnect.

### 7.8 Media Upload

```dart
Future<MediaFileModel> uploadImage(File file, {String folder = 'products'}) async {
  final formData = FormData.fromMap({
    'file': await MultipartFile.fromFile(file.path),
    'folder': folder,
  });
  final response = await _dio.post('/api/media/upload', data: formData,
    onSendProgress: (sent, total) { uploadProgress.value = sent / total; });
  return MediaFileModel.fromJson(response.data['data']);
}
```

### 7.9 Files to Modify / Delete / Create

#### A. Configuration (delete + create)

| Action | File                                      | Notes                        |
| ------ | ----------------------------------------- | ---------------------------- |
| DELETE | `firebase_options.dart`                   | Firebase config              |
| DELETE | `lib/core/brand/brand_config.dart`        | Replaced by TenantConfig     |
| DELETE | `lib/core/brand/brand_registry.dart`      | Replaced by TenantConfig     |
| DELETE | All `*_brand_config.dart` implementations | Replaced by TenantConfig     |
| CREATE | `lib/core/config/tenant_config.dart`      | New tenant config            |
| MODIFY | `main.dart`, all `main_<flavor>.dart`     | Supabase init + TenantConfig |
| MODIFY | `pubspec.yaml`                            | Swap packages                |
| MODIFY | `core/initialization/*`                   | Update init sequence         |

#### B. Models (modify + delete)

| Model                                 | Action | Notes                                                                               |
| ------------------------------------- | ------ | ----------------------------------------------------------------------------------- |
| `product_model.dart`                  | MODIFY | snake_case, bilingual, remove Firestore                                             |
| `order_model.dart`                    | MODIFY | snake_case, DateTime.parse, remove billing fields if unused                         |
| `category_model.dart`                 | MODIFY | bilingual names                                                                     |
| `brand_model.dart`                    | MODIFY | bilingual                                                                           |
| `banner_model.dart`                   | MODIFY | bilingual                                                                           |
| `coupon_model.dart`                   | MODIFY | snake_case                                                                          |
| `branch_model.dart`                   | MODIFY | bilingual, new fields                                                               |
| `unit_model.dart`                     | MODIFY | bilingual                                                                           |
| `attribute_model.dart`                | MODIFY | bilingual                                                                           |
| `product_review_model.dart`           | MODIFY | snake_case                                                                          |
| `user_model.dart`                     | MODIFY | Remove Firebase refs, remove security fields (D11/D12/D13), add ecom profile fields |
| `address_model.dart`                  | MODIFY | snake_case, district_id                                                             |
| `setting_model.dart`                  | MODIFY | bilingual currency, add order_number_prefix                                         |
| `delivery_assignment_model.dart`      | MODIFY | snake_case                                                                          |
| `delivery_profile_model.dart`         | MODIFY | snake_case, add payout_info                                                         |
| `cart_item_model.dart`                | MODIFY | snake_case                                                                          |
| `cart_model.dart`                     | MODIFY | snake_case                                                                          |
| `order_activity.dart`                 | MODIFY | snake_case, maps to orders.activities JSONB                                         |
| `shipping_model.dart`                 | MODIFY | Embed in shipping_address JSONB                                                     |
| `branch_product_info.dart`            | MODIFY | snake_case, maps to products.branch_specific_info                                   |
| `product_category_model.dart`         | MODIFY | snake_case, add is_primary/sort_order, remove Firestore                             |
| `payment_method_model.dart`           | MODIFY | Map to ecom_payment_gateways                                                        |
| `image_model.dart`                    | MODIFY | → `MediaFileModel`, remove Firebase Storage imports                                 |
| `assignment_filters.dart`             | MODIFY | snake_case, re-run build_runner                                                     |
| `customer_info.dart`                  | MODIFY | snake_case, remove Firestore                                                        |
| `chat_model.dart`                     | DELETE | Replaced by ticket model                                                            |
| `message_model.dart`                  | DELETE | Replaced by ticket message                                                          |
| `participant_model.dart`              | DELETE | Replaced by ticket model                                                            |
| `old_dummy_brand_category_model.dart` | DELETE | Legacy/unused                                                                       |
| `bank_account_model.dart`             | DELETE | Replaced by ecom_delivery_profiles.payout_info                                      |
| `credit_card_model.dart`              | DELETE | Replaced by ecom_saved_payment_methods                                              |

After delivery model updates: `dart run build_runner build --delete-conflicting-outputs`

#### C. Repositories (rewrite + delete)

| Repository                                  | Action                                    | Notes                                                  |
| ------------------------------------------- | ----------------------------------------- | ------------------------------------------------------ |
| `product_repository.dart`                   | REWRITE                                   | API calls via Dio                                      |
| `category_repository.dart`                  | REWRITE                                   | API calls                                              |
| `brand_repository.dart`                     | REWRITE                                   | API calls                                              |
| `banner_repository.dart`                    | REWRITE                                   | API calls                                              |
| `order_repository.dart`                     | REWRITE                                   | API calls                                              |
| `user_repository.dart`                      | REWRITE                                   | API calls                                              |
| `address_repository.dart`                   | REWRITE                                   | API calls                                              |
| `coupon_repository.dart`                    | REWRITE                                   | API calls                                              |
| `reviews_repository.dart`                   | REWRITE                                   | API calls                                              |
| `attributes_repository.dart`                | REWRITE                                   | API calls                                              |
| `branch_repository.dart`                    | REWRITE                                   | API calls                                              |
| `units_repository.dart`                     | REWRITE                                   | API calls                                              |
| `settings_repository.dart`                  | REWRITE                                   | API calls                                              |
| `favorites_repository.dart`                 | REWRITE                                   | API calls                                              |
| `media_repository.dart`                     | REWRITE                                   | Use HSA media management API                           |
| `delivery_assignment_repository.dart` (32k) | REWRITE                                   | API + Supabase Realtime (replaces Firestore listeners) |
| `delivery_branch_repository.dart` (9k)      | REWRITE                                   | API calls                                              |
| `delivery_profile_repository.dart` (9k)     | REWRITE                                   | API calls                                              |
| `authentication_repository.dart` (30k)      | REWRITE → `supabase_auth_repository.dart` | Core auth: init, login state, redirect                 |
| `base_auth_repository.dart` (7.5k)          | DELETE                                    | Abstract base, not needed                              |
| `client_auth_repository.dart` (13.5k)       | DELETE                                    | Firebase email/Google, replaced                        |
| `delivery_auth_repository.dart` (12k)       | MERGE → `supabase_auth_repository.dart`   | Delivery agent email login                             |
| `unified_auth_repository.dart` (21k)        | DELETE                                    | Hybrid bridge, not needed                              |
| `chat_repository.dart`                      | REWRITE → `ticket_repository.dart`        | HSA ticketing API                                      |
| `stats_repository.dart`                     | DEFER                                     | Deferred with analytics                                |
| `cloud_storage/*`                           | DELETE                                    | Use media management                                   |

#### D. Services

| Service                              | Action  | Notes                                                                   |
| ------------------------------------ | ------- | ----------------------------------------------------------------------- |
| `api_service.dart`                   | REWRITE | Base URL → HSA API; token from Supabase session (§7.4)                  |
| `firebase_storage_service.dart`      | DELETE  | → media management                                                      |
| `pdf_service.dart`                   | MODIFY  | Update OrderModel/SettingsModel field references                        |
| `branch_recommendation_service.dart` | MODIFY  | Firebase-agnostic; needs BranchController migration                     |
| `recommendation_engine_service.dart` | REWRITE | Call API endpoints instead of Firestore                                 |
| `search_suggestions_service.dart`    | REWRITE | Remove FirebaseFirestore.instance; popular from API, recent stays local |
| `delivery_sync_service.dart`         | REWRITE | Queue Dio requests instead of Firestore writes                          |
| `delivery_location_service.dart`     | KEEP    | Firebase-agnostic (geolocator only); consumers need migration           |
| `backend_health_service.dart`        | MODIFY  | Update endpoint                                                         |

#### E. Controllers — Minimal changes

Controllers call repositories. After repo rewrites: update auth controllers to use `SupabaseAuthService`, remove direct Firestore references.

**Delete:** `pin_controller.dart`, `upload_data_controller.dart`

#### F. New Files

| File                                  | Purpose                    |
| ------------------------------------- | -------------------------- |
| `core/config/tenant_config.dart`      | Flavor-based tenant config |
| `services/supabase_auth_service.dart` | Phone OTP auth             |
| `services/locale_service.dart`        | AR/EN switching            |
| `services/cache_service.dart`         | Tiered offline caching     |
| `repositories/ticket_repository.dart` | HSA ticketing API          |
| `models/ticket_model.dart`            | Ticket + messages          |
| `models/media_file_model.dart`        | HSA media file model       |

### 7.10 `t_utils` Package Audit

Firebase-dependent files found:

- `utils/exceptions/firebase_exceptions.dart` — refactor to Supabase error codes
- `utils/exceptions/firebase_auth_exceptions.dart` — refactor to Supabase error codes
- `utils/constants/enums.dart` — remove `VerificationStatus` enum
- `utils/helpers/helper_functions.dart` — remove `getVerificationStatusColor`

### 7.11 Locale/Translations Audit

Audit `utils/locale/translations.dart` and `utils/constants/text_strings.dart`:

1. Replace Firebase-specific error messages with Supabase equivalents
2. Add keys for ticket UI, payment gateways, delivery proofs
3. Verify all bilingual strings have AR+EN pairs

---

## 8. HSA ADMIN PANEL — ECOMMERCE SCREENS

New pages under `apps/admin/app/(manager)/` using existing UI library (shadcn/ui, TailwindCSS) and `withManagerContext` + `withPermissionCheck` middleware.

| Screen          | Route                            | Description                                        |
| --------------- | -------------------------------- | -------------------------------------------------- |
| Ecom Dashboard  | `/manager-ecommerce`             | Order stats, revenue, recent orders                |
| Products        | `/manager-ecommerce/products`    | CRUD with bilingual, variations, branch assignment |
| Categories      | `/manager-ecommerce/categories`  | Category tree CRUD, bilingual                      |
| Brands          | `/manager-ecommerce/brands`      | Brand CRUD                                         |
| Orders          | `/manager-ecommerce/orders`      | Order list, status management, delivery assignment |
| Order Detail    | `/manager-ecommerce/orders/[id]` | Items, status timeline, delivery tracking          |
| Branches        | `/manager-ecommerce/branches`    | Branch CRUD with delivery settings                 |
| Coupons         | `/manager-ecommerce/coupons`     | Coupon CRUD                                        |
| Banners         | `/manager-ecommerce/banners`     | Banner CRUD with media picker                      |
| Reviews         | `/manager-ecommerce/reviews`     | Moderation, admin responses                        |
| Delivery Agents | `/manager-ecommerce/delivery`    | Agent list, assignment, performance                |
| Settings        | `/manager-ecommerce/settings`    | Tax, currency, points, feature flags, order prefix |
| Customers       | Existing `/manager-customers`    | Shows ecom customers as Layer 3                    |

---

## 9. IMPLEMENTATION PHASES

### Phase 1: Database Schema (1–2 weeks)

- [ ] Create Supabase migration SQL with all ALTER + CREATE TABLE statements (§2–§3)
- [ ] Add all indexes, RLS policies, triggers, functions (§4)
- [ ] Add `handle_ecom_new_auth_user` trigger on `auth.users`
- [ ] Insert seed data (ecom_settings + COD gateway)
- [ ] Add tables to supabase_realtime publication
- [ ] Test `clone_schema` includes all new ecom tables
- [ ] Verify tenant provisioning works end-to-end

### Phase 2: Auth + Edge Functions (1 week)

- [ ] Deploy `sms-otp-hook` edge function
- [ ] Deploy `send-push` edge function (Expo Push API)
- [ ] Configure Supabase Auth for phone + custom SMS provider
- [ ] Create HSA `/api/ecommerce/auth/request-otp` route
- [ ] Test full OTP flow: request → WhatsApp → verify → session
- [ ] Verify user provisioning chain: auth.users → mapping → tenant.users → ecom_customer_profiles

### Phase 3: HSA API — Public Routes (1–2 weeks)

- [ ] Create `withEcommerceContext` middleware
- [ ] Implement product routes (list, detail, featured, search, trending, recommendations)
- [ ] Implement category routes (tree, products by category)
- [ ] Implement brand, banner, branch, settings, attribute, unit routes
- [ ] Implement search analytics routes (popular, track)
- [ ] Add rate limiting profiles for ecom routes
- [ ] Configure CORS for mobile app requests
- [ ] Test all public routes with tenant header

### Phase 4: HSA API — Authenticated Routes (2 weeks)

- [ ] User profile + addresses CRUD
- [ ] Device token registration
- [ ] Cart system (full CRUD + checkout)
- [ ] Order creation (RPC) + listing + detail + cancel
- [ ] Favorites CRUD
- [ ] Coupon validation
- [ ] Review submission + listing
- [ ] Support ticket integration
- [ ] Delivery agent routes (profile, assignments, proofs)
- [ ] Payment gateway routes (initiate, status, webhooks, saved methods)
- [ ] Admin order management routes (confirm COD, refund, bank transfer)

### Phase 5: Flutter Client — Core Migration (2–3 weeks)

- [ ] Create branch `feature/supabase-migration`
- [ ] Update `pubspec.yaml` (remove 12 packages, add supabase_flutter)
- [ ] Create `TenantConfig`, delete BrandConfig/BrandRegistry
- [ ] Create `SupabaseAuthService`, `LocaleService`, `CacheService`
- [ ] Rewrite `ApiService` (Supabase JWT + tenant header + token refresh)
- [ ] Rewrite all models (snake_case, bilingual, remove Firestore) — ~25 files
- [ ] Rewrite auth flow screens (phone OTP)
- [ ] Rewrite all repositories (API calls via Dio) — ~18 files
- [ ] Delete 6 auth repos → create 1 `supabase_auth_repository.dart`
- [ ] Replace chat screens with ticket UI
- [ ] Update services (PDF, recommendation, search, sync, media upload)
- [ ] Add locale switching UI
- [ ] Audit `t_utils` — refactor Firebase exception classes
- [ ] Run `dart run build_runner build --delete-conflicting-outputs`
- [ ] Delete legacy files (dummy models, upload controller, PIN controller, cloud storage)
- [ ] Audit translations for Firebase text + missing ecom keys

### Phase 6: Flutter Client — Delivery + Realtime (1 week)

- [ ] Rewrite delivery module (profile, assignments, proofs, 3 repos)
- [ ] Implement Supabase Realtime for order status updates
- [ ] Implement Expo Push for notifications
- [ ] Rewrite delivery sync service for API-based offline queue
- [ ] Test delivery agent flow
- [ ] _Deferred:_ Delivery metrics dashboard (client-side only), earnings tables, location history, branch availability

### Phase 7: HSA Admin — Ecommerce Screens (2–3 weeks)

- [ ] Ecommerce dashboard
- [ ] Product management (CRUD, variations, images via media picker)
- [ ] Category, brand, unit, attribute management
- [ ] Order management (status, delivery assignment, refunds)
- [ ] Branch, coupon, banner management
- [ ] Payment gateway configuration
- [ ] Settings page (tax, currency, points, order prefix)
- [ ] Review moderation

### Phase 8: Testing & QA (1–2 weeks)

- [ ] E2E: register → browse → cart → checkout → order tracking
- [ ] Multi-tenant isolation (tenant A data invisible to tenant B)
- [ ] Auth flows (register, OTP, session refresh, logout)
- [ ] Payment flows (COD, redirect gateway, inline gateway)
- [ ] Delivery assignment flow
- [ ] Admin panel ecommerce management
- [ ] Bilingual UI testing (AR/EN switching)
- [ ] Offline/reconnect scenarios
- [ ] Rate limiting verification
- [ ] Performance benchmarks

### Final Metrics

| Metric                         | Count       |
| ------------------------------ | ----------- |
| **Existing tables altered**    | 4           |
| **New tables created**         | 25          |
| **Total DB tables**            | 29          |
| **RPC functions**              | 7           |
| **Triggers**                   | 25          |
| **Indexes**                    | 40+         |
| **HSA API routes**             | ~50         |
| **Edge functions**             | 2           |
| **Flutter files to delete**    | ~15         |
| **Flutter packages to remove** | ~12         |
| **Estimated total timeline**   | 10–14 weeks |

### Deferred Items (Future Phases)

| Item                               | Original     | Status                                                          |
| ---------------------------------- | ------------ | --------------------------------------------------------------- |
| Analytics / Stats                  | Decision #18 | Deferred                                                        |
| Delivery Earnings table            | Phase 6      | Deferred — aggregates in `ecom_delivery_profiles` for now       |
| Delivery Location History table    | Phase 6      | Deferred — current location in profiles only                    |
| Delivery Branch Availability table | Phase 6      | Deferred — `assigned_branch_id` + `working_hours` JSONB for now |
| Delivery Metrics table             | Phase 6      | Deferred — client-side calculations from assignments            |
| Campaigns                          | Not migrated | Future plan                                                     |
| Crash Reporting (Sentry)           | D5           | Can add later                                                   |
| Roles / Permissions (Firebase)     | Not migrated | HSA has own RBAC system                                         |
| AuditLogs (Firebase)               | Not migrated | HSA has own audit system                                        |
| Search Analytics (Firebase)        | Not migrated | Replaced by `ecom_search_analytics` table                       |
