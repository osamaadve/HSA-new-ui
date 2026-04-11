# دليل المهندس المبتدئ: هندسة النظام والمفاهيم الأساسية

# Junior Engineer Study Guide: System Architecture & Concepts

هذه الوثيقة ترسم خريطة للمفاهيم الأساسية، التقنيات (Techniques)، وأنماط تصميم النظام (System Design Patterns) المستخدمة في نظام **HSA (Help Support Assistant)**. استخدم هذا الدليل كخارطة طريق لإتقان معمارية المنصة.

## 🗺️ نظرة عامة على خريطة النظام (System Map)

```mermaid
mindmap
  root((نظام HSA))
    هندسة الواجهات الأمامية Frontend
      React & Next.js
      State Management
      مبادئ UI/UX
    هندسة الواجهات الخلفية Backend
      تصميم API (REST/RPC)
      الحوسبة الطرفية Edge Computing
      أنظمة الوقت الفعلي Realtime
    هندسة قواعد البيانات
      PostgreSQL المتقدم
      Multi-Tenancy التعددية
      تصميم المخططات Schema Design
    تكامل الذكاء الاصطناعي AI
      أنماط RAG
      Vector Embeddings
      تنسيق LLM Sequencing
    الأمان Security
      Zero Trust
      أمان مستوى الصف RLS
      التشفير Cryptography
    DevOps والبنية التحتية
      Monorepo (Turborepo)
      CI/CD Pipelines
      مستودعات البيانات Dara Warehousing
```

---

## 📚 1. هندسة الواجهات الأمامية (Frontend Engineering)

### **أطر العمل والمكتبات الأساسية (Core Frameworks & Libraries)**

- **React.js**: معمارية واجهة المستخدم القائمة على المكونات (Component-based).
  - _المفاهيم الرئيسية_: الخطافات (**Hooks**) مثل (`useEffect`, `useMemo`), واجهة سياق التطبيق (**Context API**), نموذج الكائن الافتراضي (**Virtual DOM**).
- **Next.js**: إطار عمل React للإنتاج (Production).
  - _المفاهيم الرئيسية_: العرض من جانب الخادم (**SSR**), توليد الموقع الثابت (**SSG**), موجه التطبيقات (**App Router**) مقابل موجه الصفحات (Pages Router), ومسارات API.
- **TypeScript**: نسخة مكتوبة بشكل ثابت (Statically typed) من JavaScript.
  - _المفاهيم الرئيسية_: الواجهات (**Interfaces**) مقابل الأنواع (**Types**), العموميات (**Generics**), الأنواع المساعدة (**Utility Types**) مثل (`Partial`, `Omit`).
- **Tailwind CSS**: إطار عمل CSS يعتمد على الأدوات المساعدة (Utility-first).
  - _المفاهيم الرئيسية_: التصميم المتجاوب (Responsive design), الوضع الداكن (Dark mode), الإعدادات المخصصة (Custom configurations).
- **Radix UI**: مكونات واجهة مستخدم "بدون رأس" (Headless) للوصولية (Accessibility).
  - _المفاهيم الرئيسية_: البدائيات (Primitives), سهولة الوصول (**a11y**), التنقل عبر لوحة المفاتيح.

### **إدارة الحالة (State Management)**

- **Client State**: إدارة حالة واجهة المستخدم (مثل مدخلات النماذج، القوائم).
- **Server State**: إدارة البيانات القادمة من APIs (مثل مكتبات **React Query/SWR**).
  - _المفاهيم الرئيسية_: التخزين المؤقت (Caching), إبطال البيانات (Invalidation), التحديثات المتفائلة (Optimistic updates).
- **URL State**: تخزين الحالة في معلمات الرابط (URL parameters) لسهولة المشاركة.

---

## ⚙️ 2. هندسة الواجهات الخلفية (Backend Engineering)

### **Supabase (Backend-as-a-Service)**

- **PostgREST**: توليد واجهات **REST APIs** تلقائياً من مخطط قاعدة البيانات.
- **Realtime**: الاستماع لتغييرات قاعدة البيانات عبر **WebSockets**.
  - _الاستخدام_: تحديثات التذاكر الحية، رسائل الدردشة.
- **Storage**: إدارة رفع الملفات (متوافق مع **S3**).
- **Edge Functions**: دوال "بدون خادم" (Serverless) تعمل على الحافة (مشغلة بواسطة Deno/Node.js).
  - _الاستخدام_: منطق الأعمال المعقد، معالجة الذكاء الاصطناعي، و Webhooks.

### **تصميم الواجهات البرمجية (API Design)**

- **RESTful Principles**: عناوين URLs تعتمد على الموارد، وطرق HTTP القياسية.
- **RPC (Remote Procedure Calls)**: استدعاء دوال **PostgreSQL** مباشرة.
  - _السبب؟_: الأداء العالي وتغليف المنطق داخل قاعدة البيانات.

---

## 💾 3. معمارية قواعد البيانات (Database Architecture)

### **إتقان PostgreSQL**

- **Advanced SQL**: التعبيرات الجدولية المشتركة (**CTEs**), دوال النافذة (**Window Functions**), تخزين **JSONB**.
- **Indexing**: الفهرسة باستخدام **B-Tree**, **GIN** (لبيانات JSONB), و **GiST** (للبيانات الهندسية/البحث).
- **Triggers & Functions**: أتمتة المنطق عند تغيير البيانات (باستخدام **PL/pgSQL**).

### **التعددية وعزل المخططات (Multi-Tenancy & Schema Isolation)**

_هذا هو النمط المعماري الأساسي لنظام HSA._

- **المفهوم**: كل مستأجر (عميل) لديه مخطط معزول (**Schema**) خاص به (مثلاً: `tenant_a`, `tenant_b`).
- **الفوائد**: الأمان (عزل البيانات)، الأداء (فهارس أصغر)، وقابلية التخصيص.
- **التنفيذ**:
  - `search_path`: التوجيه الديناميكي للاستعلامات إلى المخطط الصحيح.
  - مخطط `public` المشترك للإعدادات العامة.

---

## 🧠 4. الذكاء الاصطناعي وتعلم الآلة (AI & Machine Learning)

### **RAG (Retrieval-Augmented Generation)**

- **المفهوم**: تعزيز ردود النماذج اللغوية الكبيرة (**LLM**) ببيانات خارجية (قاعدة المعرفة Knowledge Base).
- **سير العمل (Workflow)**:
  1.  **Ingest**: تقسيم النص إلى أجزاء صغيرة (Chunks).
  2.  **Embed**: تحويل النص إلى متجهات (**Vectors**) (مصفوفات من الأرقام) باستخدام نموذج التضمين.
  3.  **Store**: حفظ المتجهات في **pgvector**.
  4.  **Retrieve**: البحث عن المتجهات الأكثر تشابهاً مع استعلام المستخدم (Cosine Similarity).
  5.  **Generate**: تغذية النص المسترجع + الاستعلام إلى النموذج اللغوي (**Gemini/GPT**).

### **بحث المتجهات (Vector Search)**

- **pgvector**: إضافة **PostgreSQL** للبحث عن التشابه بين المتجهات.
- **Embeddings**: تمثيل المعنى الدلالي كمتجهات كثيفة.

### **تكامل النماذج اللغوية (LLM Integration)**

- **Prompt Engineering**: تصميم التلقينات للحصول على أفضل مخرجات (System prompts, Few-shot prompting).
- **Context Management**: التعامل مع حدود تاريخ المحادثة (نوافذ الرموز Token windows).

---

## 🔒 5. هندسة الأمان (Security Engineering)

### **الدفاع في العمق (Defense-in-Depth)**

- **Authentication**: التحقق من الهوية (**JWTs**, **OAuth**).
- **Authorization**: التحقق من الصلاحيات (**RBAC** - التحكم في الوصول القائم على الأدوار).
- **Row Level Security (RLS)**: سياسات قاعدة البيانات التي تقيد الوصول إلى الصفوف بناءً على سمات المستخدم.
  - _مثال_: `auth.uid() = user_id`.

### **التشفير (Encryption)**

- **At Rest**: تشفير ملفات قاعدة البيانات والنسخ الاحتياطية.
- **In Transit**: استخدام **TLS/SSL** لجميع اتصالات الشبكة.
- **Application Level**: تشفير الحقول الحساسة قبل التخزين.

---

## 🚀 6. العمليات والبنية التحتية (DevOps & Infrastructure)

### **معمارية المستودع الموحد (Monorepo Architecture)**

- **Turborepo**: نظام بناء عالي الأداء لمستودعات JavaScript/TypeScript الموحدة.
- **Workspaces**: إدارة التبعيات عبر تطبيقات/حزم متعددة (`npm/yarn` workspaces).
- **Shared Packages**: إعادة استخدام الكود (مكتبة واجهة المستخدم، الأدوات المساعدة، الأنواع) عبر تطبيقات مختلفة.

### **التكامل والنشر المستمر (CI/CD)**

- **Linting & Formatting**: أدوات مثل **ESLint**, **Prettier**.
- **Testing**: اختبارات الوحدات (**Jest**), الاختبارات الشاملة (**Playwright**).
- **Deployment Strategy**: إطلاق التحديثات دون توقف الخدمة (Downtime).

---

## 🎓 مسار التعلم المقترح (Learning Path Recommendation)

1.  **الأسبوع 1**: تعلم **React**, **TypeScript**, وأساسيات **SQL**.
2.  **الأسبوع 2**: تعلم **Next.js** (App Router) وأساسيات **Supabase**.
3.  **الأسبوع 3**: تصميم قواعد البيانات (Normalization, Indexes) و **RLS**.
4.  **الأسبوع 4**: الأنماط المتقدمة (Multi-tenancy, Edge Functions).
5.  **الأسبوع 5**: تكامل الذكاء الاصطناعي (**RAG**, **Embeddings**).

---

> **نصيحة احترافية (Pro Tip)**: ابدأ بفهم نمط **عزل المخططات (Schema Isolation Pattern)**. فهو الجزء الأكثر تميزاً وحيوية في معمارية هذا النظام.
