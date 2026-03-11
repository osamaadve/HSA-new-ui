-- =====================================================
-- PRODUCT & SERVICE DISPLAY - TABLES AND RPC FUNCTIONS
-- =====================================================
-- 
-- This script adds Product & Service Display functionality:
-- 1. Alters service_catalog to add image + featured columns
-- 2. Creates product_categories table
-- 3. Creates products table (for commercial/e-commerce tenants)
-- 4. Creates customer_favorites table
-- 5. Creates service_views table (analytics)
-- 6. Creates RPC functions for search, discovery, and public catalog
--
-- USAGE:
--   SELECT public.setup_product_service_display('tenant_name');
--   -- OR for template:
--   SELECT public.setup_product_service_display('template');
--
-- =====================================================

-- =====================================================
-- MAIN SETUP FUNCTION
-- =====================================================

CREATE OR REPLACE FUNCTION public.setup_product_service_display(p_schema_name TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_result JSONB := '{"success": false}'::JSONB;
    v_tables_created INT := 0;
    v_columns_added INT := 0;
    v_functions_created INT := 0;
    v_indexes_created INT := 0;
BEGIN
    -- Validate schema exists
    IF NOT EXISTS (SELECT 1 FROM information_schema.schemata WHERE schema_name = p_schema_name) THEN
        RETURN jsonb_build_object(
            'success', false,
            'error', format('Schema %s does not exist', p_schema_name)
        );
    END IF;

    RAISE NOTICE '======================================';
    RAISE NOTICE 'Setting up Product & Service Display for schema: %', p_schema_name;
    RAISE NOTICE '======================================';

    -- ========================================
    -- STEP 1: ALTER service_catalog - Add image + featured columns
    -- ========================================
    RAISE NOTICE 'Step 1: Adding columns to service_catalog...';
    
    -- Add images column (JSONB array of image objects)
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_schema = p_schema_name 
        AND table_name = 'service_catalog' 
        AND column_name = 'images'
    ) THEN
        EXECUTE format('ALTER TABLE %I.service_catalog ADD COLUMN images jsonb DEFAULT ''[]''::jsonb', p_schema_name);
        v_columns_added := v_columns_added + 1;
        RAISE NOTICE '  + Added column: images';
    END IF;

    -- Add thumbnail_url column
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_schema = p_schema_name 
        AND table_name = 'service_catalog' 
        AND column_name = 'thumbnail_url'
    ) THEN
        EXECUTE format('ALTER TABLE %I.service_catalog ADD COLUMN thumbnail_url text', p_schema_name);
        v_columns_added := v_columns_added + 1;
        RAISE NOTICE '  + Added column: thumbnail_url';
    END IF;

    -- Add video_url column
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_schema = p_schema_name 
        AND table_name = 'service_catalog' 
        AND column_name = 'video_url'
    ) THEN
        EXECUTE format('ALTER TABLE %I.service_catalog ADD COLUMN video_url text', p_schema_name);
        v_columns_added := v_columns_added + 1;
        RAISE NOTICE '  + Added column: video_url';
    END IF;

    -- Add gallery_enabled column
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_schema = p_schema_name 
        AND table_name = 'service_catalog' 
        AND column_name = 'gallery_enabled'
    ) THEN
        EXECUTE format('ALTER TABLE %I.service_catalog ADD COLUMN gallery_enabled boolean DEFAULT true', p_schema_name);
        v_columns_added := v_columns_added + 1;
        RAISE NOTICE '  + Added column: gallery_enabled';
    END IF;

    -- Add is_featured column
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_schema = p_schema_name 
        AND table_name = 'service_catalog' 
        AND column_name = 'is_featured'
    ) THEN
        EXECUTE format('ALTER TABLE %I.service_catalog ADD COLUMN is_featured boolean DEFAULT false', p_schema_name);
        v_columns_added := v_columns_added + 1;
        RAISE NOTICE '  + Added column: is_featured';
    END IF;

    -- Add index for featured services
    IF NOT EXISTS (
        SELECT 1 FROM pg_indexes 
        WHERE schemaname = p_schema_name 
        AND indexname = 'idx_service_catalog_featured'
    ) THEN
        EXECUTE format('CREATE INDEX idx_service_catalog_featured ON %I.service_catalog(is_featured) WHERE is_active = true AND is_featured = true', p_schema_name);
        v_indexes_created := v_indexes_created + 1;
        RAISE NOTICE '  + Created index: idx_service_catalog_featured';
    END IF;

    -- ========================================
    -- STEP 2: Create product_categories table
    -- ========================================
    RAISE NOTICE 'Step 2: Creating product_categories table...';
    
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.tables 
        WHERE table_schema = p_schema_name 
        AND table_name = 'product_categories'
    ) THEN
        EXECUTE format($table$
            CREATE TABLE %I.product_categories (
                id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
                parent_id uuid REFERENCES %I.product_categories(id) ON DELETE SET NULL,
                
                name_ar varchar(100) NOT NULL,
                name_en varchar(100),
                description_ar text,
                description_en text,
                
                icon varchar(50),
                color varchar(20),
                image_url text,
                
                display_order integer DEFAULT 0,
                is_featured boolean DEFAULT false,
                is_active boolean DEFAULT true,
                
                metadata jsonb DEFAULT '{}',
                created_at timestamptz DEFAULT now(),
                updated_at timestamptz DEFAULT now()
            )
        $table$, p_schema_name, p_schema_name);
        
        v_tables_created := v_tables_created + 1;
        RAISE NOTICE '  + Created table: product_categories';

        -- Create indexes
        EXECUTE format('CREATE INDEX idx_product_categories_parent ON %I.product_categories(parent_id)', p_schema_name);
        EXECUTE format('CREATE INDEX idx_product_categories_active ON %I.product_categories(is_active) WHERE is_active = true', p_schema_name);
        EXECUTE format('CREATE INDEX idx_product_categories_featured ON %I.product_categories(is_featured) WHERE is_active = true AND is_featured = true', p_schema_name);
        v_indexes_created := v_indexes_created + 3;
        RAISE NOTICE '  + Created indexes for product_categories';
    END IF;

    -- ========================================
    -- STEP 3: Create products table
    -- ========================================
    RAISE NOTICE 'Step 3: Creating products table...';
    
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.tables 
        WHERE table_schema = p_schema_name 
        AND table_name = 'products'
    ) THEN
        EXECUTE format($table$
            CREATE TABLE %I.products (
                id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
                category_id uuid REFERENCES %I.product_categories(id) ON DELETE SET NULL,
                
                name_ar varchar(200) NOT NULL,
                name_en varchar(200),
                description_ar text,
                description_en text,
                short_description_ar varchar(500),
                
                -- Pricing
                price decimal(10,2),
                sale_price decimal(10,2),
                currency varchar(3) DEFAULT 'SAR',
                
                -- Media
                thumbnail_url text,
                images jsonb DEFAULT '[]'::jsonb,
                video_url text,
                
                -- Inventory
                sku varchar(50),
                stock_quantity integer DEFAULT 0,
                track_inventory boolean DEFAULT false,
                low_stock_threshold integer DEFAULT 5,
                
                -- Metadata
                tags jsonb DEFAULT '[]',
                specifications jsonb DEFAULT '[]',
                
                is_featured boolean DEFAULT false,
                is_active boolean DEFAULT true,
                display_order integer DEFAULT 0,
                
                created_at timestamptz DEFAULT now(),
                updated_at timestamptz DEFAULT now()
            )
        $table$, p_schema_name, p_schema_name);
        
        v_tables_created := v_tables_created + 1;
        RAISE NOTICE '  + Created table: products';

        -- Create indexes
        EXECUTE format('CREATE INDEX idx_products_category ON %I.products(category_id)', p_schema_name);
        EXECUTE format('CREATE INDEX idx_products_active ON %I.products(is_active) WHERE is_active = true', p_schema_name);
        EXECUTE format('CREATE INDEX idx_products_featured ON %I.products(is_featured) WHERE is_active = true AND is_featured = true', p_schema_name);
        EXECUTE format('CREATE INDEX idx_products_sku ON %I.products(sku) WHERE sku IS NOT NULL', p_schema_name);
        EXECUTE format('CREATE INDEX idx_products_name_search ON %I.products USING gin (to_tsvector(''arabic'', name_ar))', p_schema_name);
        v_indexes_created := v_indexes_created + 5;
        RAISE NOTICE '  + Created indexes for products';
    END IF;

    -- ========================================
    -- STEP 4: Create customer_favorites table
    -- ========================================
    RAISE NOTICE 'Step 4: Creating customer_favorites table...';
    
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.tables 
        WHERE table_schema = p_schema_name 
        AND table_name = 'customer_favorites'
    ) THEN
        EXECUTE format($table$
            CREATE TABLE %I.customer_favorites (
                id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
                user_id uuid NOT NULL REFERENCES %I.users(id) ON DELETE CASCADE,
                
                -- Can favorite services or products
                service_catalog_id uuid REFERENCES %I.service_catalog(id) ON DELETE CASCADE,
                product_id uuid REFERENCES %I.products(id) ON DELETE CASCADE,
                
                notes text,
                created_at timestamptz DEFAULT now(),
                
                -- Ensure at least one reference
                CONSTRAINT favorites_has_item CHECK (
                    service_catalog_id IS NOT NULL OR product_id IS NOT NULL
                ),
                -- Prevent duplicates
                CONSTRAINT favorites_unique_service UNIQUE (user_id, service_catalog_id),
                CONSTRAINT favorites_unique_product UNIQUE (user_id, product_id)
            )
        $table$, p_schema_name, p_schema_name, p_schema_name, p_schema_name);
        
        v_tables_created := v_tables_created + 1;
        RAISE NOTICE '  + Created table: customer_favorites';

        -- Create indexes
        EXECUTE format('CREATE INDEX idx_customer_favorites_user ON %I.customer_favorites(user_id)', p_schema_name);
        EXECUTE format('CREATE INDEX idx_customer_favorites_service ON %I.customer_favorites(service_catalog_id) WHERE service_catalog_id IS NOT NULL', p_schema_name);
        EXECUTE format('CREATE INDEX idx_customer_favorites_product ON %I.customer_favorites(product_id) WHERE product_id IS NOT NULL', p_schema_name);
        v_indexes_created := v_indexes_created + 3;
        RAISE NOTICE '  + Created indexes for customer_favorites';
    END IF;

    -- ========================================
    -- STEP 5: Create service_views table (Analytics)
    -- ========================================
    RAISE NOTICE 'Step 5: Creating service_views table...';
    
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.tables 
        WHERE table_schema = p_schema_name 
        AND table_name = 'service_views'
    ) THEN
        EXECUTE format($table$
            CREATE TABLE %I.service_views (
                id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
                service_catalog_id uuid REFERENCES %I.service_catalog(id) ON DELETE CASCADE,
                product_id uuid REFERENCES %I.products(id) ON DELETE CASCADE,
                
                user_id uuid REFERENCES %I.users(id) ON DELETE SET NULL,
                session_id varchar(100),
                channel varchar(30) DEFAULT 'web',
                
                referrer text,
                user_agent text,
                
                viewed_at timestamptz DEFAULT now(),
                
                -- Ensure at least one reference
                CONSTRAINT service_views_has_item CHECK (
                    service_catalog_id IS NOT NULL OR product_id IS NOT NULL
                )
            )
        $table$, p_schema_name, p_schema_name, p_schema_name, p_schema_name);
        
        v_tables_created := v_tables_created + 1;
        RAISE NOTICE '  + Created table: service_views';

        -- Create indexes for analytics queries
        EXECUTE format('CREATE INDEX idx_service_views_service ON %I.service_views(service_catalog_id, viewed_at) WHERE service_catalog_id IS NOT NULL', p_schema_name);
        EXECUTE format('CREATE INDEX idx_service_views_product ON %I.service_views(product_id, viewed_at) WHERE product_id IS NOT NULL', p_schema_name);
        EXECUTE format('CREATE INDEX idx_service_views_user ON %I.service_views(user_id) WHERE user_id IS NOT NULL', p_schema_name);
        EXECUTE format('CREATE INDEX idx_service_views_date ON %I.service_views(viewed_at)', p_schema_name);
        EXECUTE format('CREATE INDEX idx_service_views_channel ON %I.service_views(channel, viewed_at)', p_schema_name);
        v_indexes_created := v_indexes_created + 5;
        RAISE NOTICE '  + Created indexes for service_views';
    END IF;

    -- ========================================
    -- STEP 6: Create update triggers for new tables
    -- ========================================
    RAISE NOTICE 'Step 6: Creating update triggers...';

    -- Trigger function for product_categories
    EXECUTE format($func$
        CREATE OR REPLACE FUNCTION %I.update_product_categories_updated_at()
        RETURNS TRIGGER AS $trigger$
        BEGIN
            NEW.updated_at = now();
            RETURN NEW;
        END;
        $trigger$ LANGUAGE plpgsql
    $func$, p_schema_name);

    -- Trigger for product_categories
    IF NOT EXISTS (
        SELECT 1 FROM pg_trigger 
        WHERE tgname = 'tr_product_categories_updated_at'
    ) THEN
        EXECUTE format('
            CREATE TRIGGER tr_product_categories_updated_at
            BEFORE UPDATE ON %I.product_categories
            FOR EACH ROW EXECUTE FUNCTION %I.update_product_categories_updated_at()
        ', p_schema_name, p_schema_name);
        RAISE NOTICE '  + Created trigger: tr_product_categories_updated_at';
    END IF;

    -- Trigger function for products
    EXECUTE format($func$
        CREATE OR REPLACE FUNCTION %I.update_products_updated_at()
        RETURNS TRIGGER AS $trigger$
        BEGIN
            NEW.updated_at = now();
            RETURN NEW;
        END;
        $trigger$ LANGUAGE plpgsql
    $func$, p_schema_name);

    -- Trigger for products
    IF NOT EXISTS (
        SELECT 1 FROM pg_trigger 
        WHERE tgname = 'tr_products_updated_at'
    ) THEN
        EXECUTE format('
            CREATE TRIGGER tr_products_updated_at
            BEFORE UPDATE ON %I.products
            FOR EACH ROW EXECUTE FUNCTION %I.update_products_updated_at()
        ', p_schema_name, p_schema_name);
        RAISE NOTICE '  + Created trigger: tr_products_updated_at';
    END IF;

    -- ========================================
    -- STEP 7: Create RPC Functions
    -- ========================================
    RAISE NOTICE 'Step 7: Creating RPC functions...';

    -- 7.1 Search services with enhanced results
    EXECUTE format($func$
        CREATE OR REPLACE FUNCTION %I.search_services(
            p_query text DEFAULT NULL,
            p_section_code varchar DEFAULT NULL,
            p_featured_only boolean DEFAULT false,
            p_max_results integer DEFAULT 10
        ) RETURNS TABLE (
            id uuid,
            service_name_ar varchar,
            section_code varchar,
            section_name_ar varchar,
            fees_text varchar,
            fees_amount integer,
            duration_text varchar,
            thumbnail_url text,
            is_featured boolean,
            relevance_score float
        )
        LANGUAGE plpgsql
        SECURITY DEFINER
        AS $inner$
        BEGIN
            RETURN QUERY
            SELECT 
                s.id,
                s.service_name_ar,
                s.section_code,
                s.section_name_ar,
                s.fees_text,
                s.fees_amount,
                s.duration_text,
                s.thumbnail_url,
                s.is_featured,
                CASE 
                    WHEN p_query IS NULL THEN 1.0
                    WHEN s.service_name_ar ILIKE '%%' || p_query || '%%' THEN 
                        CASE WHEN s.service_name_ar ILIKE p_query THEN 1.0 ELSE 0.8 END
                    WHEN s.description_ar ILIKE '%%' || p_query || '%%' THEN 0.6
                    ELSE 0.4
                END::float AS relevance_score
            FROM %I.service_catalog s
            WHERE s.is_active = true
                AND (p_section_code IS NULL OR s.section_code = p_section_code)
                AND (NOT p_featured_only OR s.is_featured = true)
                AND (
                    p_query IS NULL 
                    OR s.service_name_ar ILIKE '%%' || p_query || '%%'
                    OR s.description_ar ILIKE '%%' || p_query || '%%'
                )
            ORDER BY 
                s.is_featured DESC,
                relevance_score DESC,
                s.display_order,
                s.service_name_ar
            LIMIT p_max_results;
        END;
        $inner$
    $func$, p_schema_name, p_schema_name);
    v_functions_created := v_functions_created + 1;
    RAISE NOTICE '  + Created function: search_services';

    -- 7.2 Search products
    EXECUTE format($func$
        CREATE OR REPLACE FUNCTION %I.search_products(
            p_query text DEFAULT NULL,
            p_category_id uuid DEFAULT NULL,
            p_featured_only boolean DEFAULT false,
            p_min_price decimal DEFAULT NULL,
            p_max_price decimal DEFAULT NULL,
            p_max_results integer DEFAULT 10
        ) RETURNS TABLE (
            id uuid,
            name_ar varchar,
            name_en varchar,
            category_id uuid,
            category_name_ar varchar,
            price decimal,
            sale_price decimal,
            currency varchar,
            thumbnail_url text,
            is_featured boolean,
            stock_quantity integer,
            relevance_score float
        )
        LANGUAGE plpgsql
        SECURITY DEFINER
        AS $inner$
        BEGIN
            RETURN QUERY
            SELECT 
                p.id,
                p.name_ar,
                p.name_en,
                p.category_id,
                pc.name_ar AS category_name_ar,
                p.price,
                p.sale_price,
                p.currency,
                p.thumbnail_url,
                p.is_featured,
                p.stock_quantity,
                CASE 
                    WHEN p_query IS NULL THEN 1.0
                    WHEN p.name_ar ILIKE '%%' || p_query || '%%' THEN 
                        CASE WHEN p.name_ar ILIKE p_query THEN 1.0 ELSE 0.8 END
                    WHEN p.description_ar ILIKE '%%' || p_query || '%%' THEN 0.6
                    ELSE 0.4
                END::float AS relevance_score
            FROM %I.products p
            LEFT JOIN %I.product_categories pc ON p.category_id = pc.id
            WHERE p.is_active = true
                AND (p_category_id IS NULL OR p.category_id = p_category_id)
                AND (NOT p_featured_only OR p.is_featured = true)
                AND (p_min_price IS NULL OR COALESCE(p.sale_price, p.price) >= p_min_price)
                AND (p_max_price IS NULL OR COALESCE(p.sale_price, p.price) <= p_max_price)
                AND (
                    p_query IS NULL 
                    OR p.name_ar ILIKE '%%' || p_query || '%%'
                    OR p.name_en ILIKE '%%' || p_query || '%%'
                    OR p.description_ar ILIKE '%%' || p_query || '%%'
                )
            ORDER BY 
                p.is_featured DESC,
                relevance_score DESC,
                p.display_order,
                p.name_ar
            LIMIT p_max_results;
        END;
        $inner$
    $func$, p_schema_name, p_schema_name, p_schema_name);
    v_functions_created := v_functions_created + 1;
    RAISE NOTICE '  + Created function: search_products';

    -- 7.3 Get popular services
    EXECUTE format($func$
        CREATE OR REPLACE FUNCTION %I.get_popular_services(
            p_limit integer DEFAULT 10,
            p_days integer DEFAULT 30
        ) RETURNS TABLE (
            service_id uuid,
            service_name_ar varchar,
            section_code varchar,
            section_name_ar varchar,
            thumbnail_url text,
            view_count bigint,
            ticket_count bigint
        )
        LANGUAGE plpgsql
        SECURITY DEFINER
        AS $inner$
        BEGIN
            RETURN QUERY
            SELECT 
                s.id AS service_id,
                s.service_name_ar,
                s.section_code,
                s.section_name_ar,
                s.thumbnail_url,
                COALESCE(sv.view_count, 0) AS view_count,
                COALESCE(tc.ticket_count, 0) AS ticket_count
            FROM %I.service_catalog s
            LEFT JOIN (
                SELECT service_catalog_id, COUNT(*) AS view_count
                FROM %I.service_views
                WHERE viewed_at > now() - (p_days || ' days')::interval
                AND service_catalog_id IS NOT NULL
                GROUP BY service_catalog_id
            ) sv ON s.id = sv.service_catalog_id
            LEFT JOIN (
                SELECT service_catalog_id, COUNT(*) AS ticket_count
                FROM %I.tickets
                WHERE created_at > now() - (p_days || ' days')::interval
                AND service_catalog_id IS NOT NULL
                GROUP BY service_catalog_id
            ) tc ON s.id = tc.service_catalog_id
            WHERE s.is_active = true
            ORDER BY (COALESCE(sv.view_count, 0) + COALESCE(tc.ticket_count, 0) * 2) DESC
            LIMIT p_limit;
        END;
        $inner$
    $func$, p_schema_name, p_schema_name, p_schema_name, p_schema_name);
    v_functions_created := v_functions_created + 1;
    RAISE NOTICE '  + Created function: get_popular_services';

    -- 7.4 Get popular products
    EXECUTE format($func$
        CREATE OR REPLACE FUNCTION %I.get_popular_products(
            p_limit integer DEFAULT 10,
            p_days integer DEFAULT 30
        ) RETURNS TABLE (
            product_id uuid,
            name_ar varchar,
            category_name_ar varchar,
            price decimal,
            sale_price decimal,
            thumbnail_url text,
            view_count bigint
        )
        LANGUAGE plpgsql
        SECURITY DEFINER
        AS $inner$
        BEGIN
            RETURN QUERY
            SELECT 
                p.id AS product_id,
                p.name_ar,
                pc.name_ar AS category_name_ar,
                p.price,
                p.sale_price,
                p.thumbnail_url,
                COALESCE(sv.view_count, 0) AS view_count
            FROM %I.products p
            LEFT JOIN %I.product_categories pc ON p.category_id = pc.id
            LEFT JOIN (
                SELECT product_id, COUNT(*) AS view_count
                FROM %I.service_views
                WHERE viewed_at > now() - (p_days || ' days')::interval
                AND product_id IS NOT NULL
                GROUP BY product_id
            ) sv ON p.id = sv.product_id
            WHERE p.is_active = true
            ORDER BY view_count DESC, p.display_order
            LIMIT p_limit;
        END;
        $inner$
    $func$, p_schema_name, p_schema_name, p_schema_name, p_schema_name);
    v_functions_created := v_functions_created + 1;
    RAISE NOTICE '  + Created function: get_popular_products';

    -- 7.5 Get service recommendations for user
    EXECUTE format($func$
        CREATE OR REPLACE FUNCTION %I.get_service_recommendations(
            p_user_id uuid,
            p_limit integer DEFAULT 5
        ) RETURNS TABLE (
            service_id uuid,
            service_name_ar varchar,
            section_code varchar,
            thumbnail_url text,
            reason varchar
        )
        LANGUAGE plpgsql
        SECURITY DEFINER
        AS $inner$
        BEGIN
            RETURN QUERY
            -- First: recently viewed by user
            (
                SELECT DISTINCT ON (s.id)
                    s.id AS service_id,
                    s.service_name_ar,
                    s.section_code,
                    s.thumbnail_url,
                    'recently_viewed'::varchar AS reason
                FROM %I.service_views sv
                JOIN %I.service_catalog s ON sv.service_catalog_id = s.id
                WHERE sv.user_id = p_user_id
                AND s.is_active = true
                ORDER BY s.id, sv.viewed_at DESC
                LIMIT p_limit
            )
            UNION ALL
            -- Then: popular in same sections user has viewed
            (
                SELECT 
                    s.id AS service_id,
                    s.service_name_ar,
                    s.section_code,
                    s.thumbnail_url,
                    'similar_interest'::varchar AS reason
                FROM %I.service_catalog s
                WHERE s.is_active = true
                AND s.section_code IN (
                    SELECT DISTINCT sc.section_code
                    FROM %I.service_views sv2
                    JOIN %I.service_catalog sc ON sv2.service_catalog_id = sc.id
                    WHERE sv2.user_id = p_user_id
                )
                AND s.id NOT IN (
                    SELECT sv3.service_catalog_id 
                    FROM %I.service_views sv3 
                    WHERE sv3.user_id = p_user_id
                    AND sv3.service_catalog_id IS NOT NULL
                )
                ORDER BY s.is_featured DESC, s.display_order
                LIMIT p_limit
            )
            LIMIT p_limit;
        END;
        $inner$
    $func$, p_schema_name, p_schema_name, p_schema_name, p_schema_name, p_schema_name, p_schema_name, p_schema_name);
    v_functions_created := v_functions_created + 1;
    RAISE NOTICE '  + Created function: get_service_recommendations';

    -- 7.6 Record service/product view
    EXECUTE format($func$
        CREATE OR REPLACE FUNCTION %I.record_view(
            p_service_catalog_id uuid DEFAULT NULL,
            p_product_id uuid DEFAULT NULL,
            p_user_id uuid DEFAULT NULL,
            p_session_id varchar DEFAULT NULL,
            p_channel varchar DEFAULT 'web',
            p_referrer text DEFAULT NULL
        ) RETURNS uuid
        LANGUAGE plpgsql
        SECURITY DEFINER
        AS $inner$
        DECLARE
            v_view_id uuid;
        BEGIN
            INSERT INTO %I.service_views (
                service_catalog_id, product_id, user_id, 
                session_id, channel, referrer
            ) VALUES (
                p_service_catalog_id, p_product_id, p_user_id,
                p_session_id, p_channel, p_referrer
            )
            RETURNING id INTO v_view_id;
            
            RETURN v_view_id;
        END;
        $inner$
    $func$, p_schema_name, p_schema_name);
    v_functions_created := v_functions_created + 1;
    RAISE NOTICE '  + Created function: record_view';

    -- 7.7 Manage customer favorites
    EXECUTE format($func$
        CREATE OR REPLACE FUNCTION %I.toggle_favorite(
            p_user_id uuid,
            p_service_catalog_id uuid DEFAULT NULL,
            p_product_id uuid DEFAULT NULL
        ) RETURNS JSONB
        LANGUAGE plpgsql
        SECURITY DEFINER
        AS $inner$
        DECLARE
            v_existing_id uuid;
            v_action varchar;
        BEGIN
            -- Check for existing favorite
            SELECT id INTO v_existing_id
            FROM %I.customer_favorites
            WHERE user_id = p_user_id
            AND (
                (p_service_catalog_id IS NOT NULL AND service_catalog_id = p_service_catalog_id)
                OR (p_product_id IS NOT NULL AND product_id = p_product_id)
            );
            
            IF v_existing_id IS NOT NULL THEN
                -- Remove favorite
                DELETE FROM %I.customer_favorites WHERE id = v_existing_id;
                v_action := 'removed';
            ELSE
                -- Add favorite
                INSERT INTO %I.customer_favorites (user_id, service_catalog_id, product_id)
                VALUES (p_user_id, p_service_catalog_id, p_product_id);
                v_action := 'added';
            END IF;
            
            RETURN jsonb_build_object(
                'success', true,
                'action', v_action
            );
        END;
        $inner$
    $func$, p_schema_name, p_schema_name, p_schema_name, p_schema_name);
    v_functions_created := v_functions_created + 1;
    RAISE NOTICE '  + Created function: toggle_favorite';

    -- 7.8 Get user favorites
    EXECUTE format($func$
        CREATE OR REPLACE FUNCTION %I.get_user_favorites(
            p_user_id uuid,
            p_type varchar DEFAULT NULL -- 'service', 'product', or NULL for all
        ) RETURNS TABLE (
            id uuid,
            item_type varchar,
            item_id uuid,
            item_name_ar varchar,
            item_thumbnail text,
            item_price decimal,
            item_section varchar,
            created_at timestamptz
        )
        LANGUAGE plpgsql
        SECURITY DEFINER
        AS $inner$
        BEGIN
            RETURN QUERY
            SELECT 
                f.id,
                CASE 
                    WHEN f.service_catalog_id IS NOT NULL THEN 'service'
                    ELSE 'product'
                END::varchar AS item_type,
                COALESCE(f.service_catalog_id, f.product_id) AS item_id,
                COALESCE(s.service_name_ar, p.name_ar)::varchar AS item_name_ar,
                COALESCE(s.thumbnail_url, p.thumbnail_url) AS item_thumbnail,
                p.price AS item_price,
                s.section_code AS item_section,
                f.created_at
            FROM %I.customer_favorites f
            LEFT JOIN %I.service_catalog s ON f.service_catalog_id = s.id
            LEFT JOIN %I.products p ON f.product_id = p.id
            WHERE f.user_id = p_user_id
            AND (
                p_type IS NULL
                OR (p_type = 'service' AND f.service_catalog_id IS NOT NULL)
                OR (p_type = 'product' AND f.product_id IS NOT NULL)
            )
            ORDER BY f.created_at DESC;
        END;
        $inner$
    $func$, p_schema_name, p_schema_name, p_schema_name, p_schema_name);
    v_functions_created := v_functions_created + 1;
    RAISE NOTICE '  + Created function: get_user_favorites';

    -- 7.9 Get product categories (hierarchical or all)
    EXECUTE format($func$
        CREATE OR REPLACE FUNCTION %I.get_product_categories(
            p_parent_id uuid DEFAULT NULL,
            p_include_inactive boolean DEFAULT false,
            p_fetch_all boolean DEFAULT false
        ) RETURNS TABLE (
            id uuid,
            parent_id uuid,
            name_ar varchar,
            name_en varchar,
            description_ar text,
            icon varchar,
            color varchar,
            image_url text,
            display_order integer,
            is_featured boolean,
            is_active boolean,
            product_count bigint,
            children_count bigint
        )
        LANGUAGE plpgsql
        SECURITY DEFINER
        AS $inner$
        BEGIN
            RETURN QUERY
            SELECT 
                c.id,
                c.parent_id,
                c.name_ar,
                c.name_en,
                c.description_ar,
                c.icon,
                c.color,
                c.image_url,
                c.display_order,
                c.is_featured,
                c.is_active,
                (SELECT COUNT(*) FROM %I.products p WHERE p.category_id = c.id AND p.is_active = true) AS product_count,
                (SELECT COUNT(*) FROM %I.product_categories cc WHERE cc.parent_id = c.id) AS children_count
            FROM %I.product_categories c
            WHERE (p_include_inactive OR c.is_active = true)
            AND (
                p_fetch_all = true
                OR (p_parent_id IS NULL AND c.parent_id IS NULL)
                OR (p_parent_id IS NOT NULL AND c.parent_id = p_parent_id)
            )
            ORDER BY c.display_order, c.name_ar;
        END;
        $inner$
    $func$, p_schema_name, p_schema_name, p_schema_name, p_schema_name);
    v_functions_created := v_functions_created + 1;
    RAISE NOTICE '  + Created function: get_product_categories';

    -- 7.10 Get service by ID with full details (updated for new columns)
    EXECUTE format($func$
        CREATE OR REPLACE FUNCTION %I.get_service_detail(
            p_service_id uuid
        ) RETURNS JSONB
        LANGUAGE plpgsql
        SECURITY DEFINER
        AS $inner$
        DECLARE
            v_result JSONB;
        BEGIN
            SELECT jsonb_build_object(
                'id', s.id,
                'section_code', s.section_code,
                'section_name_ar', s.section_name_ar,
                'agency_name_ar', s.agency_name_ar,
                'service_name_ar', s.service_name_ar,
                'description_ar', s.description_ar,
                'conditions', s.conditions,
                'required_documents', s.required_documents,
                'fees_text', s.fees_text,
                'fees_amount', s.fees_amount,
                'duration_text', s.duration_text,
                'duration_hours', s.duration_hours,
                'workflow', s.workflow,
                'legal_reference', s.legal_reference,
                'category_id', s.category_id,
                'category', CASE WHEN tc.id IS NOT NULL THEN jsonb_build_object('id', tc.id, 'name', tc.name) ELSE NULL END,
                'thumbnail_url', s.thumbnail_url,
                'images', s.images,
                'video_url', s.video_url,
                'gallery_enabled', s.gallery_enabled,
                'is_featured', s.is_featured,
                'is_active', s.is_active,
                'display_order', s.display_order,
                'created_at', s.created_at,
                'updated_at', s.updated_at
            ) INTO v_result
            FROM %I.service_catalog s
            LEFT JOIN %I.ticket_categories tc ON s.category_id = tc.id
            WHERE s.id = p_service_id;
            
            IF v_result IS NULL THEN
                RETURN jsonb_build_object('error', 'Service not found');
            END IF;
            
            RETURN v_result;
        END;
        $inner$
    $func$, p_schema_name, p_schema_name, p_schema_name);
    v_functions_created := v_functions_created + 1;
    RAISE NOTICE '  + Created function: get_service_detail';

    -- 7.11 Get product by ID with full details
    EXECUTE format($func$
        CREATE OR REPLACE FUNCTION %I.get_product_detail(
            p_product_id uuid
        ) RETURNS JSONB
        LANGUAGE plpgsql
        SECURITY DEFINER
        AS $inner$
        DECLARE
            v_result JSONB;
        BEGIN
            SELECT jsonb_build_object(
                'id', p.id,
                'category_id', p.category_id,
                'category', CASE WHEN pc.id IS NOT NULL THEN jsonb_build_object(
                    'id', pc.id, 
                    'name_ar', pc.name_ar,
                    'name_en', pc.name_en
                ) ELSE NULL END,
                'name_ar', p.name_ar,
                'name_en', p.name_en,
                'description_ar', p.description_ar,
                'description_en', p.description_en,
                'short_description_ar', p.short_description_ar,
                'price', p.price,
                'sale_price', p.sale_price,
                'currency', p.currency,
                'thumbnail_url', p.thumbnail_url,
                'images', p.images,
                'video_url', p.video_url,
                'sku', p.sku,
                'stock_quantity', p.stock_quantity,
                'track_inventory', p.track_inventory,
                'low_stock_threshold', p.low_stock_threshold,
                'tags', p.tags,
                'specifications', p.specifications,
                'is_featured', p.is_featured,
                'is_active', p.is_active,
                'display_order', p.display_order,
                'created_at', p.created_at,
                'updated_at', p.updated_at
            ) INTO v_result
            FROM %I.products p
            LEFT JOIN %I.product_categories pc ON p.category_id = pc.id
            WHERE p.id = p_product_id;
            
            IF v_result IS NULL THEN
                RETURN jsonb_build_object('error', 'Product not found');
            END IF;
            
            RETURN v_result;
        END;
        $inner$
    $func$, p_schema_name, p_schema_name, p_schema_name);
    v_functions_created := v_functions_created + 1;
    RAISE NOTICE '  + Created function: get_product_detail';

    -- ========================================
    -- SUCCESS RESULT
    -- ========================================
    v_result := jsonb_build_object(
        'success', true,
        'schema', p_schema_name,
        'tables_created', v_tables_created,
        'columns_added', v_columns_added,
        'functions_created', v_functions_created,
        'indexes_created', v_indexes_created
    );

    RAISE NOTICE '';
    RAISE NOTICE '╔══════════════════════════════════════════════════════════════╗';
    RAISE NOTICE '║  PRODUCT & SERVICE DISPLAY SETUP COMPLETE                    ║';
    RAISE NOTICE '╠══════════════════════════════════════════════════════════════╣';
    RAISE NOTICE '║  Schema: %', p_schema_name;
    RAISE NOTICE '║  Tables created: %', v_tables_created;
    RAISE NOTICE '║  Columns added: %', v_columns_added;
    RAISE NOTICE '║  Functions created: %', v_functions_created;
    RAISE NOTICE '║  Indexes created: %', v_indexes_created;
    RAISE NOTICE '╚══════════════════════════════════════════════════════════════╝';

    RETURN v_result;
END;
$$;

-- =====================================================
-- PUBLIC API: Get tenant public catalog
-- This function operates in public schema and resolves tenant by subdomain
-- =====================================================

CREATE OR REPLACE FUNCTION public.get_tenant_public_catalog(
    p_tenant_subdomain TEXT,
    p_catalog_type VARCHAR DEFAULT 'services',  -- 'services' or 'products'
    p_section_code VARCHAR DEFAULT NULL,
    p_category_id UUID DEFAULT NULL,
    p_featured_only BOOLEAN DEFAULT FALSE,
    p_max_items INTEGER DEFAULT 12
) RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_tenant_id UUID;
    v_schema_name TEXT;
    v_result JSONB;
    v_items JSONB;
BEGIN
    -- Resolve tenant from subdomain
    SELECT id, schema_name INTO v_tenant_id, v_schema_name
    FROM public.tenants
    WHERE subdomain = p_tenant_subdomain
    AND status = 'active';
    
    IF v_tenant_id IS NULL THEN
        RETURN jsonb_build_object(
            'success', false,
            'error', 'Tenant not found or inactive'
        );
    END IF;
    
    -- Fetch catalog based on type
    IF p_catalog_type = 'services' THEN
        EXECUTE format($q$
            SELECT COALESCE(jsonb_agg(
                jsonb_build_object(
                    'id', s.id,
                    'name', s.service_name_ar,
                    'section_code', s.section_code,
                    'section_name', s.section_name_ar,
                    'description', LEFT(s.description_ar, 200),
                    'fees_text', s.fees_text,
                    'fees_amount', s.fees_amount,
                    'duration_text', s.duration_text,
                    'thumbnail_url', s.thumbnail_url,
                    'is_featured', s.is_featured
                ) ORDER BY s.is_featured DESC, s.display_order, s.service_name_ar
            ), '[]'::jsonb)
            FROM %I.service_catalog s
            WHERE s.is_active = true
            AND ($1 IS NULL OR s.section_code = $1)
            AND (NOT $2 OR s.is_featured = true)
            LIMIT $3
        $q$, v_schema_name)
        INTO v_items
        USING p_section_code, p_featured_only, p_max_items;
    ELSIF p_catalog_type = 'products' THEN
        EXECUTE format($q$
            SELECT COALESCE(jsonb_agg(
                jsonb_build_object(
                    'id', p.id,
                    'name', p.name_ar,
                    'name_en', p.name_en,
                    'category_id', p.category_id,
                    'category_name', pc.name_ar,
                    'description', LEFT(p.description_ar, 200),
                    'price', p.price,
                    'sale_price', p.sale_price,
                    'currency', p.currency,
                    'thumbnail_url', p.thumbnail_url,
                    'is_featured', p.is_featured
                ) ORDER BY p.is_featured DESC, p.display_order, p.name_ar
            ), '[]'::jsonb)
            FROM %I.products p
            LEFT JOIN %I.product_categories pc ON p.category_id = pc.id
            WHERE p.is_active = true
            AND ($1 IS NULL OR p.category_id = $1)
            AND (NOT $2 OR p.is_featured = true)
            LIMIT $3
        $q$, v_schema_name, v_schema_name)
        INTO v_items
        USING p_category_id, p_featured_only, p_max_items;
    ELSE
        RETURN jsonb_build_object(
            'success', false,
            'error', 'Invalid catalog_type. Use "services" or "products"'
        );
    END IF;
    
    RETURN jsonb_build_object(
        'success', true,
        'tenant_id', v_tenant_id,
        'catalog_type', p_catalog_type,
        'items', v_items,
        'count', jsonb_array_length(v_items)
    );
END;
$$;

-- Grant execute permission
GRANT EXECUTE ON FUNCTION public.get_tenant_public_catalog TO anon, authenticated;

-- =====================================================
-- PUBLIC WRAPPER FUNCTIONS FOR API ACCESS
-- These functions route calls to the appropriate tenant schema
-- =====================================================

-- Search services wrapper
CREATE OR REPLACE FUNCTION public.search_tenant_services(
    p_tenant_id UUID,
    p_query TEXT DEFAULT NULL,
    p_section_code VARCHAR DEFAULT NULL,
    p_featured_only BOOLEAN DEFAULT FALSE,
    p_max_results INTEGER DEFAULT 10
) RETURNS TABLE (
    id uuid,
    service_name_ar varchar,
    section_code varchar,
    section_name_ar varchar,
    fees_text varchar,
    fees_amount integer,
    duration_text varchar,
    thumbnail_url text,
    is_featured boolean,
    relevance_score float
)
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_schema_name TEXT;
BEGIN
    SELECT schema_name INTO v_schema_name
    FROM public.tenants WHERE tenants.id = p_tenant_id AND status = 'active';
    
    IF v_schema_name IS NULL THEN
        RAISE EXCEPTION 'Tenant not found or inactive: %', p_tenant_id;
    END IF;
    
    RETURN QUERY EXECUTE format(
        'SELECT * FROM %I.search_services($1, $2, $3, $4)',
        v_schema_name
    ) USING p_query, p_section_code, p_featured_only, p_max_results;
END;
$$;

-- Search products wrapper
CREATE OR REPLACE FUNCTION public.search_tenant_products(
    p_tenant_id UUID,
    p_query TEXT DEFAULT NULL,
    p_category_id UUID DEFAULT NULL,
    p_featured_only BOOLEAN DEFAULT FALSE,
    p_min_price DECIMAL DEFAULT NULL,
    p_max_price DECIMAL DEFAULT NULL,
    p_max_results INTEGER DEFAULT 10
) RETURNS TABLE (
    id uuid,
    name_ar varchar,
    name_en varchar,
    category_id uuid,
    category_name_ar varchar,
    price decimal,
    sale_price decimal,
    currency varchar,
    thumbnail_url text,
    is_featured boolean,
    stock_quantity integer,
    relevance_score float
)
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_schema_name TEXT;
BEGIN
    SELECT schema_name INTO v_schema_name
    FROM public.tenants WHERE tenants.id = p_tenant_id AND status = 'active';
    
    IF v_schema_name IS NULL THEN
        RAISE EXCEPTION 'Tenant not found or inactive: %', p_tenant_id;
    END IF;
    
    RETURN QUERY EXECUTE format(
        'SELECT * FROM %I.search_products($1, $2, $3, $4, $5, $6)',
        v_schema_name
    ) USING p_query, p_category_id, p_featured_only, p_min_price, p_max_price, p_max_results;
END;
$$;

-- Get popular services wrapper
CREATE OR REPLACE FUNCTION public.get_tenant_popular_services(
    p_tenant_id UUID,
    p_limit INTEGER DEFAULT 10,
    p_days INTEGER DEFAULT 30
) RETURNS TABLE (
    service_id uuid,
    service_name_ar varchar,
    section_code varchar,
    section_name_ar varchar,
    thumbnail_url text,
    view_count bigint,
    ticket_count bigint
)
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_schema_name TEXT;
BEGIN
    SELECT schema_name INTO v_schema_name
    FROM public.tenants WHERE tenants.id = p_tenant_id AND status = 'active';
    
    IF v_schema_name IS NULL THEN
        RAISE EXCEPTION 'Tenant not found or inactive: %', p_tenant_id;
    END IF;
    
    RETURN QUERY EXECUTE format(
        'SELECT * FROM %I.get_popular_services($1, $2)',
        v_schema_name
    ) USING p_limit, p_days;
END;
$$;

-- Get popular products wrapper
CREATE OR REPLACE FUNCTION public.get_tenant_popular_products(
    p_tenant_id UUID,
    p_limit INTEGER DEFAULT 10,
    p_days INTEGER DEFAULT 30
) RETURNS TABLE (
    product_id uuid,
    name_ar varchar,
    category_name_ar varchar,
    price decimal,
    sale_price decimal,
    thumbnail_url text,
    view_count bigint
)
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_schema_name TEXT;
BEGIN
    SELECT schema_name INTO v_schema_name
    FROM public.tenants WHERE tenants.id = p_tenant_id AND status = 'active';
    
    IF v_schema_name IS NULL THEN
        RAISE EXCEPTION 'Tenant not found or inactive: %', p_tenant_id;
    END IF;
    
    RETURN QUERY EXECUTE format(
        'SELECT * FROM %I.get_popular_products($1, $2)',
        v_schema_name
    ) USING p_limit, p_days;
END;
$$;

-- Get service recommendations wrapper
CREATE OR REPLACE FUNCTION public.get_tenant_service_recommendations(
    p_tenant_id UUID,
    p_user_id UUID,
    p_limit INTEGER DEFAULT 5
) RETURNS TABLE (
    service_id uuid,
    service_name_ar varchar,
    section_code varchar,
    thumbnail_url text,
    reason varchar
)
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_schema_name TEXT;
BEGIN
    SELECT schema_name INTO v_schema_name
    FROM public.tenants WHERE tenants.id = p_tenant_id AND status = 'active';
    
    IF v_schema_name IS NULL THEN
        RAISE EXCEPTION 'Tenant not found or inactive: %', p_tenant_id;
    END IF;
    
    RETURN QUERY EXECUTE format(
        'SELECT * FROM %I.get_service_recommendations($1, $2)',
        v_schema_name
    ) USING p_user_id, p_limit;
END;
$$;

-- Record view wrapper
CREATE OR REPLACE FUNCTION public.record_tenant_view(
    p_tenant_id UUID,
    p_service_catalog_id UUID DEFAULT NULL,
    p_product_id UUID DEFAULT NULL,
    p_user_id UUID DEFAULT NULL,
    p_session_id VARCHAR DEFAULT NULL,
    p_channel VARCHAR DEFAULT 'web',
    p_referrer TEXT DEFAULT NULL
) RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_schema_name TEXT;
    v_view_id UUID;
BEGIN
    SELECT schema_name INTO v_schema_name
    FROM public.tenants WHERE id = p_tenant_id AND status = 'active';
    
    IF v_schema_name IS NULL THEN
        RAISE EXCEPTION 'Tenant not found or inactive: %', p_tenant_id;
    END IF;
    
    EXECUTE format(
        'SELECT %I.record_view($1, $2, $3, $4, $5, $6)',
        v_schema_name
    ) INTO v_view_id
    USING p_service_catalog_id, p_product_id, p_user_id, p_session_id, p_channel, p_referrer;
    
    RETURN v_view_id;
END;
$$;

-- Toggle favorite wrapper
CREATE OR REPLACE FUNCTION public.toggle_tenant_favorite(
    p_tenant_id UUID,
    p_user_id UUID,
    p_service_catalog_id UUID DEFAULT NULL,
    p_product_id UUID DEFAULT NULL
) RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_schema_name TEXT;
    v_result JSONB;
BEGIN
    SELECT schema_name INTO v_schema_name
    FROM public.tenants WHERE id = p_tenant_id AND status = 'active';
    
    IF v_schema_name IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'Tenant not found or inactive');
    END IF;
    
    EXECUTE format(
        'SELECT %I.toggle_favorite($1, $2, $3)',
        v_schema_name
    ) INTO v_result
    USING p_user_id, p_service_catalog_id, p_product_id;
    
    RETURN v_result;
END;
$$;

-- Get user favorites wrapper
CREATE OR REPLACE FUNCTION public.get_tenant_user_favorites(
    p_tenant_id UUID,
    p_user_id UUID,
    p_type VARCHAR DEFAULT NULL
) RETURNS TABLE (
    id uuid,
    item_type varchar,
    item_id uuid,
    item_name_ar varchar,
    item_thumbnail text,
    item_price decimal,
    item_section varchar,
    created_at timestamptz
)
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_schema_name TEXT;
BEGIN
    SELECT schema_name INTO v_schema_name
    FROM public.tenants WHERE tenants.id = p_tenant_id AND status = 'active';
    
    IF v_schema_name IS NULL THEN
        RAISE EXCEPTION 'Tenant not found or inactive: %', p_tenant_id;
    END IF;
    
    RETURN QUERY EXECUTE format(
        'SELECT * FROM %I.get_user_favorites($1, $2)',
        v_schema_name
    ) USING p_user_id, p_type;
END;
$$;

-- Get product categories wrapper
CREATE OR REPLACE FUNCTION public.get_tenant_product_categories(
    p_tenant_id UUID,
    p_parent_id UUID DEFAULT NULL,
    p_include_inactive BOOLEAN DEFAULT FALSE,
    p_fetch_all BOOLEAN DEFAULT FALSE
) RETURNS TABLE (
    id uuid,
    parent_id uuid,
    name_ar varchar,
    name_en varchar,
    description_ar text,
    icon varchar,
    color varchar,
    image_url text,
    display_order integer,
    is_featured boolean,
    is_active boolean,
    product_count bigint,
    children_count bigint
)
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_schema_name TEXT;
BEGIN
    SELECT schema_name INTO v_schema_name
    FROM public.tenants WHERE tenants.id = p_tenant_id AND status = 'active';
    
    IF v_schema_name IS NULL THEN
        RAISE EXCEPTION 'Tenant not found or inactive: %', p_tenant_id;
    END IF;
    
    RETURN QUERY EXECUTE format(
        'SELECT * FROM %I.get_product_categories($1, $2, $3)',
        v_schema_name
    ) USING p_parent_id, p_include_inactive, p_fetch_all;
END;
$$;

-- Get service detail wrapper
CREATE OR REPLACE FUNCTION public.get_tenant_service_detail(
    p_tenant_id UUID,
    p_service_id UUID
) RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_schema_name TEXT;
    v_result JSONB;
BEGIN
    SELECT schema_name INTO v_schema_name
    FROM public.tenants WHERE id = p_tenant_id AND status = 'active';
    
    IF v_schema_name IS NULL THEN
        RETURN jsonb_build_object('error', 'Tenant not found or inactive');
    END IF;
    
    EXECUTE format(
        'SELECT %I.get_service_detail($1)',
        v_schema_name
    ) INTO v_result
    USING p_service_id;
    
    RETURN v_result;
END;
$$;

-- Get product detail wrapper
CREATE OR REPLACE FUNCTION public.get_tenant_product_detail(
    p_tenant_id UUID,
    p_product_id UUID
) RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_schema_name TEXT;
    v_result JSONB;
BEGIN
    SELECT schema_name INTO v_schema_name
    FROM public.tenants WHERE id = p_tenant_id AND status = 'active';
    
    IF v_schema_name IS NULL THEN
        RETURN jsonb_build_object('error', 'Tenant not found or inactive');
    END IF;
    
    EXECUTE format(
        'SELECT %I.get_product_detail($1)',
        v_schema_name
    ) INTO v_result
    USING p_product_id;
    
    RETURN v_result;
END;
$$;

-- Grant execute permissions on public wrapper functions
GRANT EXECUTE ON FUNCTION public.search_tenant_services TO authenticated;
GRANT EXECUTE ON FUNCTION public.search_tenant_products TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_tenant_popular_services TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_tenant_popular_products TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_tenant_service_recommendations TO authenticated;
GRANT EXECUTE ON FUNCTION public.record_tenant_view TO authenticated;
GRANT EXECUTE ON FUNCTION public.toggle_tenant_favorite TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_tenant_user_favorites TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_tenant_product_categories TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_tenant_service_detail TO authenticated, anon;
GRANT EXECUTE ON FUNCTION public.get_tenant_product_detail TO authenticated, anon;

-- =====================================================
-- UPDATE EXISTING RPC FUNCTIONS FOR NEW COLUMNS
-- =====================================================

-- Update admin_get_tenant_services to include new columns
CREATE OR REPLACE FUNCTION public.admin_get_tenant_services(
    p_tenant_id UUID,
    p_active_only BOOLEAN DEFAULT FALSE,
    p_section_code VARCHAR DEFAULT NULL,
    p_search_term TEXT DEFAULT NULL
) RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_schema_name TEXT;
    v_result JSONB;
BEGIN
    SELECT schema_name INTO v_schema_name
    FROM public.tenants WHERE id = p_tenant_id;
    
    IF v_schema_name IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'Tenant not found');
    END IF;
    
    EXECUTE format($q$
        SELECT jsonb_build_object(
            'success', true,
            'data', COALESCE(jsonb_agg(
                jsonb_build_object(
                    'id', s.id,
                    'section_code', s.section_code,
                    'section_name_ar', s.section_name_ar,
                    'agency_name_ar', s.agency_name_ar,
                    'service_name_ar', s.service_name_ar,
                    'description_ar', s.description_ar,
                    'conditions', s.conditions,
                    'required_documents', s.required_documents,
                    'fees_text', s.fees_text,
                    'fees_amount', s.fees_amount,
                    'duration_text', s.duration_text,
                    'duration_hours', s.duration_hours,
                    'workflow', s.workflow,
                    'legal_reference', s.legal_reference,
                    'category_id', s.category_id,
                    'category_name', tc.name,
                    'thumbnail_url', s.thumbnail_url,
                    'images', s.images,
                    'video_url', s.video_url,
                    'gallery_enabled', s.gallery_enabled,
                    'is_featured', s.is_featured,
                    'is_active', s.is_active,
                    'display_order', s.display_order,
                    'created_at', s.created_at
                ) ORDER BY s.section_code, s.display_order, s.service_name_ar
            ), '[]'::jsonb)
        )
        FROM %I.service_catalog s
        LEFT JOIN %I.ticket_categories tc ON s.category_id = tc.id
        WHERE ($1 = false OR s.is_active = true)
        AND ($2 IS NULL OR s.section_code = $2)
        AND ($3 IS NULL OR s.service_name_ar ILIKE '%%' || $3 || '%%' OR s.description_ar ILIKE '%%' || $3 || '%%')
    $q$, v_schema_name, v_schema_name)
    INTO v_result
    USING p_active_only, p_section_code, p_search_term;
    
    RETURN v_result;
END;
$$;

-- Update admin_get_tenant_service_by_id to include new columns
CREATE OR REPLACE FUNCTION public.admin_get_tenant_service_by_id(
    p_tenant_id UUID,
    p_service_id UUID
) RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_schema_name TEXT;
    v_result JSONB;
BEGIN
    SELECT schema_name INTO v_schema_name
    FROM public.tenants WHERE id = p_tenant_id;
    
    IF v_schema_name IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'Tenant not found');
    END IF;
    
    EXECUTE format($q$
        SELECT jsonb_build_object(
            'success', true,
            'data', jsonb_build_object(
                'id', s.id,
                'section_code', s.section_code,
                'section_name_ar', s.section_name_ar,
                'agency_name_ar', s.agency_name_ar,
                'service_name_ar', s.service_name_ar,
                'description_ar', s.description_ar,
                'conditions', s.conditions,
                'required_documents', s.required_documents,
                'fees_text', s.fees_text,
                'fees_amount', s.fees_amount,
                'duration_text', s.duration_text,
                'duration_hours', s.duration_hours,
                'workflow', s.workflow,
                'legal_reference', s.legal_reference,
                'category_id', s.category_id,
                'category_name', tc.name,
                'thumbnail_url', s.thumbnail_url,
                'images', s.images,
                'video_url', s.video_url,
                'gallery_enabled', s.gallery_enabled,
                'is_featured', s.is_featured,
                'is_active', s.is_active,
                'display_order', s.display_order,
                'created_at', s.created_at,
                'updated_at', s.updated_at
            )
        )
        FROM %I.service_catalog s
        LEFT JOIN %I.ticket_categories tc ON s.category_id = tc.id
        WHERE s.id = $1
    $q$, v_schema_name, v_schema_name)
    INTO v_result
    USING p_service_id;
    
    IF v_result->'data' IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'Service not found');
    END IF;
    
    RETURN v_result;
END;
$$;

-- Update admin_update_tenant_service to handle new columns

CREATE OR REPLACE FUNCTION public.admin_update_tenant_service(
    p_tenant_id UUID,
    p_service_id UUID,
    p_data JSONB
) RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_schema_name TEXT;
    v_set_clauses TEXT[] := ARRAY[]::TEXT[];
    v_sql TEXT;
    v_updated_count INT;
BEGIN
    SELECT schema_name INTO v_schema_name
    FROM public.tenants WHERE id = p_tenant_id;
    
    IF v_schema_name IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'Tenant not found');
    END IF;
    
    -- Build SET clauses dynamically based on provided fields
    IF p_data ? 'section_code' THEN
        v_set_clauses := array_append(v_set_clauses, format('section_code = %L', p_data->>'section_code'));
    END IF;
    IF p_data ? 'section_name_ar' THEN
        v_set_clauses := array_append(v_set_clauses, format('section_name_ar = %L', p_data->>'section_name_ar'));
    END IF;
    IF p_data ? 'agency_name_ar' THEN
        v_set_clauses := array_append(v_set_clauses, format('agency_name_ar = %L', p_data->>'agency_name_ar'));
    END IF;
    IF p_data ? 'service_name_ar' THEN
        v_set_clauses := array_append(v_set_clauses, format('service_name_ar = %L', p_data->>'service_name_ar'));
    END IF;
    IF p_data ? 'description_ar' THEN
        v_set_clauses := array_append(v_set_clauses, format('description_ar = %L', p_data->>'description_ar'));
    END IF;
    IF p_data ? 'conditions' THEN
        v_set_clauses := array_append(v_set_clauses, format('conditions = %L::jsonb', p_data->'conditions'));
    END IF;
    IF p_data ? 'required_documents' THEN
        v_set_clauses := array_append(v_set_clauses, format('required_documents = %L::jsonb', p_data->'required_documents'));
    END IF;
    IF p_data ? 'fees_text' THEN
        v_set_clauses := array_append(v_set_clauses, format('fees_text = %L', p_data->>'fees_text'));
    END IF;
    -- FIX: Handle NULL for fees_amount properly
    IF p_data ? 'fees_amount' THEN
        IF p_data->>'fees_amount' IS NULL THEN
            v_set_clauses := array_append(v_set_clauses, 'fees_amount = NULL');
        ELSE
            v_set_clauses := array_append(v_set_clauses, format('fees_amount = %s', (p_data->>'fees_amount')::INT));
        END IF;
    END IF;
    IF p_data ? 'duration_text' THEN
        v_set_clauses := array_append(v_set_clauses, format('duration_text = %L', p_data->>'duration_text'));
    END IF;
    -- FIX: Handle NULL for duration_hours properly
    IF p_data ? 'duration_hours' THEN
        IF p_data->>'duration_hours' IS NULL THEN
            v_set_clauses := array_append(v_set_clauses, 'duration_hours = NULL');
        ELSE
            v_set_clauses := array_append(v_set_clauses, format('duration_hours = %s', (p_data->>'duration_hours')::INT));
        END IF;
    END IF;
    IF p_data ? 'workflow' THEN
        v_set_clauses := array_append(v_set_clauses, format('workflow = %L::jsonb', p_data->'workflow'));
    END IF;
    IF p_data ? 'legal_reference' THEN
        v_set_clauses := array_append(v_set_clauses, format('legal_reference = %L', p_data->>'legal_reference'));
    END IF;
    IF p_data ? 'category_id' THEN
        IF p_data->>'category_id' IS NULL OR p_data->>'category_id' = 'null' THEN
            v_set_clauses := array_append(v_set_clauses, 'category_id = NULL');
        ELSE
            v_set_clauses := array_append(v_set_clauses, format('category_id = %L::uuid', p_data->>'category_id'));
        END IF;
    END IF;
    -- FIX: Handle boolean fields with explicit true/false
    IF p_data ? 'is_active' THEN
        v_set_clauses := array_append(v_set_clauses, 
            CASE WHEN (p_data->>'is_active')::BOOLEAN 
                 THEN 'is_active = true' 
                 ELSE 'is_active = false' 
            END);
    END IF;
    IF p_data ? 'display_order' THEN
        IF p_data->>'display_order' IS NULL THEN
            v_set_clauses := array_append(v_set_clauses, 'display_order = NULL');
        ELSE
            v_set_clauses := array_append(v_set_clauses, format('display_order = %s', (p_data->>'display_order')::INT));
        END IF;
    END IF;
    
    -- Media columns
    IF p_data ? 'thumbnail_url' THEN
        v_set_clauses := array_append(v_set_clauses, format('thumbnail_url = %L', p_data->>'thumbnail_url'));
    END IF;
    IF p_data ? 'images' THEN
        v_set_clauses := array_append(v_set_clauses, format('images = %L::jsonb', p_data->'images'));
    END IF;
    IF p_data ? 'video_url' THEN
        v_set_clauses := array_append(v_set_clauses, format('video_url = %L', p_data->>'video_url'));
    END IF;
    IF p_data ? 'gallery_enabled' THEN
        v_set_clauses := array_append(v_set_clauses, 
            CASE WHEN (p_data->>'gallery_enabled')::BOOLEAN 
                 THEN 'gallery_enabled = true' 
                 ELSE 'gallery_enabled = false' 
            END);
    END IF;
    IF p_data ? 'is_featured' THEN
        v_set_clauses := array_append(v_set_clauses, 
            CASE WHEN (p_data->>'is_featured')::BOOLEAN 
                 THEN 'is_featured = true' 
                 ELSE 'is_featured = false' 
            END);
    END IF;
    
    -- Always update updated_at
    v_set_clauses := array_append(v_set_clauses, 'updated_at = now()');
    
    IF array_length(v_set_clauses, 1) = 1 THEN
        RETURN jsonb_build_object('success', false, 'error', 'No fields to update');
    END IF;
    
    v_sql := format(
        'UPDATE %I.service_catalog SET %s WHERE id = %L',
        v_schema_name,
        array_to_string(v_set_clauses, ', '),
        p_service_id
    );
    
    EXECUTE v_sql;
    GET DIAGNOSTICS v_updated_count = ROW_COUNT;
    
    IF v_updated_count = 0 THEN
        RETURN jsonb_build_object('success', false, 'error', 'Service not found');
    END IF;
    
    RETURN jsonb_build_object('success', true, 'id', p_service_id);
END;
$$;

-- Update create_service_catalog_entry to support new columns
CREATE OR REPLACE FUNCTION public.create_service_catalog_entry(
    p_tenant_id UUID,
    p_section_code VARCHAR,
    p_section_name_ar VARCHAR,
    p_service_name_ar VARCHAR,
    p_description_ar TEXT DEFAULT NULL,
    p_conditions JSONB DEFAULT '[]'::JSONB,
    p_required_documents JSONB DEFAULT '[]'::JSONB,
    p_fees_text VARCHAR DEFAULT NULL,
    p_fees_amount INTEGER DEFAULT NULL,
    p_duration_text VARCHAR DEFAULT NULL,
    p_duration_hours INTEGER DEFAULT NULL,
    p_workflow JSONB DEFAULT '[]'::JSONB,
    p_agency_name_ar VARCHAR DEFAULT NULL,
    p_legal_reference TEXT DEFAULT NULL,
    p_category_id UUID DEFAULT NULL,
    -- NEW COLUMNS
    p_thumbnail_url TEXT DEFAULT NULL,
    p_images JSONB DEFAULT '[]'::JSONB,
    p_video_url TEXT DEFAULT NULL,
    p_gallery_enabled BOOLEAN DEFAULT TRUE,
    p_is_featured BOOLEAN DEFAULT FALSE
) RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_schema_name TEXT;
    v_service_id UUID;
BEGIN
    SELECT schema_name INTO v_schema_name
    FROM public.tenants WHERE id = p_tenant_id;
    
    IF v_schema_name IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'Tenant not found');
    END IF;
    
    EXECUTE format($q$
        INSERT INTO %I.service_catalog (
            section_code, section_name_ar, service_name_ar, description_ar,
            conditions, required_documents, fees_text, fees_amount,
            duration_text, duration_hours, workflow, agency_name_ar,
            legal_reference, category_id,
            thumbnail_url, images, video_url, gallery_enabled, is_featured
        ) VALUES (
            $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14,
            $15, $16, $17, $18, $19
        )
        RETURNING id
    $q$, v_schema_name)
    INTO v_service_id
    USING p_section_code, p_section_name_ar, p_service_name_ar, p_description_ar,
          p_conditions, p_required_documents, p_fees_text, p_fees_amount,
          p_duration_text, p_duration_hours, p_workflow, p_agency_name_ar,
          p_legal_reference, p_category_id,
          p_thumbnail_url, p_images, p_video_url, p_gallery_enabled, p_is_featured;
    
    RETURN jsonb_build_object('success', true, 'id', v_service_id);
END;
$$;

-- =====================================================
-- ADMIN RPC FUNCTIONS FOR PRODUCTS CRUD
-- =====================================================

-- Create product category
CREATE OR REPLACE FUNCTION public.admin_create_product_category(
    p_tenant_id UUID,
    p_name_ar VARCHAR,
    p_name_en VARCHAR DEFAULT NULL,
    p_description_ar TEXT DEFAULT NULL,
    p_description_en TEXT DEFAULT NULL,
    p_parent_id UUID DEFAULT NULL,
    p_icon VARCHAR DEFAULT NULL,
    p_color VARCHAR DEFAULT NULL,
    p_image_url TEXT DEFAULT NULL,
    p_display_order INTEGER DEFAULT 0,
    p_is_featured BOOLEAN DEFAULT FALSE,
    p_is_active BOOLEAN DEFAULT TRUE,
    p_metadata JSONB DEFAULT '{}'::JSONB
) RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_schema_name TEXT;
    v_category_id UUID;
BEGIN
    SELECT schema_name INTO v_schema_name
    FROM public.tenants WHERE id = p_tenant_id;
    
    IF v_schema_name IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'Tenant not found');
    END IF;
    
    EXECUTE format($q$
        INSERT INTO %I.product_categories (
            name_ar, name_en, description_ar, description_en,
            parent_id, icon, color, image_url,
            display_order, is_featured, is_active, metadata
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
        RETURNING id
    $q$, v_schema_name)
    INTO v_category_id
    USING p_name_ar, p_name_en, p_description_ar, p_description_en,
          p_parent_id, p_icon, p_color, p_image_url,
          p_display_order, p_is_featured, p_is_active, p_metadata;
    
    RETURN jsonb_build_object('success', true, 'id', v_category_id);
END;
$$;

-- Get product category by ID
CREATE OR REPLACE FUNCTION public.admin_get_product_category_by_id(
    p_tenant_id UUID,
    p_category_id UUID
) RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_schema_name TEXT;
    v_result JSONB;
BEGIN
    SELECT schema_name INTO v_schema_name
    FROM public.tenants WHERE id = p_tenant_id;
    
    IF v_schema_name IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'Tenant not found');
    END IF;
    
    EXECUTE format($q$
        SELECT jsonb_build_object(
            'success', true,
            'data', jsonb_build_object(
                'id', c.id,
                'parent_id', c.parent_id,
                'name_ar', c.name_ar,
                'name_en', c.name_en,
                'description_ar', c.description_ar,
                'description_en', c.description_en,
                'icon', c.icon,
                'color', c.color,
                'image_url', c.image_url,
                'display_order', c.display_order,
                'is_featured', c.is_featured,
                'is_active', c.is_active,
                'metadata', c.metadata,
                'created_at', c.created_at,
                'updated_at', c.updated_at
            )
        )
        FROM %I.product_categories c
        WHERE c.id = $1
    $q$, v_schema_name)
    INTO v_result
    USING p_category_id;
    
    IF v_result->'data' IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'Category not found');
    END IF;
    
    RETURN v_result;
END;
$$;

-- Update product category
CREATE OR REPLACE FUNCTION public.admin_update_product_category(
    p_tenant_id UUID,
    p_category_id UUID,
    p_data JSONB
) RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_schema_name TEXT;
    v_set_clauses TEXT[] := ARRAY[]::TEXT[];
    v_sql TEXT;
    v_updated_count INT;
BEGIN
    SELECT schema_name INTO v_schema_name
    FROM public.tenants WHERE id = p_tenant_id;
    
    IF v_schema_name IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'Tenant not found');
    END IF;
    
    IF p_data ? 'name_ar' THEN
        v_set_clauses := array_append(v_set_clauses, format('name_ar = %L', p_data->>'name_ar'));
    END IF;
    IF p_data ? 'name_en' THEN
        v_set_clauses := array_append(v_set_clauses, format('name_en = %L', p_data->>'name_en'));
    END IF;
    IF p_data ? 'description_ar' THEN
        v_set_clauses := array_append(v_set_clauses, format('description_ar = %L', p_data->>'description_ar'));
    END IF;
    IF p_data ? 'description_en' THEN
        v_set_clauses := array_append(v_set_clauses, format('description_en = %L', p_data->>'description_en'));
    END IF;
    IF p_data ? 'parent_id' THEN
        IF p_data->>'parent_id' IS NULL OR p_data->>'parent_id' = 'null' THEN
            v_set_clauses := array_append(v_set_clauses, 'parent_id = NULL');
        ELSE
            v_set_clauses := array_append(v_set_clauses, format('parent_id = %L::uuid', p_data->>'parent_id'));
        END IF;
    END IF;
    IF p_data ? 'icon' THEN
        v_set_clauses := array_append(v_set_clauses, format('icon = %L', p_data->>'icon'));
    END IF;
    IF p_data ? 'color' THEN
        v_set_clauses := array_append(v_set_clauses, format('color = %L', p_data->>'color'));
    END IF;
    IF p_data ? 'image_url' THEN
        v_set_clauses := array_append(v_set_clauses, format('image_url = %L', p_data->>'image_url'));
    END IF;
    IF p_data ? 'display_order' THEN
        v_set_clauses := array_append(v_set_clauses, format('display_order = %s', (p_data->>'display_order')::INT));
    END IF;
    IF p_data ? 'is_featured' THEN
        IF (p_data->>'is_featured')::BOOLEAN THEN
            v_set_clauses := array_append(v_set_clauses, 'is_featured = TRUE');
        ELSE
            v_set_clauses := array_append(v_set_clauses, 'is_featured = FALSE');
        END IF;
    END IF;
    IF p_data ? 'is_active' THEN
        IF (p_data->>'is_active')::BOOLEAN THEN
            v_set_clauses := array_append(v_set_clauses, 'is_active = TRUE');
        ELSE
            v_set_clauses := array_append(v_set_clauses, 'is_active = FALSE');
        END IF;
    END IF;
    IF p_data ? 'metadata' THEN
        v_set_clauses := array_append(v_set_clauses, format('metadata = %L::jsonb', p_data->'metadata'));
    END IF;
    
    v_set_clauses := array_append(v_set_clauses, 'updated_at = now()');
    
    IF array_length(v_set_clauses, 1) = 1 THEN
        RETURN jsonb_build_object('success', false, 'error', 'No fields to update');
    END IF;
    
    v_sql := format(
        'UPDATE %I.product_categories SET %s WHERE id = %L',
        v_schema_name,
        array_to_string(v_set_clauses, ', '),
        p_category_id
    );
    
    EXECUTE v_sql;
    GET DIAGNOSTICS v_updated_count = ROW_COUNT;
    
    IF v_updated_count = 0 THEN
        RETURN jsonb_build_object('success', false, 'error', 'Category not found');
    END IF;
    
    RETURN jsonb_build_object('success', true, 'id', p_category_id);
END;
$$;

-- Delete product category
CREATE OR REPLACE FUNCTION public.admin_delete_product_category(
    p_tenant_id UUID,
    p_category_id UUID
) RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_schema_name TEXT;
    v_deleted_count INT;
BEGIN
    SELECT schema_name INTO v_schema_name
    FROM public.tenants WHERE id = p_tenant_id;
    
    IF v_schema_name IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'Tenant not found');
    END IF;
    
    EXECUTE format('DELETE FROM %I.product_categories WHERE id = $1', v_schema_name)
    USING p_category_id;
    
    GET DIAGNOSTICS v_deleted_count = ROW_COUNT;
    
    IF v_deleted_count = 0 THEN
        RETURN jsonb_build_object('success', false, 'error', 'Category not found');
    END IF;
    
    RETURN jsonb_build_object('success', true);
END;
$$;

-- Create product
CREATE OR REPLACE FUNCTION public.admin_create_product(
    p_tenant_id UUID,
    p_name_ar VARCHAR,
    p_name_en VARCHAR DEFAULT NULL,
    p_description_ar TEXT DEFAULT NULL,
    p_description_en TEXT DEFAULT NULL,
    p_short_description_ar VARCHAR DEFAULT NULL,
    p_category_id UUID DEFAULT NULL,
    p_price DECIMAL DEFAULT NULL,
    p_sale_price DECIMAL DEFAULT NULL,
    p_currency VARCHAR DEFAULT 'SAR',
    p_thumbnail_url TEXT DEFAULT NULL,
    p_images JSONB DEFAULT '[]'::JSONB,
    p_video_url TEXT DEFAULT NULL,
    p_sku VARCHAR DEFAULT NULL,
    p_stock_quantity INTEGER DEFAULT 0,
    p_track_inventory BOOLEAN DEFAULT FALSE,
    p_low_stock_threshold INTEGER DEFAULT 5,
    p_tags JSONB DEFAULT '[]'::JSONB,
    p_specifications JSONB DEFAULT '[]'::JSONB,
    p_is_featured BOOLEAN DEFAULT FALSE,
    p_is_active BOOLEAN DEFAULT TRUE,
    p_display_order INTEGER DEFAULT 0
) RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_schema_name TEXT;
    v_product_id UUID;
BEGIN
    SELECT schema_name INTO v_schema_name
    FROM public.tenants WHERE id = p_tenant_id;
    
    IF v_schema_name IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'Tenant not found');
    END IF;
    
    EXECUTE format($q$
        INSERT INTO %I.products (
            name_ar, name_en, description_ar, description_en, short_description_ar,
            category_id, price, sale_price, currency,
            thumbnail_url, images, video_url,
            sku, stock_quantity, track_inventory, low_stock_threshold,
            tags, specifications, is_featured, is_active, display_order
        ) VALUES (
            $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21
        )
        RETURNING id
    $q$, v_schema_name)
    INTO v_product_id
    USING p_name_ar, p_name_en, p_description_ar, p_description_en, p_short_description_ar,
          p_category_id, p_price, p_sale_price, p_currency,
          p_thumbnail_url, p_images, p_video_url,
          p_sku, p_stock_quantity, p_track_inventory, p_low_stock_threshold,
          p_tags, p_specifications, p_is_featured, p_is_active, p_display_order;
    
    RETURN jsonb_build_object('success', true, 'id', v_product_id);
END;
$$;

-- Update product
CREATE OR REPLACE FUNCTION public.admin_update_product(
    p_tenant_id UUID,
    p_product_id UUID,
    p_data JSONB
) RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_schema_name TEXT;
    v_set_clauses TEXT[] := ARRAY[]::TEXT[];
    v_sql TEXT;
    v_updated_count INT;
BEGIN
    SELECT schema_name INTO v_schema_name
    FROM public.tenants WHERE id = p_tenant_id;
    
    IF v_schema_name IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'Tenant not found');
    END IF;
    
    -- Build SET clauses dynamically
    IF p_data ? 'name_ar' THEN
        v_set_clauses := array_append(v_set_clauses, format('name_ar = %L', p_data->>'name_ar'));
    END IF;
    IF p_data ? 'name_en' THEN
        v_set_clauses := array_append(v_set_clauses, format('name_en = %L', p_data->>'name_en'));
    END IF;
    IF p_data ? 'description_ar' THEN
        v_set_clauses := array_append(v_set_clauses, format('description_ar = %L', p_data->>'description_ar'));
    END IF;
    IF p_data ? 'description_en' THEN
        v_set_clauses := array_append(v_set_clauses, format('description_en = %L', p_data->>'description_en'));
    END IF;
    IF p_data ? 'short_description_ar' THEN
        v_set_clauses := array_append(v_set_clauses, format('short_description_ar = %L', p_data->>'short_description_ar'));
    END IF;
    IF p_data ? 'category_id' THEN
        IF p_data->>'category_id' IS NULL OR p_data->>'category_id' = 'null' THEN
            v_set_clauses := array_append(v_set_clauses, 'category_id = NULL');
        ELSE
            v_set_clauses := array_append(v_set_clauses, format('category_id = %L::uuid', p_data->>'category_id'));
        END IF;
    END IF;
    IF p_data ? 'price' THEN
        IF p_data->>'price' IS NULL OR p_data->>'price' = 'null' THEN
            v_set_clauses := array_append(v_set_clauses, 'price = NULL');
        ELSE
            v_set_clauses := array_append(v_set_clauses, format('price = %s', (p_data->>'price')::DECIMAL));
        END IF;
    END IF;
    IF p_data ? 'sale_price' THEN
        IF p_data->>'sale_price' IS NULL OR p_data->>'sale_price' = 'null' THEN
            v_set_clauses := array_append(v_set_clauses, 'sale_price = NULL');
        ELSE
            v_set_clauses := array_append(v_set_clauses, format('sale_price = %s', (p_data->>'sale_price')::DECIMAL));
        END IF;
    END IF;
    IF p_data ? 'currency' THEN
        v_set_clauses := array_append(v_set_clauses, format('currency = %L', p_data->>'currency'));
    END IF;
    IF p_data ? 'thumbnail_url' THEN
        v_set_clauses := array_append(v_set_clauses, format('thumbnail_url = %L', p_data->>'thumbnail_url'));
    END IF;
    IF p_data ? 'images' THEN
        v_set_clauses := array_append(v_set_clauses, format('images = %L::jsonb', p_data->'images'));
    END IF;
    IF p_data ? 'video_url' THEN
        v_set_clauses := array_append(v_set_clauses, format('video_url = %L', p_data->>'video_url'));
    END IF;
    IF p_data ? 'sku' THEN
        v_set_clauses := array_append(v_set_clauses, format('sku = %L', p_data->>'sku'));
    END IF;
    IF p_data ? 'stock_quantity' THEN
        v_set_clauses := array_append(v_set_clauses, format('stock_quantity = %s', (p_data->>'stock_quantity')::INT));
    END IF;
    IF p_data ? 'track_inventory' THEN
        IF (p_data->>'track_inventory')::BOOLEAN THEN
            v_set_clauses := array_append(v_set_clauses, 'track_inventory = TRUE');
        ELSE
            v_set_clauses := array_append(v_set_clauses, 'track_inventory = FALSE');
        END IF;
    END IF;
    IF p_data ? 'low_stock_threshold' THEN
        v_set_clauses := array_append(v_set_clauses, format('low_stock_threshold = %s', (p_data->>'low_stock_threshold')::INT));
    END IF;
    IF p_data ? 'tags' THEN
        v_set_clauses := array_append(v_set_clauses, format('tags = %L::jsonb', p_data->'tags'));
    END IF;
    IF p_data ? 'specifications' THEN
        v_set_clauses := array_append(v_set_clauses, format('specifications = %L::jsonb', p_data->'specifications'));
    END IF;
    IF p_data ? 'is_featured' THEN
        IF (p_data->>'is_featured')::BOOLEAN THEN
            v_set_clauses := array_append(v_set_clauses, 'is_featured = TRUE');
        ELSE
            v_set_clauses := array_append(v_set_clauses, 'is_featured = FALSE');
        END IF;
    END IF;
    IF p_data ? 'is_active' THEN
        IF (p_data->>'is_active')::BOOLEAN THEN
            v_set_clauses := array_append(v_set_clauses, 'is_active = TRUE');
        ELSE
            v_set_clauses := array_append(v_set_clauses, 'is_active = FALSE');
        END IF;
    END IF;
    IF p_data ? 'display_order' THEN
        v_set_clauses := array_append(v_set_clauses, format('display_order = %s', (p_data->>'display_order')::INT));
    END IF;
    
    v_set_clauses := array_append(v_set_clauses, 'updated_at = now()');
    
    IF array_length(v_set_clauses, 1) = 1 THEN
        RETURN jsonb_build_object('success', false, 'error', 'No fields to update');
    END IF;
    
    v_sql := format(
        'UPDATE %I.products SET %s WHERE id = %L',
        v_schema_name,
        array_to_string(v_set_clauses, ', '),
        p_product_id
    );
    
    EXECUTE v_sql;
    GET DIAGNOSTICS v_updated_count = ROW_COUNT;
    
    IF v_updated_count = 0 THEN
        RETURN jsonb_build_object('success', false, 'error', 'Product not found');
    END IF;
    
    RETURN jsonb_build_object('success', true, 'id', p_product_id);
END;
$$;

-- Delete product
CREATE OR REPLACE FUNCTION public.admin_delete_product(
    p_tenant_id UUID,
    p_product_id UUID
) RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_schema_name TEXT;
    v_deleted_count INT;
BEGIN
    SELECT schema_name INTO v_schema_name
    FROM public.tenants WHERE id = p_tenant_id;
    
    IF v_schema_name IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'Tenant not found');
    END IF;
    
    EXECUTE format('DELETE FROM %I.products WHERE id = $1', v_schema_name)
    USING p_product_id;
    
    GET DIAGNOSTICS v_deleted_count = ROW_COUNT;
    
    IF v_deleted_count = 0 THEN
        RETURN jsonb_build_object('success', false, 'error', 'Product not found');
    END IF;
    
    RETURN jsonb_build_object('success', true);
END;
$$;

-- Grant execute permissions
GRANT EXECUTE ON FUNCTION public.admin_create_product_category TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_get_product_category_by_id TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_update_product_category TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_delete_product_category TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_create_product TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_update_product TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_delete_product TO authenticated;

-- =====================================================
-- COMMENTS
-- =====================================================

COMMENT ON FUNCTION public.setup_product_service_display IS 
'Sets up Product & Service Display tables and functions for a tenant schema.
Usage: SELECT public.setup_product_service_display(''tenant_name'');';

COMMENT ON FUNCTION public.get_tenant_public_catalog IS
'Public API to fetch services or products for a tenant by subdomain.
Used by landing pages and public catalog displays.';

-- =====================================================
-- CUSTOMER FAVORITES RPC FUNCTIONS
-- =====================================================

-- Get customer favorites
CREATE OR REPLACE FUNCTION public.get_customer_favorites(
    p_tenant_id UUID,
    p_user_id UUID
) RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_schema_name TEXT;
    v_result JSONB;
BEGIN
    SELECT schema_name INTO v_schema_name
    FROM public.tenants WHERE id = p_tenant_id;
    
    IF v_schema_name IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'Tenant not found');
    END IF;
    
    EXECUTE format($q$
        SELECT COALESCE(jsonb_agg(
            jsonb_build_object(
                'id', f.id,
                'item_type', f.item_type,
                'item_id', f.item_id,
                'item_name_ar', CASE 
                    WHEN f.item_type = 'service' THEN s.service_name_ar
                    WHEN f.item_type = 'product' THEN p.name_ar
                END,
                'item_thumbnail_url', CASE 
                    WHEN f.item_type = 'service' THEN s.thumbnail_url
                    WHEN f.item_type = 'product' THEN p.thumbnail_url
                END,
                'section_name_ar', s.section_name_ar,
                'category_name_ar', pc.name_ar,
                'fees_text', s.fees_text,
                'price', p.price,
                'currency', p.currency,
                'created_at', f.created_at
            ) ORDER BY f.created_at DESC
        ), '[]'::jsonb)
        FROM %I.customer_favorites f
        LEFT JOIN %I.service_catalog s ON f.item_type = 'service' AND f.item_id = s.id
        LEFT JOIN %I.products p ON f.item_type = 'product' AND f.item_id = p.id
        LEFT JOIN %I.product_categories pc ON p.category_id = pc.id
        WHERE f.user_id = $1
    $q$, v_schema_name, v_schema_name, v_schema_name, v_schema_name)
    INTO v_result
    USING p_user_id;
    
    RETURN v_result;
END;
$$;

-- Add customer favorite
CREATE OR REPLACE FUNCTION public.add_customer_favorite(
    p_tenant_id UUID,
    p_user_id UUID,
    p_item_type VARCHAR,
    p_item_id UUID
) RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_schema_name TEXT;
    v_favorite_id UUID;
BEGIN
    SELECT schema_name INTO v_schema_name
    FROM public.tenants WHERE id = p_tenant_id;
    
    IF v_schema_name IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'Tenant not found');
    END IF;
    
    -- Check if already favorited
    EXECUTE format($q$
        SELECT id FROM %I.customer_favorites
        WHERE user_id = $1 AND item_type = $2 AND item_id = $3
    $q$, v_schema_name)
    INTO v_favorite_id
    USING p_user_id, p_item_type, p_item_id;
    
    IF v_favorite_id IS NOT NULL THEN
        RETURN jsonb_build_object('success', true, 'id', v_favorite_id, 'already_exists', true);
    END IF;
    
    -- Insert new favorite
    EXECUTE format($q$
        INSERT INTO %I.customer_favorites (user_id, item_type, item_id)
        VALUES ($1, $2, $3)
        RETURNING id
    $q$, v_schema_name)
    INTO v_favorite_id
    USING p_user_id, p_item_type, p_item_id;
    
    RETURN jsonb_build_object('success', true, 'id', v_favorite_id);
END;
$$;

-- Remove customer favorite
CREATE OR REPLACE FUNCTION public.remove_customer_favorite(
    p_tenant_id UUID,
    p_user_id UUID,
    p_favorite_id UUID
) RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_schema_name TEXT;
    v_deleted_count INT;
BEGIN
    SELECT schema_name INTO v_schema_name
    FROM public.tenants WHERE id = p_tenant_id;
    
    IF v_schema_name IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'Tenant not found');
    END IF;
    
    EXECUTE format($q$
        DELETE FROM %I.customer_favorites
        WHERE id = $1 AND user_id = $2
    $q$, v_schema_name)
    USING p_favorite_id, p_user_id;
    
    GET DIAGNOSTICS v_deleted_count = ROW_COUNT;
    
    IF v_deleted_count = 0 THEN
        RETURN jsonb_build_object('success', false, 'error', 'Favorite not found');
    END IF;
    
    RETURN jsonb_build_object('success', true);
END;
$$;

-- Grant permissions for customer favorites
GRANT EXECUTE ON FUNCTION public.get_customer_favorites TO authenticated;
GRANT EXECUTE ON FUNCTION public.add_customer_favorite TO authenticated;
GRANT EXECUTE ON FUNCTION public.remove_customer_favorite TO authenticated;

COMMENT ON FUNCTION public.get_customer_favorites IS
'Get all favorites for a customer user.';

COMMENT ON FUNCTION public.add_customer_favorite IS
'Add a service or product to customer favorites.';

COMMENT ON FUNCTION public.remove_customer_favorite IS
'Remove an item from customer favorites.';

-- =====================================================
-- SETUP FOR TEMPLATE SCHEMA (run immediately)
-- =====================================================

-- Apply to template schema if it exists
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM information_schema.schemata WHERE schema_name = 'template') THEN
        PERFORM public.setup_product_service_display('template');
    END IF;
END $$;
