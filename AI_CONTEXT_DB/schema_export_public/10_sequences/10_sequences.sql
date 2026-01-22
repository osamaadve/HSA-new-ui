-- =====================================================
-- Script: 10_sequences.sql
-- Purpose: Export all sequences
-- Schema: public
-- =====================================================

SELECT 
    s.sequencename,
    s.start_value,
    s.min_value,
    s.max_value,
    s.increment_by,
    s.cycle,
    s.cache_size,
    s.last_value
FROM pg_sequences s
WHERE s.schemaname = 'public'
ORDER BY s.sequencename;
