-- =====================================================
-- PHASE 2: CORE CRUD FUNCTIONS FOR CONSISTENCY
-- =====================================================
-- This migration adds database functions for tickets, teams, and users
-- to ensure all API routes use database functions consistently
-- =====================================================

-- =====================================================
-- SECTION 1: TICKET FUNCTIONS
-- =====================================================

-- =====================================================
-- FUNCTION: List Tickets with Filtering and Pagination
-- =====================================================
CREATE OR REPLACE FUNCTION list_tickets(
    tenant_id_param UUID,
    user_id_param UUID,
    user_role_param TEXT,
    page_param INTEGER DEFAULT 1,
    limit_param INTEGER DEFAULT 50,
    search_param TEXT DEFAULT NULL,
    status_param TEXT DEFAULT NULL,
    priority_param TEXT DEFAULT NULL,
    category_param TEXT DEFAULT NULL,
    assignee_param TEXT DEFAULT NULL,
    team_param UUID DEFAULT NULL,
    date_from_param TIMESTAMPTZ DEFAULT NULL,
    date_to_param TIMESTAMPTZ DEFAULT NULL,
    sort_by_param TEXT DEFAULT 'created_at',
    sort_order_param TEXT DEFAULT 'desc'
) RETURNS JSON AS $$
DECLARE
    offset_val INTEGER;
    