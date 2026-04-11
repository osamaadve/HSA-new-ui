# Booking & Order Management Integration Guide

> **Feature:** Booking & Order Management  
> **Priority:** High  
> **Status:** New Feature (Requires Full Implementation)

---

## 1. Overview

Enable HSA to handle reservations, appointments, and orders with complete customer data tracking:

- **Customer Information:** Name, phone, email, address
- **Order Details:** Product/service, quantity, specifications
- **Payment:** Method, status, transaction ID
- **Delivery:** Method, address, tracking, status
- **Scheduling:** Appointments, time slots, calendar

---

## 2. Current State Analysis

### 2.1 What Exists

| Component            | Exists | Notes                                           |
| -------------------- | ------ | ----------------------------------------------- |
| Service Catalog      | ✅ Yes | `service_catalog` table with 29+ civil services |
| Ticket System        | ✅ Yes | Can track customer requests                     |
| Customer Profiles    | ✅ Yes | `users` table with contact info                 |
| Chat Integration     | ✅ Yes | Chatbot can collect information                 |
| AI Entity Extraction | ✅ Yes | Extracts names, phones, dates from chat         |

### 2.2 What's Missing

| Component                 | Status     | Priority |
| ------------------------- | ---------- | -------- |
| Product/Service Inventory | 🔴 Missing | High     |
| Order Table               | 🔴 Missing | High     |
| Order Items Table         | 🔴 Missing | High     |
| Booking Calendar          | 🔴 Missing | Medium   |
| Time Slots                | 🔴 Missing | Medium   |
| Payment Tracking          | 🔴 Missing | High     |
| Delivery Tracking         | 🔴 Missing | Medium   |
| Invoice Generation        | 🔴 Missing | High     |

---

## 3. Database Schema Design

### 3.1 New Tables

#### `products` Table - Product/Service Inventory

```sql
CREATE TABLE tenant_{name}.products (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),

  -- Classification
  category_id uuid REFERENCES ticket_categories(id),
  service_catalog_id uuid REFERENCES service_catalog(id),
  sku varchar(50) UNIQUE,

  -- Details
  name_ar varchar(200) NOT NULL,
  name_en varchar(200),
  description_ar text,
  description_en text,

  -- Pricing
  price decimal(12,2) NOT NULL DEFAULT 0,
  currency varchar(3) DEFAULT 'YER',
  tax_rate decimal(5,2) DEFAULT 0,

  -- Inventory
  product_type varchar(20) DEFAULT 'service'
    CHECK (product_type IN ('product', 'service', 'subscription', 'booking')),
  stock_quantity integer,
  track_inventory boolean DEFAULT false,
  allow_backorder boolean DEFAULT false,

  -- Booking specific
  requires_appointment boolean DEFAULT false,
  duration_minutes integer,

  -- Media
  images jsonb DEFAULT '[]', -- [{url, alt, order}]
  attachments jsonb DEFAULT '[]',

  -- Status
  is_active boolean DEFAULT true,
  display_order integer DEFAULT 0,

  metadata jsonb DEFAULT '{}',
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

CREATE INDEX idx_products_category ON tenant_{name}.products(category_id);
CREATE INDEX idx_products_active ON tenant_{name}.products(is_active) WHERE is_active = true;
```

#### `orders` Table - Order Header

```sql
CREATE TABLE tenant_{name}.orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_number serial UNIQUE,

  -- Customer
  customer_id uuid REFERENCES users(id),
  customer_name varchar(200) NOT NULL,
  customer_phone varchar(20) NOT NULL,
  customer_email varchar(200),
  district_id uuid REFERENCES districts(id),

  -- Order Status
  status varchar(30) DEFAULT 'pending'
    CHECK (status IN (
      'pending',       -- Order received, awaiting confirmation
      'confirmed',     -- Order confirmed by staff
      'processing',    -- Being prepared/processed
      'ready',         -- Ready for pickup/delivery
      'shipped',       -- In transit
      'delivered',     -- Successfully delivered
      'completed',     -- Service completed
      'cancelled',     -- Cancelled by customer/staff
      'refunded'       -- Payment refunded
    )),

  -- Pricing
  subtotal decimal(12,2) NOT NULL DEFAULT 0,
  tax_amount decimal(12,2) DEFAULT 0,
  discount_amount decimal(12,2) DEFAULT 0,
  shipping_amount decimal(12,2) DEFAULT 0,
  total_amount decimal(12,2) NOT NULL DEFAULT 0,
  currency varchar(3) DEFAULT 'YER',

  -- Payment
  payment_method varchar(30)
    CHECK (payment_method IN (
      'cash',
      'cash_on_delivery',
      'bank_transfer',
      'credit_card',
      'mobile_wallet',
      'loyalty_points'
    )),
  payment_status varchar(20) DEFAULT 'pending'
    CHECK (payment_status IN ('pending', 'partial', 'paid', 'refunded', 'failed')),
  payment_reference varchar(100),
  paid_at timestamptz,

  -- Delivery
  delivery_method varchar(30)
    CHECK (delivery_method IN (
      'pickup',
      'delivery',
      'digital',
      'in_person'
    )),
  delivery_address text,
  delivery_notes text,
  estimated_delivery_at timestamptz,
  delivered_at timestamptz,

  -- Source & Linking
  source varchar(20) DEFAULT 'web'
    CHECK (source IN ('web', 'whatsapp', 'messenger', 'telegram', 'phone', 'in_person')),
  ticket_id uuid REFERENCES tickets(id),
  chat_session_id uuid REFERENCES chat_sessions(id),

  -- Timestamps
  confirmed_at timestamptz,
  completed_at timestamptz,
  cancelled_at timestamptz,
  cancellation_reason text,

  notes text,
  metadata jsonb DEFAULT '{}',
  created_by uuid REFERENCES users(id),
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

CREATE INDEX idx_orders_customer ON tenant_{name}.orders(customer_id);
CREATE INDEX idx_orders_status ON tenant_{name}.orders(status);
CREATE INDEX idx_orders_created ON tenant_{name}.orders(created_at DESC);
```

#### `order_items` Table - Order Line Items

```sql
CREATE TABLE tenant_{name}.order_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  product_id uuid REFERENCES products(id),

  -- Item Details
  item_name varchar(200) NOT NULL,
  item_description text,
  sku varchar(50),

  -- Quantity & Pricing
  quantity integer NOT NULL DEFAULT 1,
  unit_price decimal(12,2) NOT NULL,
  discount_percent decimal(5,2) DEFAULT 0,
  tax_rate decimal(5,2) DEFAULT 0,
  line_total decimal(12,2) NOT NULL,

  -- Booking/Appointment
  scheduled_at timestamptz,
  duration_minutes integer,

  -- Status
  status varchar(20) DEFAULT 'pending'
    CHECK (status IN ('pending', 'processing', 'completed', 'cancelled')),
  completed_at timestamptz,

  notes text,
  metadata jsonb DEFAULT '{}',
  created_at timestamptz DEFAULT now()
);

CREATE INDEX idx_order_items_order ON tenant_{name}.order_items(order_id);
```

#### `bookings` Table - Appointment Scheduling

```sql
CREATE TABLE tenant_{name}.bookings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_number serial UNIQUE,

  -- Links
  order_id uuid REFERENCES orders(id),
  order_item_id uuid REFERENCES order_items(id),
  product_id uuid REFERENCES products(id),
  ticket_id uuid REFERENCES tickets(id),

  -- Customer
  customer_id uuid REFERENCES users(id),
  customer_name varchar(200) NOT NULL,
  customer_phone varchar(20) NOT NULL,

  -- Scheduling
  scheduled_date date NOT NULL,
  start_time time NOT NULL,
  end_time time NOT NULL,
  duration_minutes integer NOT NULL,
  timezone varchar(50) DEFAULT 'Asia/Riyadh',

  -- Assignment
  assigned_to uuid REFERENCES users(id),
  team_id uuid REFERENCES teams(id),
  location text,

  -- Status
  status varchar(20) DEFAULT 'pending'
    CHECK (status IN (
      'pending',
      'confirmed',
      'in_progress',
      'completed',
      'no_show',
      'cancelled',
      'rescheduled'
    )),
  confirmed_at timestamptz,
  started_at timestamptz,
  completed_at timestamptz,
  cancelled_at timestamptz,

  -- Reminders
  reminder_sent boolean DEFAULT false,
  reminder_sent_at timestamptz,

  notes text,
  customer_notes text,
  metadata jsonb DEFAULT '{}',
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

CREATE INDEX idx_bookings_date ON tenant_{name}.bookings(scheduled_date);
CREATE INDEX idx_bookings_customer ON tenant_{name}.bookings(customer_id);
CREATE INDEX idx_bookings_assigned ON tenant_{name}.bookings(assigned_to);
```

#### `time_slots` Table - Available Booking Slots

```sql
CREATE TABLE tenant_{name}.time_slots (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),

  -- Scope
  product_id uuid REFERENCES products(id),
  team_id uuid REFERENCES teams(id),
  assigned_to uuid REFERENCES users(id),

  -- Schedule
  day_of_week integer NOT NULL CHECK (day_of_week BETWEEN 0 AND 6), -- 0=Sunday
  start_time time NOT NULL,
  end_time time NOT NULL,
  slot_duration_minutes integer NOT NULL DEFAULT 30,
  max_bookings_per_slot integer DEFAULT 1,

  -- Overrides
  is_recurring boolean DEFAULT true,
  specific_date date, -- For one-time slots or overrides
  is_blocked boolean DEFAULT false, -- Block this slot
  block_reason text,

  is_active boolean DEFAULT true,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

CREATE INDEX idx_time_slots_day ON tenant_{name}.time_slots(day_of_week, start_time);
```

#### `invoices` Table - Invoice Generation

```sql
CREATE TABLE tenant_{name}.invoices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  invoice_number serial UNIQUE,

  -- Links
  order_id uuid NOT NULL REFERENCES orders(id),
  customer_id uuid REFERENCES users(id),

  -- Invoice Details
  issue_date date NOT NULL DEFAULT CURRENT_DATE,
  due_date date,

  -- Customer Info (snapshot)
  customer_name varchar(200) NOT NULL,
  customer_phone varchar(20),
  customer_email varchar(200),
  customer_address text,

  -- Amounts
  subtotal decimal(12,2) NOT NULL,
  tax_amount decimal(12,2) DEFAULT 0,
  discount_amount decimal(12,2) DEFAULT 0,
  total_amount decimal(12,2) NOT NULL,
  currency varchar(3) DEFAULT 'YER',

  -- Status
  status varchar(20) DEFAULT 'draft'
    CHECK (status IN ('draft', 'sent', 'viewed', 'paid', 'overdue', 'cancelled', 'voided')),
  sent_at timestamptz,
  paid_at timestamptz,

  -- PDF
  pdf_path text,
  pdf_generated_at timestamptz,

  notes text,
  terms text,
  metadata jsonb DEFAULT '{}',
  created_by uuid REFERENCES users(id),
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

CREATE INDEX idx_invoices_order ON tenant_{name}.invoices(order_id);
CREATE INDEX idx_invoices_customer ON tenant_{name}.invoices(customer_id);
```

---

## 4. API Design

### 4.1 New API Routes

```
apps/admin/app/api/
├── orders/
│   ├── route.ts                    # List/create orders
│   ├── [orderId]/
│   │   ├── route.ts                # Get/update order
│   │   ├── items/route.ts          # Order items
│   │   ├── status/route.ts         # Update status
│   │   └── invoice/route.ts        # Generate invoice
├── products/
│   ├── route.ts                    # List/create products
│   └── [productId]/route.ts        # Get/update product
├── bookings/
│   ├── route.ts                    # List/create bookings
│   ├── [bookingId]/route.ts        # Get/update booking
│   ├── available-slots/route.ts    # Get available slots
│   └── calendar/route.ts           # Calendar view data
└── invoices/
    ├── route.ts                    # List/create invoices
    ├── [invoiceId]/
    │   ├── route.ts                # Get invoice
    │   ├── pdf/route.ts            # Generate PDF
    │   └── send/route.ts           # Send to customer
```

### 4.2 RPC Functions

```sql
-- Create order from chat
CREATE OR REPLACE FUNCTION {schema}.create_order_from_chat(
  p_session_id uuid,
  p_customer_name varchar,
  p_customer_phone varchar,
  p_items jsonb, -- [{product_id, quantity, unit_price}]
  p_payment_method varchar,
  p_delivery_method varchar,
  p_delivery_address text DEFAULT NULL
) RETURNS jsonb;

-- Get available booking slots
CREATE OR REPLACE FUNCTION {schema}.get_available_slots(
  p_product_id uuid,
  p_date date,
  p_days_ahead integer DEFAULT 7
) RETURNS TABLE (
  slot_date date,
  start_time time,
  end_time time,
  available_count integer
);

-- Book an appointment
CREATE OR REPLACE FUNCTION {schema}.create_booking(
  p_product_id uuid,
  p_customer_id uuid,
  p_scheduled_date date,
  p_start_time time,
  p_customer_name varchar,
  p_customer_phone varchar,
  p_notes text DEFAULT NULL
) RETURNS jsonb;
```

---

## 5. UI Components

### 5.1 Admin Dashboard

| Component          | Purpose                   |
| ------------------ | ------------------------- |
| `OrdersTable`      | List and filter orders    |
| `OrderDetails`     | View/edit single order    |
| `OrderStatusFlow`  | Visual status progression |
| `ProductsManager`  | CRUD for products         |
| `BookingCalendar`  | Calendar view of bookings |
| `InvoiceGenerator` | Create and send invoices  |

### 5.2 Customer Portal

| Component       | Purpose                    |
| --------------- | -------------------------- |
| `MyOrders`      | Customer order history     |
| `OrderTracking` | Real-time order status     |
| `BookingWidget` | Schedule appointments      |
| `InvoiceViewer` | View and download invoices |

### 5.3 Chat Integration

| Component          | Purpose                  |
| ------------------ | ------------------------ |
| `OrderPreviewCard` | Preview order in chat    |
| `ProductCarousel`  | Show products in chat    |
| `BookingPicker`    | Select time slot in chat |

---

## 6. Integration Points

### 6.1 Chat → Order Flow

```
┌───────────────────────────────────────────────────────────────────────────┐
│                      CHATBOT ORDER FLOW                                   │
├───────────────────────────────────────────────────────────────────────────┤
│                                                                           │
│   Customer: "أريد حجز موعد للحصول على رخصة قيادة"                          │
│                     │                                                     │
│                     ▼                                                     │
│   ┌───────────────────────────────────────┐                              │
│   │  AI Extracts Intent:                  │                              │
│   │  - Service: Driving license           │                              │
│   │  - Type: Booking/Appointment          │                              │
│   │  - Action: Show available slots       │                              │
│   └───────────────────────────────────────┘                              │
│                     │                                                     │
│                     ▼                                                     │
│   AI: "تم العثور على الخدمة. أوقات متاحة هذا الأسبوع:"                      │
│   [9:00 الأحد] [10:00 الأحد] [9:00 الاثنين]                                 │
│                     │                                                     │
│                     ▼                                                     │
│   Customer: "الأحد الساعة 9"                                              │
│                     │                                                     │
│                     ▼                                                     │
│   ┌───────────────────────────────────────┐                              │
│   │  Create Booking:                       │                              │
│   │  - Product: Driving license service    │                              │
│   │  - Date: Sunday                        │                              │
│   │  - Time: 9:00 AM                       │                              │
│   │  - Customer: (from contact)            │                              │
│   └───────────────────────────────────────┘                              │
│                     │                                                     │
│                     ▼                                                     │
│   AI: "تم الحجز! رقم الحجز: #12345                                         │
│        التاريخ: الأحد 2026-02-05 الساعة 9:00                               │
│        الرسوم: 2,050 ريال"                                                 │
│                                                                           │
└───────────────────────────────────────────────────────────────────────────┘
```

### 6.2 Order → Ticket Connection

- Orders can create tickets for follow-up
- Tickets can reference orders for context
- Status changes sync between order and ticket

### 6.3 WhatsApp Notifications

Order status changes trigger WhatsApp notifications:

```javascript
// Notification templates
{
  "order_confirmed": "تم تأكيد طلبك رقم #{order_number}",
  "order_ready": "طلبك رقم #{order_number} جاهز للاستلام",
  "order_shipped": "طلبك في الطريق! رقم التتبع: {tracking}",
  "booking_reminder": "تذكير: موعدك غداً الساعة {time}"
}
```

---

## 7. Implementation Steps

### Phase 1: Core Tables (1 week)

1. Create migration for `products` table
2. Create migration for `orders` and `order_items` tables
3. Create migration for `bookings` and `time_slots` tables
4. Create migration for `invoices` table
5. Add indices and constraints

### Phase 2: API Layer (1 week)

1. Implement products API routes
2. Implement orders API routes
3. Implement bookings API routes
4. Implement invoices API routes
5. Create RPC functions

### Phase 3: Admin UI (2 weeks)

1. Build OrdersTable and OrderDetails components
2. Build ProductsManager component
3. Build BookingCalendar component
4. Build InvoiceGenerator component
5. Integrate with existing admin layout

### Phase 4: Chat Integration (1 week)

1. Update AI prompts for order handling
2. Implement order preview cards
3. Implement booking flow in chat
4. Connect chat to order creation

### Phase 5: Notifications (1 week)

1. Create order status notification templates
2. Implement booking reminder scheduling
3. Send WhatsApp notifications on status change
4. Email invoice delivery

---

## 8. Advantages

### 8.1 Business Benefits

| Benefit                     | Description                            |
| --------------------------- | -------------------------------------- |
| **Complete Order Tracking** | Full visibility from order to delivery |
| **Automated Scheduling**    | Customers book 24/7 without staff      |
| **Reduced No-Shows**        | Automated reminders                    |
| **Professional Invoicing**  | Generate PDF invoices instantly        |
| **Multi-Channel Orders**    | Same flow across all platforms         |

### 8.2 Operational Benefits

| Benefit             | Description                             |
| ------------------- | --------------------------------------- |
| **Unified Data**    | All customer interactions in one place  |
| **SLA Integration** | Orders respect business hours and SLAs  |
| **Team Assignment** | Route orders/bookings to right team     |
| **Analytics Ready** | Track order volume, revenue, conversion |

---

## 9. Verification Plan

### 9.1 Database Tests

- [ ] Products CRUD operations
- [ ] Orders with multiple items
- [ ] Booking slot availability calculation
- [ ] Invoice number generation

### 9.2 API Tests

- [ ] Create order from chat endpoint
- [ ] Get available slots endpoint
- [ ] Update order status endpoint
- [ ] Generate invoice PDF endpoint

### 9.3 Integration Tests

- [ ] Chat → Order creation flow
- [ ] Order → Ticket connection
- [ ] Booking → Reminder notification
- [ ] Invoice → Email/WhatsApp delivery

### 9.4 Manual Testing

- [ ] Full booking flow through chat
- [ ] Order management in admin panel
- [ ] Invoice generation and sending
- [ ] Calendar display and interactions

---

## 10. Related Documentation

- [Service Catalog Schema](../Civil_Services_System_Design.md)
- [Ticket System](../../supabase/AI_SCHEMA_REFERENCE.sql)
- [WhatsApp Integration](./01_Multi_Platform_Messaging.md)
- [Notification System](./04_Notifications_Alerts.md)
