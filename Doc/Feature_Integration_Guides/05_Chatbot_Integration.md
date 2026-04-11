# Chatbot Integration Guide

> **Feature:** AI-Powered Chatbot with E-Commerce Capabilities  
> **Priority:** Low (Mostly Implemented)  
> **Status:** ✅ Largely Complete, Enhancement Needed

---

## 1. Overview

Extend the existing AI chatbot to:

- Process purchase requests
- Collect payment details
- Issue official invoices
- Guide customers through complex workflows

---

## 2. Current State Analysis

### 2.1 What Already Exists ✅

#### AI Chat RAG Engine

```typescript
// supabase/functions/ai-chat-rag/index.ts
// 3,474 lines of comprehensive chat functionality

Features:
- Gemini 2.0 Flash + Groq Llama 3.3 70B (fallback)
- RAG knowledge search with 768-dim embeddings
- Multi-turn conversation memory
- Entity extraction (names, phones, dates, emails)
- Ticket creation from chat
- Human handoff requests
- Session management with timeout
- Rate limiting and key rotation
```

#### Knowledge Base Integration

| Component              | Status                   |
| ---------------------- | ------------------------ |
| `knowledge_articles`   | ✅ Full CRUD             |
| `knowledge_embeddings` | ✅ 768-dim vectors       |
| Document ingestion     | ✅ PDF, DOCX via Docling |
| Semantic search        | ✅ Cosine similarity     |

#### Multi-Channel Support

| Channel    | Status         |
| ---------- | -------------- |
| Web widget | ✅ Implemented |
| WhatsApp   | ✅ Implemented |
| Messenger  | ✅ Implemented |
| Telegram   | 🔴 Planned     |

#### Chat Tables

```sql
-- chat_sessions: Conversation containers
-- chat_messages: Individual messages with embeddings
-- chat_attachments: File uploads
-- chat_handoff_requests: Human escalation
```

### 2.2 What's Missing for E-Commerce

| Feature                  | Status     | Priority |
| ------------------------ | ---------- | -------- |
| Product catalog browsing | 🔴 Missing | High     |
| Cart management          | 🔴 Missing | High     |
| Payment collection       | 🔴 Missing | High     |
| Order creation from chat | 🔴 Missing | High     |
| Invoice generation       | 🔴 Missing | Medium   |
| Booking from chat        | 🔴 Missing | Medium   |

---

## 3. Enhanced AI Capabilities

### 3.1 Intent Detection System

Add structured intent detection to the AI:

```typescript
interface ChatIntent {
  type:
    | "inquiry" // General questions
    | "service_search" // Looking for a service
    | "product_search" // Looking for a product
    | "order_create" // Want to place an order
    | "booking_create" // Want to book appointment
    | "order_status" // Check order status
    | "complaint" // File a complaint
    | "ticket_create" // Need support ticket
    | "payment_inquiry" // Payment questions
    | "handoff" // Want human agent
    | "greeting" // Hello/bye
    | "unknown";

  confidence: number; // 0-1
  entities: ExtractedEntity[];
  context: object;
}
```

### 3.2 Order Flow State Machine

```typescript
interface OrderFlowState {
  step:
    | "idle"
    | "selecting_products"
    | "confirming_items"
    | "collecting_customer_info"
    | "selecting_payment"
    | "confirming_order"
    | "completed";

  cart: CartItem[];
  customerInfo: {
    name?: string;
    phone?: string;
    email?: string;
    address?: string;
  };
  paymentMethod?: PaymentMethod;
  orderPreview?: OrderPreview;
}
```

### 3.3 Enhanced System Prompt

```typescript
const ECOMMERCE_SYSTEM_PROMPT = `
أنت مساعد ذكي لخدمة العملاء. لديك القدرات التالية:

## البحث والعرض
- البحث في الخدمات والمنتجات المتاحة
- عرض تفاصيل الخدمة شاملة الشروط والرسوم
- اقتراح خدمات ذات صلة

## الطلبات والحجز
- إنشاء طلب جديد
- إضافة منتجات إلى السلة
- حجز موعد
- عرض ملخص الطلب قبل التأكيد

## جمع المعلومات
- اسم العميل
- رقم الهاتف
- البريد الإلكتروني
- العنوان (للتوصيل)

## طرق الدفع
- الدفع عند الاستلام
- التحويل البنكي
- الدفع الإلكتروني

## القيود
- لا تطلب معلومات البطاقة الائتمانية مباشرة
- وجه العميل لرابط الدفع الآمن
- تأكد من صحة المعلومات قبل تأكيد الطلب

## الأسلوب
- استخدم اللغة العربية الفصحى البسيطة
- كن مختصراً ومباشراً
- قدم خيارات واضحة
`;
```

---

## 4. Database Schema Additions

### 4.1 Chat Cart Table

```sql
CREATE TABLE tenant_{name}.chat_carts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id uuid NOT NULL REFERENCES chat_sessions(id) ON DELETE CASCADE,

  status varchar(20) DEFAULT 'active'
    CHECK (status IN ('active', 'converted', 'abandoned', 'expired')),

  -- Items stored as JSONB for flexibility
  items jsonb DEFAULT '[]'::jsonb,
  -- [{product_id, name, quantity, unit_price, subtotal}]

  subtotal decimal(12,2) DEFAULT 0,

  -- Converted order reference
  order_id uuid REFERENCES orders(id),

  expires_at timestamptz DEFAULT (now() + interval '24 hours'),
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

CREATE INDEX idx_chat_carts_session ON tenant_{name}.chat_carts(session_id);
```

### 4.2 Chat Order Flow Table

```sql
CREATE TABLE tenant_{name}.chat_order_flows (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id uuid NOT NULL REFERENCES chat_sessions(id) ON DELETE CASCADE,
  cart_id uuid REFERENCES chat_carts(id),

  -- Flow State
  current_step varchar(30) DEFAULT 'idle',
  flow_data jsonb DEFAULT '{}'::jsonb,

  -- Collected Information
  customer_name varchar(200),
  customer_phone varchar(20),
  customer_email varchar(200),
  delivery_address text,
  delivery_method varchar(30),
  payment_method varchar(30),

  -- Order Preview
  order_preview jsonb,

  -- Result
  order_id uuid REFERENCES orders(id),
  completed_at timestamptz,

  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);
```

---

## 5. API Integration Points

### 5.1 Chat → Order Creation

```typescript
// In ai-chat-rag/index.ts, add order creation handler

async function handleOrderCreation(
  session: ChatSession,
  cart: ChatCart,
  customerInfo: CustomerInfo,
): Promise<OrderResult> {
  // 1. Create order
  const order = await supabase.rpc("create_order_from_chat", {
    p_session_id: session.id,
    p_customer_name: customerInfo.name,
    p_customer_phone: customerInfo.phone,
    p_items: cart.items,
    p_payment_method: customerInfo.paymentMethod,
    p_delivery_method: customerInfo.deliveryMethod,
    p_delivery_address: customerInfo.deliveryAddress,
  });

  // 2. Generate invoice if needed
  if (customerInfo.needsInvoice) {
    await generateInvoice(order.id);
  }

  // 3. Send confirmation notification
  await scheduleNotification(order.id, "order_confirmed");

  // 4. Update cart status
  await supabase
    .from("chat_carts")
    .update({
      status: "converted",
      order_id: order.id,
    })
    .eq("id", cart.id);

  return order;
}
```

### 5.2 Invoice Generation

```typescript
async function generateInvoice(orderId: string): Promise<Invoice> {
  // 1. Load order with items
  const order = await getOrderWithItems(orderId);

  // 2. Create invoice record
  const invoice = await supabase
    .from("invoices")
    .insert({
      order_id: orderId,
      customer_name: order.customer_name,
      customer_phone: order.customer_phone,
      subtotal: order.subtotal,
      tax_amount: order.tax_amount,
      total_amount: order.total_amount,
      status: "draft",
    })
    .select()
    .single();

  // 3. Generate PDF
  const pdfPath = await generateInvoicePDF(invoice, order.items);

  // 4. Update invoice with PDF path
  await supabase
    .from("invoices")
    .update({
      pdf_path: pdfPath,
      pdf_generated_at: new Date().toISOString(),
      status: "sent",
    })
    .eq("id", invoice.id);

  return invoice;
}
```

### 5.3 Booking from Chat

```typescript
async function handleBookingFromChat(
  session: ChatSession,
  productId: string,
  selectedSlot: TimeSlot,
  customerInfo: CustomerInfo,
): Promise<BookingResult> {
  // 1. Verify slot availability
  const available = await checkSlotAvailability(productId, selectedSlot);
  if (!available) {
    return { success: false, error: "slot_taken" };
  }

  // 2. Create booking
  const booking = await supabase.rpc("create_booking", {
    p_product_id: productId,
    p_scheduled_date: selectedSlot.date,
    p_start_time: selectedSlot.start_time,
    p_customer_name: customerInfo.name,
    p_customer_phone: customerInfo.phone,
    p_session_id: session.id,
  });

  // 3. Schedule reminders
  await scheduleBookingReminders(booking.id);

  // 4. Send confirmation
  await sendBookingConfirmation(booking);

  return { success: true, booking };
}
```

---

## 6. UI Components

### 6.1 Chat Components (Existing + New)

| Component           | Status    | Purpose                 |
| ------------------- | --------- | ----------------------- |
| `ChatWidget`        | ✅ Exists | Embedded chat UI        |
| `ChatMessage`       | ✅ Exists | Message bubbles         |
| `TicketPreviewCard` | ✅ Exists | Ticket creation preview |
| `ProductCarousel`   | 🔴 New    | Product selection       |
| `CartSummary`       | 🔴 New    | Cart review in chat     |
| `OrderPreviewCard`  | 🔴 New    | Order confirmation      |
| `BookingSlotPicker` | 🔴 New    | Time slot selection     |
| `InvoiceCard`       | 🔴 New    | Invoice display         |

### 6.2 Product Carousel Component

```tsx
// components/chat/ProductCarousel.tsx
interface ProductCarouselProps {
  products: Product[];
  onSelect: (productId: string) => void;
}

export function ProductCarousel({ products, onSelect }: ProductCarouselProps) {
  return (
    <div className="flex gap-3 overflow-x-auto pb-2 -mx-2 px-2">
      {products.map((product) => (
        <div
          key={product.id}
          className="flex-shrink-0 w-48 rounded-lg border p-3 cursor-pointer
                     hover:border-primary transition-colors"
          onClick={() => onSelect(product.id)}
        >
          {/* Thumbnail */}
          <div className="h-24 rounded bg-gray-100 mb-2 overflow-hidden">
            {product.thumbnail_url ? (
              <img
                src={product.thumbnail_url}
                alt={product.name_ar}
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="flex items-center justify-center h-full text-3xl">
                📦
              </div>
            )}
          </div>

          {/* Info */}
          <h4 className="font-medium text-sm text-right line-clamp-2">
            {product.name_ar}
          </h4>
          <p className="text-primary font-bold text-sm mt-1 text-right">
            {formatCurrency(product.price)}
          </p>

          {/* Action */}
          <Button size="sm" className="w-full mt-2">
            إضافة للسلة
          </Button>
        </div>
      ))}
    </div>
  );
}
```

### 6.3 Order Preview Card

```tsx
// components/chat/OrderPreviewCard.tsx
interface OrderPreviewCardProps {
  order: {
    items: OrderItem[];
    subtotal: number;
    tax: number;
    total: number;
    paymentMethod: string;
    deliveryMethod: string;
  };
  onConfirm: () => void;
  onCancel: () => void;
}

export function OrderPreviewCard({
  order,
  onConfirm,
  onCancel,
}: OrderPreviewCardProps) {
  return (
    <Card className="w-full max-w-sm">
      <CardHeader>
        <CardTitle className="text-right">مراجعة الطلب</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {/* Items */}
        <div className="space-y-2">
          {order.items.map((item) => (
            <div key={item.id} className="flex justify-between text-sm">
              <span>{item.quantity}×</span>
              <span className="flex-1 text-right mx-2">{item.name}</span>
              <span className="font-medium">
                {formatCurrency(item.subtotal)}
              </span>
            </div>
          ))}
        </div>

        <Separator />

        {/* Totals */}
        <div className="space-y-1 text-sm">
          <div className="flex justify-between">
            <span>المجموع الفرعي</span>
            <span>{formatCurrency(order.subtotal)}</span>
          </div>
          <div className="flex justify-between">
            <span>الضريبة</span>
            <span>{formatCurrency(order.tax)}</span>
          </div>
          <div className="flex justify-between font-bold text-base">
            <span>الإجمالي</span>
            <span>{formatCurrency(order.total)}</span>
          </div>
        </div>

        <Separator />

        {/* Methods */}
        <div className="text-sm text-muted-foreground">
          <p>طريقة الدفع: {order.paymentMethod}</p>
          <p>التوصيل: {order.deliveryMethod}</p>
        </div>
      </CardContent>
      <CardFooter className="gap-2">
        <Button onClick={onConfirm} className="flex-1">
          تأكيد الطلب ✓
        </Button>
        <Button variant="outline" onClick={onCancel}>
          إلغاء
        </Button>
      </CardFooter>
    </Card>
  );
}
```

---

## 7. Implementation Steps

### Phase 1: Intent Detection (3 days)

1. Add intent classification to AI prompt
2. Parse structured intents from AI response
3. Route to appropriate handler based on intent

### Phase 2: Cart Management (3 days)

1. Create `chat_carts` table migration
2. Implement cart add/remove/update RPCs
3. Add ProductCarousel component
4. Add CartSummary component

### Phase 3: Order Flow (1 week)

1. Create `chat_order_flows` table
2. Implement order flow state machine
3. Add customer info collection prompts
4. Create OrderPreviewCard component
5. Connect to order creation

### Phase 4: Invoice Integration (3 days)

1. Connect to invoice generation
2. Create InvoiceCard component
3. Send invoice via WhatsApp/email

### Phase 5: Booking Integration (3 days)

1. Add booking intent handling
2. Create BookingSlotPicker component
3. Connect to booking creation
4. Schedule reminders

---

## 8. Advantages

### 8.1 Customer Benefits

| Benefit                     | Description                      |
| --------------------------- | -------------------------------- |
| **Conversational Commerce** | Natural language ordering        |
| **24/7 Ordering**           | No business hours limitation     |
| **Guided Experience**       | Bot walks through process        |
| **Instant Confirmation**    | Immediate order/booking feedback |
| **Multi-Channel**           | Same experience everywhere       |

### 8.2 Business Benefits

| Benefit                | Description              |
| ---------------------- | ------------------------ |
| **Reduced Staff Load** | Automated order taking   |
| **Higher Conversion**  | Fewer abandoned carts    |
| **Consistent Process** | Same flow every time     |
| **Data Collection**    | Structured customer info |
| **Analytics**          | Track conversion funnel  |

---

## 9. Verification Plan

### 9.1 AI Tests

- [ ] Intent detection accuracy
- [ ] Entity extraction precision
- [ ] Flow state transitions

### 9.2 Integration Tests

- [ ] Chat → Cart operations
- [ ] Cart → Order conversion
- [ ] Order → Invoice generation
- [ ] Booking flow end-to-end

### 9.3 Manual Testing

- [ ] Complete order via chat
- [ ] Complete booking via chat
- [ ] Receive invoice via WhatsApp
- [ ] Cancel mid-flow works

---

## 10. Related Documentation

- [AI Chat RAG Source](../../supabase/functions/ai-chat-rag/index.ts)
- [Order Management](./02_Booking_Order_Management.md)
- [Notifications](./04_Notifications_Alerts.md)
