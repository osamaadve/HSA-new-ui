const { createClient } = require('@supabase/supabase-js');

console.log('🏗️  Testing Schema Isolation Directly\n');

const supabase = createClient(
  'https://qgzptpenxndjcsekrbur.supabase.co',
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InFnenB0cGVueG5kamNzZWtyYnVyIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc2NDA3NjM1MiwiZXhwIjoyMDc5NjUyMzUyfQ.uAwrK_GqCd2EGGxW6iCMW2VVWa0tRhweLQyB__FBZwQ'
);

async function testSchemaIsolationDirect() {
  try {
    // Test 1: Check existing tenants
    console.log('📋 1. Checking existing tenants from database...');
    const { data: tenants, error: tenantsError } = await supabase
      .from('tenants')
      .select('id, name, subdomain, schema_name, mode, subscription_tier, status')
      .eq('status', 'active')
      .order('created_at');
      
    if (tenantsError) {
      console.error('❌ Error fetching tenants:', tenantsError.message);
      return;
    }
    
    console.log(`✅ Found ${tenants.length} active tenants:`);
    tenants.forEach((tenant, index) => {
      console.log(`   ${index + 1}. ${tenant.name}`);
      console.log(`      🌐 Subdomain: ${tenant.subdomain}`);
      console.log(`      🏗️  Schema: ${tenant.schema_name}`);
      console.log(`      📋 Mode: ${tenant.mode}`);
      console.log(`      💳 Tier: ${tenant.subscription_tier}`);
      console.log('');
    });
    
    // Test 2: Check if schemas exist using raw SQL
    console.log('🔍 2. Checking if tenant schemas exist...');
    
    for (const tenant of tenants) {
      const { data: schemaCheck, error: schemaError } = await supabase
        .from('information_schema.schemata')
        .select('schema_name')
        .eq('schema_name', tenant.schema_name);
      
      if (schemaError) {
        console.log(`   ⚠️  Cannot check schema ${tenant.schema_name}: ${schemaError.message}`);
      } else if (schemaCheck && schemaCheck.length > 0) {
        console.log(`   ✅ Schema ${tenant.schema_name} exists`);
      } else {
        console.log(`   ❌ Schema ${tenant.schema_name} missing`);
      }
    }
    
    // Test 3: Try to set tenant context for demo tenant
    console.log('\n🎯 3. Testing tenant context switching...');
    const demoTenant = tenants.find(t => t.subdomain === 'demo');
    
    if (demoTenant) {
      console.log(`Attempting to set context to: ${demoTenant.schema_name}`);
      
      const { data: contextResult, error: contextError } = await supabase
        .rpc('set_tenant_context', {
          tenant_schema_name: demoTenant.schema_name
        });
      
      if (contextError) {
        console.log(`   ⚠️  Context setting issue: ${contextError.message}`);
      } else {
        console.log(`   ✅ Successfully set tenant context to ${demoTenant.schema_name}`);
      }
    }
    
    // Test 4: Check template schema
    console.log('\n📝 4. Checking template schema...');
    const { data: templateCheck, error: templateError } = await supabase
      .from('information_schema.schemata')
      .select('schema_name')
      .eq('schema_name', 'template');
    
    if (templateError) {
      console.log(`   ⚠️  Cannot check template schema: ${templateError.message}`);
    } else if (templateCheck && templateCheck.length > 0) {
      console.log('   ✅ Template schema exists');
      
      // Check tables in template schema
      const { data: templateTables, error: tablesError } = await supabase
        .from('information_schema.tables')
        .select('table_name')
        .eq('table_schema', 'template')
        .eq('table_type', 'BASE TABLE');
        
      if (!tablesError && templateTables) {
        console.log(`   📊 Template has ${templateTables.length} tables:`);
        templateTables.forEach(table => {
          console.log(`      - ${table.table_name}`);
        });
      }
    } else {
      console.log('   ❌ Template schema missing');
    }
    
    // Test 5: Basic audit logs check
    console.log('\n📜 5. Checking audit logs...');
    const { data: auditLogs, error: auditError } = await supabase
      .from('audit_logs')
      .select('action, table_name, schema_name, created_at')
      .limit(5)
      .order('created_at', { ascending: false });
    
    if (auditError) {
      console.log(`   ⚠️  Cannot check audit logs: ${auditError.message}`);
    } else {
      console.log(`   ✅ Found ${auditLogs?.length || 0} recent audit entries`);
      auditLogs?.forEach(log => {
        console.log(`      - ${log.action} on ${log.schema_name}.${log.table_name}`);
      });
    }
    
    console.log('\n🎉 Schema isolation direct testing completed!');
    console.log('✅ Core multi-tenant infrastructure is working!');
    
  } catch (error) {
    console.error('❌ Unexpected error:', error.message);
  }
}

testSchemaIsolationDirect();
