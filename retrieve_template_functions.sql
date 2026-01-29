-- Script to retrieve function definitions for Admin Templates feature
-- Run this in your Supabase SQL Editor

SELECT
    n.nspname as schema_name,
    p.proname as function_name,
    pg_get_function_arguments(p.oid) as arguments,
    pg_get_functiondef(p.oid) as definition
FROM pg_proc p
JOIN pg_namespace n ON p.pronamespace = n.oid
WHERE p.proname IN (
    'create_tenant_with_schema',
    'list_templates',
    'create_template',
    'get_template',
    'update_template',
    'delete_template',
    'get_template_preview'
)
ORDER BY p.proname;
