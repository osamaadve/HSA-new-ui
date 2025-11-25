const { createClient } = require('@supabase/supabase-js');

console.log('🔍 Diagnosing Template Schema Issues\n');

const supabase = createClient(
  'https://qgzptpenxndjcsekrbur.supabase.co',
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InFnenB0cGVueG5kamNzZWtyYnVyIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc2NDA3NjM1MiwiZXhwIjoyMDc5NjUyMzUyfQ.uAwrK_GqCd2EGGxW6iCMW2VVWa0tRhweLQyB__FBZwQ'
);

async function diagnoseTemplateSchema() {
  try {
    console.log('1. 🏗️  Checking if template schema exists...');
    
    // Method 1: Try to execute a simple query in template schema
    const { data: templateTest, error: templateError } = await supabase
      .rpc('sql', { 
        query: `
          SELECT EXISTS(
            SELECT 1 FROM information_schema.schemata 
            WHERE schema_name = 'template'
          ) as template_exists;
        `
      });
    
    if (templateError) {
      console.log(`   ❌ Cannot check template schema: ${templateError.message}`);
    } else {
      console.log('   ✅ Schema existence check completed');
    }
    
    console.log('\n2. 📊 Checking what schemas exist...');
    const { data: schemas, error: schemasError } = await supabase
      .rpc('sql', { 
        query: `
          SELECT schema_name 
          FROM information_schema.schemata 
          WHERE schema_name LIKE 'tenant_%' OR schema_name = 'template'
          ORDER BY schema_name;
        `
      });
    
    if (schemasError) {
      console.log(`   ❌ Cannot list schemas: ${schemasError.message}`);
    } else if (schemas) {
      console.log(`   ✅ Found schemas:`);
      schemas.forEach(row => {
        console.log(`      - ${row.schema_name}`);
      });
    }
    
    console.log('\n3. 🔧 Checking clone_schema function...');
    const { data: cloneTest, error: cloneError } = await supabase
      .rpc('sql', {
        query: `
          SELECT proname, prosrc 
          FROM pg_proc 
          WHERE proname = 'clone_schema';
        `
      });
    
    if (cloneError) {
      console.log(`   ❌ Cannot check clone_schema function: ${cloneError.message}`);
    } else if (cloneTest && cloneTest.length > 0) {
      console.log(`   ✅ clone_schema function exists`);
    } else {
      console.log(`   ❌ clone_schema function missing`);
    }
    
    console.log('\n4. 🎯 Testing create_tenant function signature...');
    const { data: functionInfo, error: functionError } = await supabase
      .rpc('sql', {
        query: `
          SELECT 
            proname, 
            pg_get_function_arguments(oid) as arguments,
            pg_get_function_result(oid) as return_type
          FROM pg_proc 
          WHERE proname = 'create_tenant';
        `
      });
    
    if (functionError) {
      console.log(`   ❌ Cannot check create_tenant function: ${functionError.message}`);
    } else if (functionInfo && functionInfo.length > 0) {
      const func = functionInfo[0];
      console.log(`   ✅ create_tenant function found`);
      console.log(`      Arguments: ${func.arguments}`);
      console.log(`      Returns: ${func.return_type}`);
    }
    
    console.log('\n5. 📋 Checking what tables exist in tenant schemas...');
    const { data: tenantTables, error: tablesError } = await supabase
      .rpc('sql', {
        query: `
          SELECT schemaname, tablename 
          FROM pg_tables 
          WHERE schemaname LIKE 'tenant_%' 
          ORDER BY schemaname, tablename;
        `
      });
    
    if (tablesError) {
      console.log(`   ❌ Cannot check tenant tables: ${tablesError.message}`);
    } else if (tenantTables && tenantTables.length > 0) {
      console.log(`   ✅ Found ${tenantTables.length} tables in tenant schemas:`);
      let currentSchema = '';
      tenantTables.forEach(table => {
        if (table.schemaname !== currentSchema) {
          console.log(`      ${table.schemaname}:`);
          currentSchema = table.schemaname;
        }
        console.log(`        - ${table.tablename}`);
      });
    } else {
      console.log(`   ⚠️  No tables found in tenant schemas`);
    }
    
    console.log('\n🎉 Diagnosis completed!');
    
  } catch (error) {
    console.error('❌ Unexpected error:', error.message);
  }
}

diagnoseTemplateSchema();
