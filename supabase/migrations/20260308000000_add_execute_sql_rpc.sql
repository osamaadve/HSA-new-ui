CREATE OR REPLACE FUNCTION public.execute_sql(sql text, params jsonb DEFAULT NULL)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
AS $function$
DECLARE
    v_sql text := sql;
    v_result jsonb;
    v_i integer;
    v_param text;
BEGIN
    -- Replace $N placeholders with properly quoted literal values
    -- Process in REVERSE order so $10 is replaced before $1
    IF params IS NOT NULL AND jsonb_typeof(params) = 'array' AND jsonb_array_length(params) > 0 THEN
        FOR v_i IN REVERSE jsonb_array_length(params)..1 LOOP
            v_param := params->>(v_i - 1);
            IF v_param IS NULL THEN
                v_sql := replace(v_sql, '$' || v_i, 'NULL');
            ELSE
                v_sql := replace(v_sql, '$' || v_i, quote_literal(v_param));
            END IF;
        END LOOP;
    END IF;

    -- Try as a SELECT (returns rows as JSON array)
    BEGIN
        EXECUTE 'SELECT COALESCE(jsonb_agg(row_to_json(t)), ''[]''::jsonb) FROM (' || v_sql || ') t'
        INTO v_result;
    EXCEPTION WHEN OTHERS THEN
        -- For DML (INSERT/UPDATE/DELETE), just execute and return empty array
        EXECUTE v_sql;
        v_result := '[]'::jsonb;
    END;

    RETURN v_result;
END;
$function$;


GRANT EXECUTE ON FUNCTION public.execute_sql(text, jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION public.execute_sql(text, jsonb) TO service_role;
