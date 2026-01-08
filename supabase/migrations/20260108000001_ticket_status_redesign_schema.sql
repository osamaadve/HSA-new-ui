-- =====================================================
-- TICKET STATUS SYSTEM REDESIGN - SCHEMA CHANGES
-- =====================================================
-- Migration: 20260108000001_ticket_status_redesign_schema.sql
-- Date: 2026-01-08
-- Purpose: Add 'solved' status, client evaluation columns, and status history tracking
-- Strategy: Option B - Keep 'resolved' as synonym for 'solved'
-- =====================================================

-- =====================================================
-- STEP 1: Update Tickets Status Constraint
-- =====================================================
-- Add 'solved' to accepted status values
-- Keep 'resolved' for backward compatibility (Option B)

DO $$
DECLARE
  schema_rec RECORD;
BEGIN
  -- Loop through all tenant schemas
  FOR schema_rec IN 
    SELECT schema_name 
    FROM information_schema.schemata 
    WHERE schema_name LIKE 'tenant_%'
  LOOP
    RAISE NOTICE 'Updating status constraint for schema: %', schema_rec.schema_name;
    
    -- Drop existing status constraint
    EXECUTE format('
      ALTER TABLE %I.tickets 
      DROP CONSTRAINT IF EXISTS tickets_status_check;
    ', schema_rec.schema_name);
    
    -- Add new constraint with both 'resolved' AND 'solved'
    EXECUTE format('
      ALTER TABLE %I.tickets 
      ADD CONSTRAINT tickets_status_check 
      CHECK (status::text = ANY (ARRAY[
        ''open''::character varying,
        ''in_progress''::character varying,
        ''pending''::character varying,
        ''resolved''::character varying,     -- Kept for backward compatibility
        ''solved''::character varying,       -- NEW: Same behavior as resolved
        ''closed''::character varying
      ]::text[]));
    ', schema_rec.schema_name);
  END LOOP;
  
  RAISE NOTICE 'Status constraint updated for all tenant schemas';
END $$;

-- =====================================================
-- STEP 2: Add Client Evaluation Columns to Tickets
-- =====================================================

DO $$
DECLARE
  schema_rec RECORD;
BEGIN
  FOR schema_rec IN 
    SELECT schema_name 
    FROM information_schema.schemata 
    WHERE schema_name LIKE 'tenant_%'
  LOOP
    RAISE NOTICE 'Adding evaluation columns to schema: %', schema_rec.schema_name;
    
    -- Add solved_at timestamp
    EXECUTE format('
      ALTER TABLE %I.tickets
      ADD COLUMN IF NOT EXISTS solved_at timestamp with time zone;
    ', schema_rec.schema_name);
    
    -- Add client_evaluation field
    EXECUTE format('
      ALTER TABLE %I.tickets
      ADD COLUMN IF NOT EXISTS client_evaluation character varying
        CHECK (client_evaluation IN (''accepted'', ''rejected'', NULL));
    ', schema_rec.schema_name);
    
    -- Add client_evaluation_at timestamp
    EXECUTE format('
      ALTER TABLE %I.tickets
      ADD COLUMN IF NOT EXISTS client_evaluation_at timestamp with time zone;
    ', schema_rec.schema_name);
    
    -- Add client_evaluation_notes
    EXECUTE format('
      ALTER TABLE %I.tickets
      ADD COLUMN IF NOT EXISTS client_evaluation_notes text;
    ', schema_rec.schema_name);
    
    -- Add client_evaluation_rating (1-5 stars, optional)
    EXECUTE format('
      ALTER TABLE %I.tickets
      ADD COLUMN IF NOT EXISTS client_evaluation_rating integer
        CHECK (client_evaluation_rating >= 1 AND client_evaluation_rating <= 5);
    ', schema_rec.schema_name);
    
    RAISE NOTICE 'Evaluation columns added to %', schema_rec.schema_name;
  END LOOP;
  
  RAISE NOTICE 'Evaluation columns added to all tenant schemas';
END $$;

-- =====================================================
-- STEP 3: Create Ticket Status History Table
-- =====================================================

DO $$
DECLARE
  schema_rec RECORD;
BEGIN
  FOR schema_rec IN 
    SELECT schema_name 
    FROM information_schema.schemata 
    WHERE schema_name LIKE 'tenant_%'
  LOOP
    RAISE NOTICE 'Creating ticket_status_history table for schema: %', schema_rec.schema_name;
    
    -- Create status history table
    EXECUTE format('
      CREATE TABLE IF NOT EXISTS %I.ticket_status_history (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        ticket_id uuid NOT NULL REFERENCES %I.tickets(id) ON DELETE CASCADE,
        from_status character varying NOT NULL,
        to_status character varying NOT NULL,
        changed_by uuid NOT NULL REFERENCES %I.users(id),
        changed_by_role character varying NOT NULL,
        reason text,
        solution_summary text,
        metadata jsonb DEFAULT ''{}''::jsonb,
        created_at timestamp with time zone NOT NULL DEFAULT now(),
        
        -- Validate transitions follow state machine rules
        CONSTRAINT valid_status_transition CHECK (
          -- open → in_progress, closed
          (from_status = ''open'' AND to_status IN (''in_progress'', ''closed'')) OR
          -- in_progress → pending, solved, resolved, closed
          (from_status = ''in_progress'' AND to_status IN (''pending'', ''solved'', ''resolved'', ''closed'')) OR
          -- pending → in_progress, closed
          (from_status = ''pending'' AND to_status IN (''in_progress'', ''closed'')) OR
          -- solved → in_progress, closed
          (from_status = ''solved'' AND to_status IN (''in_progress'', ''closed'')) OR
          -- resolved → in_progress, closed (backward compatibility)
          (from_status = ''resolved'' AND to_status IN (''in_progress'', ''closed'')) OR
          -- closed → open, in_progress (reopen)
          (from_status = ''closed'' AND to_status IN (''open'', ''in_progress''))
        )
      );
    ', schema_rec.schema_name, schema_rec.schema_name, schema_rec.schema_name);
    
    -- Create indexes for performance
    EXECUTE format('
      CREATE INDEX IF NOT EXISTS idx_ticket_status_history_ticket_id 
      ON %I.ticket_status_history(ticket_id);
    ', schema_rec.schema_name);
    
    EXECUTE format('
      CREATE INDEX IF NOT EXISTS idx_ticket_status_history_created_at 
      ON %I.ticket_status_history(created_at DESC);
    ', schema_rec.schema_name);
    
    EXECUTE format('
      CREATE INDEX IF NOT EXISTS idx_ticket_status_history_to_status 
      ON %I.ticket_status_history(to_status);
    ', schema_rec.schema_name);
    
    RAISE NOTICE 'ticket_status_history table created for %', schema_rec.schema_name;
  END LOOP;
  
  RAISE NOTICE 'ticket_status_history tables created for all tenant schemas';
END $$;

-- =====================================================
-- STEP 4: Update Template Schema Function
-- =====================================================
-- Update create_template_schema to include new columns and table

CREATE OR REPLACE FUNCTION create_template_schema_ticket_status_updates(schema_name TEXT)
RETURNS void AS $$
BEGIN
    -- Update tickets table status constraint
    EXECUTE format('
      ALTER TABLE %I.tickets 
      DROP CONSTRAINT IF EXISTS tickets_status_check;
    ', schema_name);
    
    EXECUTE format('
      ALTER TABLE %I.tickets 
      ADD CONSTRAINT tickets_status_check 
      CHECK (status::text = ANY (ARRAY[
        ''open''::character varying,
        ''in_progress''::character varying,
        ''pending''::character varying,
        ''resolved''::character varying,
        ''solved''::character varying,
        ''closed''::character varying
      ]::text[]));
    ', schema_name);
    
    -- Add evaluation columns
    EXECUTE format('
      ALTER TABLE %I.tickets
      ADD COLUMN IF NOT EXISTS solved_at timestamp with time zone,
      ADD COLUMN IF NOT EXISTS client_evaluation character varying
        CHECK (client_evaluation IN (''accepted'', ''rejected'', NULL)),
      ADD COLUMN IF NOT EXISTS client_evaluation_at timestamp with time zone,
      ADD COLUMN IF NOT EXISTS client_evaluation_notes text,
      ADD COLUMN IF NOT EXISTS client_evaluation_rating integer
        CHECK (client_evaluation_rating >= 1 AND client_evaluation_rating <= 5);
    ', schema_name);
    
    -- Create status history table
    EXECUTE format('
      CREATE TABLE IF NOT EXISTS %I.ticket_status_history (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        ticket_id uuid NOT NULL REFERENCES %I.tickets(id) ON DELETE CASCADE,
        from_status character varying NOT NULL,
        to_status character varying NOT NULL,
        changed_by uuid NOT NULL REFERENCES %I.users(id),
        changed_by_role character varying NOT NULL,
        reason text,
        solution_summary text,
        metadata jsonb DEFAULT ''{}''::jsonb,
        created_at timestamp with time zone NOT NULL DEFAULT now(),
        
        CONSTRAINT valid_status_transition CHECK (
          (from_status = ''open'' AND to_status IN (''in_progress'', ''closed'')) OR
          (from_status = ''in_progress'' AND to_status IN (''pending'', ''solved'', ''resolved'', ''closed'')) OR
          (from_status = ''pending'' AND to_status IN (''in_progress'', ''closed'')) OR
          (from_status = ''solved'' AND to_status IN (''in_progress'', ''closed'')) OR
          (from_status = ''resolved'' AND to_status IN (''in_progress'', ''closed'')) OR
          (from_status = ''closed'' AND to_status IN (''open'', ''in_progress''))
        )
      );
      
      CREATE INDEX IF NOT EXISTS idx_ticket_status_history_ticket_id 
      ON %I.ticket_status_history(ticket_id);
      
      CREATE INDEX IF NOT EXISTS idx_ticket_status_history_created_at 
      ON %I.ticket_status_history(created_at DESC);
    ', schema_name, schema_name, schema_name, schema_name, schema_name);
    
    RAISE NOTICE 'Ticket status updates applied to template schema: %', schema_name;
END;
$$ LANGUAGE plpgsql;

-- Apply to all template schemas
SELECT create_template_schema_ticket_status_updates('template_hotel');
SELECT create_template_schema_ticket_status_updates('template_hospital');
SELECT create_template_schema_ticket_status_updates('template_software');
SELECT create_template_schema_ticket_status_updates('template_education');
SELECT create_template_schema_ticket_status_updates('template_retail');
SELECT create_template_schema_ticket_status_updates('template_realestate');
SELECT create_template_schema_ticket_status_updates('template_manufacturing');
SELECT create_template_schema_ticket_status_updates('template_finance');

-- =====================================================
-- VERIFICATION QUERIES
-- =====================================================

-- Verify status constraint includes 'solved'
DO $$
DECLARE
  constraint_def text;
BEGIN
  SELECT pg_get_constraintdef(c.oid) INTO constraint_def
  FROM pg_constraint c
  JOIN pg_class t ON c.conrelid = t.oid
  JOIN pg_namespace n ON t.relnamespace = n.oid
  WHERE t.relname = 'tickets'
    AND c.conname = 'tickets_status_check'
    AND n.nspname LIKE 'tenant_%'
  LIMIT 1;
  
  IF constraint_def LIKE '%solved%' THEN
    RAISE NOTICE '✓ Status constraint successfully updated with solved status';
  ELSE
    RAISE WARNING '✗ Status constraint does not include solved - verification failed';
  END IF;
END $$;

-- Verify evaluation columns exist
DO $$
DECLARE
  column_count integer;
BEGIN
  SELECT COUNT(*) INTO column_count
  FROM information_schema.columns
  WHERE table_schema LIKE 'tenant_%'
    AND table_name = 'tickets'
    AND column_name IN ('solved_at', 'client_evaluation', 'client_evaluation_at', 
                        'client_evaluation_notes', 'client_evaluation_rating')
  LIMIT 1;
  
  IF column_count = 5 THEN
    RAISE NOTICE '✓ All 5 evaluation columns successfully added';
  ELSE
    RAISE WARNING '✗ Expected 5 evaluation columns, found % - verification failed', column_count;
  END IF;
END $$;

-- Verify status history table exists
DO $$
DECLARE
  table_count integer;
BEGIN
  SELECT COUNT(*) INTO table_count
  FROM information_schema.tables
  WHERE table_schema LIKE 'tenant_%'
    AND table_name = 'ticket_status_history';
  
  IF table_count > 0 THEN
    RAISE NOTICE '✓ ticket_status_history table successfully created in % schemas', table_count;
  ELSE
    RAISE WARNING '✗ ticket_status_history table not found - verification failed';
  END IF;
END $$;

-- =====================================================
-- MIGRATION COMPLETE
-- =====================================================
-- Summary of changes:
-- ✓ Added 'solved' to status constraint (keeping 'resolved' for compatibility)
-- ✓ Added 5 evaluation columns to tickets table
-- ✓ Created ticket_status_history table with indexes
-- ✓ Updated all template schemas
-- ✓ Added verification checks
-- =====================================================
