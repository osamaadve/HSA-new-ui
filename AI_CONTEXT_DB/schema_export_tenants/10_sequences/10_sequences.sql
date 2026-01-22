-- =====================================================
-- Script: 10_sequences.sql
-- Purpose: Export all sequences
-- Schema: tenant_nojomarwa
-- =====================================================

SELECT 
    sequence_name,
    data_type,
    start_value,
    minimum_value,
    maximum_value,
    increment,
    cycle_option
FROM information_schema.sequences
WHERE sequence_schema = 'tenant_nojomarwa'
ORDER BY sequence_name;
