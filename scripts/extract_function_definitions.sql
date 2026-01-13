-- =====================================================
-- Script: extract_function_definitions.sql
-- UNIFIED QUERY - Returns all results in one table
-- =====================================================

WITH tenant_schema AS (
    SELECT schema_name as name
    FROM public.tenants 
    WHERE status = 'active' AND schema_name IS NOT NULL
    LIMIT 1
)
SELECT * FROM (
    -- 1. create_ticket function
    SELECT 
        1 as sort_order,
        'FUNCTION: create_ticket (public)' as category,
        pg_get_functiondef(p.oid) as content
    FROM pg_proc p
    JOIN pg_namespace n ON p.pronamespace = n.oid
    WHERE p.proname = 'create_ticket' 
    AND n.nspname = 'public'
    
    UNION ALL
    
    -- 2. reset_ticket_sla function
    SELECT 
        2 as sort_order,
        'FUNCTION: reset_ticket_sla (public)' as category,
        pg_get_functiondef(p.oid) as content
    FROM pg_proc p
    JOIN pg_namespace n ON p.pronamespace = n.oid
    WHERE p.proname = 'reset_ticket_sla' 
    AND n.nspname = 'public'
    
    UNION ALL
    
    -- 3. escalate_ticket function (tenant)
    SELECT 
        3 as sort_order,
        'FUNCTION: escalate_ticket (tenant)' as category,
        pg_get_functiondef(p.oid) as content
    FROM pg_proc p
    JOIN pg_namespace n ON p.pronamespace = n.oid
    CROSS JOIN tenant_schema ts
    WHERE p.proname = 'escalate_ticket' 
    AND n.nspname = ts.name
    
    UNION ALL
    
    -- 4. reset_sla_on_reassignment trigger function (tenant)
    SELECT 
        4 as sort_order,
        'FUNCTION: reset_sla_on_reassignment (tenant)' as category,
        pg_get_functiondef(p.oid) as content
    FROM pg_proc p
    JOIN pg_namespace n ON p.pronamespace = n.oid
    CROSS JOIN tenant_schema ts
    WHERE p.proname = 'reset_sla_on_reassignment' 
    AND n.nspname = ts.name
    
    UNION ALL
    
    -- 5. business_settings columns
    SELECT 
        5 as sort_order,
        'TABLE: business_settings columns' as category,
        string_agg(c.column_name || ' (' || c.data_type || ')', ', ' ORDER BY c.ordinal_position) as content
    FROM information_schema.columns c
    CROSS JOIN tenant_schema ts
    WHERE c.table_name = 'business_settings'
    AND c.table_schema = ts.name
    GROUP BY c.table_schema
    
    UNION ALL
    
    -- 6. ticket_priorities SLA columns
    SELECT 
        6 as sort_order,
        'TABLE: ticket_priorities columns' as category,
        string_agg(c.column_name || ' (' || c.data_type || ')', ', ' ORDER BY c.ordinal_position) as content
    FROM information_schema.columns c
    CROSS JOIN tenant_schema ts
    WHERE c.table_name = 'ticket_priorities'
    AND c.table_schema = ts.name
    GROUP BY c.table_schema
    
    UNION ALL
    
    -- 7. Active tenant schema name
    SELECT 
        0 as sort_order,
        'INFO: Active tenant schema' as category,
        name as content
    FROM tenant_schema
    
    UNION ALL
    
    -- 8. Triggers on tickets
    SELECT 
        7 as sort_order,
        'TRIGGERS: on tickets table' as category,
        string_agg(t.trigger_name || ' (' || t.action_timing || ' ' || t.event_manipulation || ')', ', ') as content
    FROM information_schema.triggers t
    CROSS JOIN tenant_schema ts
    WHERE t.event_object_table = 'tickets'
    AND t.event_object_schema = ts.name
    GROUP BY t.event_object_schema

) results
ORDER BY sort_order;
