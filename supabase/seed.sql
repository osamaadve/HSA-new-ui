-- =====================================================
-- HSA SYSTEM SEED DATA
-- =====================================================
-- This file contains initial seed data for development
-- and testing purposes
-- =====================================================

-- =====================================================
-- CREATE DEMO TENANTS
-- =====================================================

-- إنشاء المستأجرين التجريبيين باستخدام دالة إنشاء المستأجر
SELECT create_tenant(
    'شركة التجريب',
    'demo',
    'single',
    'professional'
);

SELECT create_tenant(
    'حلول تك كورب',
    'techcorp',
    'multi',
    'enterprise'
);

SELECT create_tenant(
    'الشركة الناشئة',
    'startupxyz',
    'single',
    'basic'
);

-- =====================================================
-- SEED DATA FOR DEMO TENANT
-- =====================================================

-- Set context to demo tenant
SELECT set_tenant_context('tenant_demo');

-- Create teams
INSERT INTO teams (id, name, description, settings) VALUES
(
    '11111111-1111-1111-1111-111111111111',
    'الدعم التقني',
    'يتعامل مع المشاكل التقنية وحلولها',
    '{
        "distribution_method": "round_robin",
        "max_tickets_per_agent": 15,
        "auto_assign": true,
        "working_hours": {
            "start": "09:00",
            "end": "17:00",
            "timezone": "UTC"
        }
    }'
),
(
    '22222222-2222-2222-2222-222222222222',
    'نجاح العملاء',
    'يتعامل مع الاستفسارات العامة وإعداد العملاء الجدد',
    '{
        "distribution_method": "load_balanced",
        "max_tickets_per_agent": 20,
        "auto_assign": true,
        "working_hours": {
            "start": "08:00",
            "end": "18:00",
            "timezone": "UTC"
        }
    }'
);

-- Create users
INSERT INTO users (id, email, name, role, team_id, status, settings) VALUES
(
    'a1111111-1111-1111-1111-111111111111',
    'admin@demo.hsa.local',
    'مدير النظام',
    'system_admin',
    NULL,
    'active',
    '{
        "notifications": {
            "email": true,
            "push": true,
            "sms": false
        },
        "preferences": {
            "theme": "light",
            "language": "en"
        }
    }'
),
(
    'a2222222-2222-2222-2222-222222222222',
    'manager@demo.hsa.local',
    'مدير الدعم',
    'support_manager',
    '11111111-1111-1111-1111-111111111111',
    'active',
    '{
        "notifications": {
            "email": true,
            "push": true,
            "sms": true
        },
        "dashboard_layout": "advanced"
    }'
),
(
    'a3333333-3333-3333-3333-333333333333',
    'agent1@demo.hsa.local',
    'أحمد محمد',
    'support_agent',
    '11111111-1111-1111-1111-111111111111',
    'active',
    '{
        "specialization": ["technical", "billing"],
        "max_concurrent_tickets": 10
    }'
),
(
    'a4444444-4444-4444-4444-444444444444',
    'agent2@demo.hsa.local',
    'فاطمة علي',
    'support_agent',
    '22222222-2222-2222-2222-222222222222',
    'active',
    '{
        "specialization": ["general", "onboarding"],
        "max_concurrent_tickets": 12
    }'
),
(
    'c1111111-1111-1111-1111-111111111111',
    'customer1@example.com',
    'مريم أحمد',
    'customer',
    NULL,
    'active',
    '{
        "company": "Cooper Industries",
        "phone": "+1-555-0123",
        "preferred_contact": "email"
    }'
),
(
    'c2222222-2222-2222-2222-222222222222',
    'customer2@example.com',
    'خالد سالم',
    'customer',
    NULL,
    'active',
    '{
        "company": "Wilson LLC",
        "phone": "+1-555-0456",
        "preferred_contact": "phone"
    }'
);

-- Create sample tickets
INSERT INTO tickets (
    id, title, description, status, priority_id, category_id, 
    assignee_id, customer_id, source, tags, metadata
) VALUES
(
    'b1111111-1111-1111-1111-111111111111',
    'لا يمكن الوصول للوحة التحكم بعد إعادة تعيين كلمة المرور',
    'قمت بإعادة تعيين كلمة المرور ولكن الآن لا يمكنني تسجيل الدخول للوحة التحكم. أحصل على خطأ "بيانات اعتماد غير صحيحة".',
    'in_progress',
    (SELECT id FROM ticket_priorities WHERE name = 'High'),
    (SELECT id FROM ticket_categories WHERE name = 'Technical'),
    'a3333333-3333-3333-3333-333333333333',
    'c1111111-1111-1111-1111-111111111111',
    'web',
    ARRAY['login', 'password', 'dashboard'],
    '{
        "browser": "Chrome 120.0",
        "ip_address": "192.168.1.100",
        "user_agent": "Mozilla/5.0..."
    }'
),
(
    'b2222222-2222-2222-2222-222222222222',
    'استفسار عن رسوم الشهر الماضي',
    'أحتاج إيضاحاً حول رسوم الشهر الماضي. يبدو أن هناك رسوماً إضافية لا أتعرف عليها.',
    'open',
    (SELECT id FROM ticket_priorities WHERE name = 'Medium'),
    (SELECT id FROM ticket_categories WHERE name = 'Billing'),
    NULL,
    'c2222222-2222-2222-2222-222222222222',
    'email',
    ARRAY['billing', 'charges', 'inquiry'],
    '{
        "invoice_id": "INV-2024-001",
        "amount_disputed": 50.00
    }'
),
(
    'b3333333-3333-3333-3333-333333333333',
    'طلب ميزة: دعم الوضع الليلي',
    'أود أن أرى دعم الوضع الليلي في التطبيق. العديد من المستخدمين طلبوا هذه الميزة.',
    'open',
    (SELECT id FROM ticket_priorities WHERE name = 'Low'),
    (SELECT id FROM ticket_categories WHERE name = 'General'),
    'a4444444-4444-4444-4444-444444444444',
    'c1111111-1111-1111-1111-111111111111',
    'web',
    ARRAY['feature-request', 'ui', 'dark-mode'],
    '{
        "votes": 15,
        "estimated_effort": "medium"
    }'
);

-- Create sample messages
INSERT INTO ticket_messages (
    ticket_id, user_id, message, message_type, is_internal
) VALUES
(
    'b1111111-1111-1111-1111-111111111111',
    'c1111111-1111-1111-1111-111111111111',
    'قمت بإعادة تعيين كلمة المرور ولكن الآن لا يمكنني تسجيل الدخول للوحة التحكم. أحصل على خطأ "بيانات اعتماد غير صحيحة".',
    'comment',
    false
),
(
    'b1111111-1111-1111-1111-111111111111',
    'a3333333-3333-3333-3333-333333333333',
    'مرحباً مريم، لقد تحققت من حسابك وإعادة تعيين كلمة المرور تمت بنجاح. يرجى محاولة مسح ذاكرة التخزين المؤقت وملفات تعريف الارتباط في المتصفح، ثم المحاولة مرة أخرى.',
    'comment',
    false
),
(
    'b1111111-1111-1111-1111-111111111111',
    'a3333333-3333-3333-3333-333333333333',
    'جرب العميل متصفحات متعددة. يتم فحص نظام إدارة الجلسات.',
    'internal_note',
    true
),
(
    'b2222222-2222-2222-2222-222222222222',
    'c2222222-2222-2222-2222-222222222222',
    'أحتاج إيضاحاً حول رسوم الشهر الماضي. يبدو أن هناك رسوماً إضافية لا أتعرف عليها.',
    'comment',
    false
),
(
    'b3333333-3333-3333-3333-333333333333',
    'c1111111-1111-1111-1111-111111111111',
    'أود أن أرى دعم الوضع الليلي في التطبيق. العديد من المستخدمين طلبوا هذه الميزة.',
    'comment',
    false
),
(
    'b3333333-3333-3333-3333-333333333333',
    'a4444444-4444-4444-4444-444444444444',
    'شكراً لك على الاقتراح! لقد أضفت هذا إلى قائمة الميزات المؤجلة. سيقوم فريق المنتج بمراجعة هذا مع طلبات تحسين واجهة المستخدم الأخرى.',
    'comment',
    false
);

-- =====================================================
-- SEED DATA FOR TECHCORP TENANT (Multi-tenant)
-- =====================================================

-- Set context to techcorp tenant
SELECT set_tenant_context('tenant_techcorp');

-- Create locations for multi-tenant setup
INSERT INTO locations (id, name, code, address, settings) VALUES
(
    'd1111111-1111-1111-1111-111111111111',
    'New York Office',
    'NYC',
    '123 Broadway, New York, NY 10001',
    '{
        "timezone": "America/New_York",
        "working_hours": {
            "start": "09:00",
            "end": "17:00"
        },
        "contact": {
            "phone": "+1-212-555-0100",
            "email": "nyoffice@techcorp.com"
        }
    }'
),
(
    'd2222222-2222-2222-2222-222222222222',
    'San Francisco Office',
    'SFO',
    '456 Market Street, San Francisco, CA 94102',
    '{
        "timezone": "America/Los_Angeles",
        "working_hours": {
            "start": "08:00",
            "end": "16:00"
        },
        "contact": {
            "phone": "+1-415-555-0200",
            "email": "sfooffice@techcorp.com"
        }
    }'
);

-- Create teams for techcorp
INSERT INTO teams (id, name, description, settings) VALUES
(
    '33333333-3333-3333-3333-333333333333',
    'IT Support',
    'Internal IT support for all locations',
    '{
        "distribution_method": "location_based",
        "max_tickets_per_agent": 25,
        "auto_assign": true,
        "escalation_hours": 4
    }'
),
(
    '44444444-4444-4444-4444-444444444444',
    'Help Desk',
    'General help desk for employee support',
    '{
        "distribution_method": "round_robin",
        "max_tickets_per_agent": 30,
        "auto_assign": true,
        "business_hours_only": true
    }'
);

-- Create users for techcorp
INSERT INTO users (id, email, name, role, team_id, location_id, status, settings) VALUES
(
    'ec111111-1111-1111-1111-111111111111',
    'admin@techcorp.com',
    'Tech Admin',
    'system_admin',
    NULL,
    'd1111111-1111-1111-1111-111111111111',
    'active',
    '{"admin_level": "super"}'
),
(
    'ec222222-2222-2222-2222-222222222222',
    'manager.nyc@techcorp.com',
    'NYC Support Manager',
    'support_manager',
    '33333333-3333-3333-3333-333333333333',
    'd1111111-1111-1111-1111-111111111111',
    'active',
    '{"location_scope": "NYC"}'
),
(
    'ec333333-3333-3333-3333-333333333333',
    'agent.nyc@techcorp.com',
    'NYC IT Support',
    'support_agent',
    '33333333-3333-3333-3333-333333333333',
    'd1111111-1111-1111-1111-111111111111',
    'active',
    '{"certifications": ["CompTIA A+", "Microsoft 365"]}'
),
(
    'ec444444-4444-4444-4444-444444444444',
    'employee1@techcorp.com',
    'John Employee NYC',
    'customer',
    NULL,
    'd1111111-1111-1111-1111-111111111111',
    'active',
    '{"department": "Engineering", "employee_id": "ENG001"}'
),
(
    'ec555555-5555-5555-5555-555555555555',
    'employee2@techcorp.com',
    'Jane Employee SFO',
    'customer',
    NULL,
    'd2222222-2222-2222-2222-222222222222',
    'active',
    '{"department": "Marketing", "employee_id": "MKT001"}'
);

-- Create sample tickets for techcorp
INSERT INTO tickets (
    id, title, description, status, priority_id, category_id, 
    assignee_id, customer_id, location_id, source, tags
) VALUES
(
    'ec111111-1111-1111-1111-111111111111',
    'Laptop running slow after Windows update',
    'My laptop has been running very slowly since the latest Windows update was installed.',
    'open',
    (SELECT id FROM ticket_priorities WHERE name = 'Medium'),
    (SELECT id FROM ticket_categories WHERE name = 'Technical'),
    'ec333333-3333-3333-3333-333333333333',
    'ec444444-4444-4444-4444-444444444444',
    'd1111111-1111-1111-1111-111111111111',
    'web',
    ARRAY['windows', 'performance', 'laptop']
),
(
    'ec222222-2222-2222-2222-222222222222',
    'Cannot access shared network drive',
    'I cannot access the shared network drive from my workstation. Getting access denied error.',
    'in_progress',
    (SELECT id FROM ticket_priorities WHERE name = 'High'),
    (SELECT id FROM ticket_categories WHERE name = 'Technical'),
    'ec333333-3333-3333-3333-333333333333',
    'ec555555-5555-5555-5555-555555555555',
    'd2222222-2222-2222-2222-222222222222',
    'phone',
    ARRAY['network', 'permissions', 'drive']
);

-- =====================================================
-- AUDIT LOG SAMPLE DATA
-- =====================================================

-- Reset to public schema for audit logs
SET search_path TO public;

-- Insert some audit log entries
INSERT INTO audit_logs (
    tenant_id, schema_name, action, table_name, record_id, 
    changes, user_id, ip_address
) VALUES
(
    (SELECT id FROM tenants WHERE subdomain = 'demo'),
    'tenant_demo',
    'INSERT',
    'tickets',
    'b1111111-1111-1111-1111-111111111111',
    '{"title": "Cannot access dashboard after password reset", "status": "open"}',
    'c1111111-1111-1111-1111-111111111111',
    '192.168.1.100'
),
(
    (SELECT id FROM tenants WHERE subdomain = 'demo'),
    'tenant_demo',
    'UPDATE',
    'tickets',
    'b1111111-1111-1111-1111-111111111111',
    '{"status": {"old": "open", "new": "in_progress"}, "assignee_id": {"old": null, "new": "a3333333-3333-3333-3333-333333333333"}}',
    'a3333333-3333-3333-3333-333333333333',
    '10.0.0.50'
),
(
    (SELECT id FROM tenants WHERE subdomain = 'techcorp'),
    'tenant_techcorp',
    'INSERT',
    'tickets',
    'ec111111-1111-1111-1111-111111111111',
    '{"title": "Laptop running slow after Windows update", "status": "open"}',
    'ec444444-4444-4444-4444-444444444444',
    '192.168.10.100'
);

-- =====================================================
-- NOTIFICATIONS AND SAMPLE DATA SUMMARY
-- =====================================================

-- Display summary of created data
DO $$
DECLARE
    tenant_count INTEGER;
    demo_tickets INTEGER;
    techcorp_tickets INTEGER;
BEGIN
    SELECT COUNT(*) INTO tenant_count FROM public.tenants;
    
    SET search_path TO tenant_demo;
    SELECT COUNT(*) INTO demo_tickets FROM tickets;
    
    SET search_path TO tenant_techcorp;  
    SELECT COUNT(*) INTO techcorp_tickets FROM tickets;
    
    SET search_path TO public;
    
    RAISE NOTICE '=====================================';
    RAISE NOTICE 'اكتمل إعداد بيانات نظام HSA التجريبية';
    RAISE NOTICE '=====================================';
    RAISE NOTICE 'تم إنشاء % مستأجرين', tenant_count;
    RAISE NOTICE 'المستأجر التجريبي: % تذاكر', demo_tickets;
    RAISE NOTICE 'مستأجر تك كورب: % تذاكر', techcorp_tickets;
    RAISE NOTICE '=====================================';
    RAISE NOTICE 'روابط الوصول:';
    RAISE NOTICE '- التجريبي: https://demo.localhost:3000';
    RAISE NOTICE '- تك كورب: https://techcorp.localhost:3000';
    RAISE NOTICE '- الشركة الناشئة: https://startupxyz.localhost:3000';
    RAISE NOTICE '=====================================';
END $$;

-- Reset search path
SET search_path TO public;
