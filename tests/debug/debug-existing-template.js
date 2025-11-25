const { createClient } = require('@supabase/supabase-js');

console.log('🔍 Debugging Why Template Schema Isn\'t Working\n');
console.log('Since you ran all migrations + seed, template should exist...\n');

const supabase = createClient(
  'https://qgzptpenxndjcsekrbur.supabase.co',
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InFnenB0cGVueG5kamNzZWtyYnVyIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc2NDA3NjM1MiwiZXhwIjoyMDc5NjUyMzUyfQ.uAwrK_GqCd2EGGxW6iCMW2VVWa0tRhweLQyB__FBZwQ'
);

async function debugExistingTemplate() {
  try {
    console.log('1. 🔍 Checking if template schema actually exists...');
    
    // Check using the check_schema_exists function from your migrations
    const { data: templateExists, error: checkError } = await supabase
      .rpc('check_schema_exists', { schema_name: 'template' });
    
    if (checkError) {
      console.log(`   ❌ check_schema_exists function error: ${checkError.message}`);
    } else {
      console.log(`   ${templateExists ? '✅' : '❌'} Template schema exists: ${templateExists}`);
    }
    
    console.log('\n2. 📊 Checking what\'s actually in the validation...');
    const { data: validation, error: validationError } = await supabase.rpc('validate_deployment');
    
    if (!validationError && validation) {
      const templateCheck = validation.find(v => v.check_name === 'Template Schema');
      if (templateCheck) {
        console.log(`   Template Schema Check: ${templateCheck.status}`);
        console.log(`   Details: ${templateCheck.details}`);
      } else {
        console.log('   ⚠️  No template schema check found in validation');
      }
    }
    
    console.log('\n3. 🔧 Testing clone_schema function directly...');
    
    // Test if we can clone from existing tenant schema instead
    console.log('   Trying to clone tenant_demo to a test schema...');
    const testSchemaName = `test_${Date.now()}`;
    
    const { data: cloneTest, error: cloneError } = await supabase
      .rpc('clone_schema', {
        source_schema: 'tenant_demo',
        target_schema: testSchemaName
      });
    
    if (cloneError) {
      console.log(`   ❌ Clone from tenant_demo failed: ${cloneError.message}`);
    } else {
      console.log(`   ✅ Successfully cloned tenant_demo to ${testSchemaName}`);
      
      // Clean up test schema
      const { error: dropError } = await supabase
        .rpc('drop_schema_cascade', { schema_name_input: testSchemaName });
      
      if (!dropError) {
        console.log(`   🧹 Cleaned up test schema ${testSchemaName}`);
      }
    }
    
    console.log('\n4. 🎯 Testing create_tenant with different approach...');
    
    // Maybe the issue is the template schema name or contents
    const { data: schemaStats, error: statsError } = await supabase
      .rpc('get_schema_stats', { schema_name_input: 'tenant_demo' });
    
    if (!statsError && schemaStats && schemaStats[0]) {
      const stats = schemaStats[0];
      console.log(`   Reference tenant_demo has:`);
      console.log(`   - ${stats.table_count} tables`);
      console.log(`   - ${stats.user_count} users`);
      console.log(`   - ${stats.ticket_count} tickets`);
      
      if (stats.table_count > 0) {
        console.log(`   ✅ tenant_demo has tables - we could clone from it instead of template`);
      }
    }
    
    console.log('\n5. 💡 Potential Solutions:');
    console.log('   A) Template schema exists but clone_schema has a bug');
    console.log('   B) Template schema is empty/malformed');
    console.log('   C) We can clone from existing tenant_demo instead');
    console.log('   D) Permissions issue with template schema');
    
    // Test solution C - modify create_tenant to use existing tenant as template
    console.log('\n6. 🧪 Testing alternative: Create tenant using existing schema as template...');
    
    const newSubdomain = `alternative-${Date.now()}`;
    
    // First create the tenant record
    const { data: tenantInsert, error: insertError } = await supabase
      .from('tenants')
      .insert({
        name: 'Alternative Test Company',
        subdomain: newSubdomain,
        schema_name: `tenant_${newSubdomain.replace('-', '_')}`,
        mode: 'single',
        subscription_tier: 'basic'
      })
      .select()
      .single();
    
    if (insertError) {
      console.log(`   ❌ Cannot insert tenant record: ${insertError.message}`);
    } else if (tenantInsert) {
      console.log(`   ✅ Created tenant record: ${tenantInsert.id}`);
      
      // Then try to clone from tenant_demo
      const { error: cloneFromDemoError } = await supabase
        .rpc('clone_schema', {
          source_schema: 'tenant_demo',
          target_schema: tenantInsert.schema_name
        });
      
      if (cloneFromDemoError) {
        console.log(`   ❌ Clone from demo failed: ${cloneFromDemoError.message}`);
        
        // Clean up the tenant record
        await supabase.from('tenants').delete().eq('id', tenantInsert.id);
      } else {
        console.log(`   ✅ SUCCESS! Cloned from tenant_demo to ${tenantInsert.schema_name}`);
        console.log(`   🎉 This proves the issue is specifically with 'template' schema name`);
      }
    }
    
  } catch (error) {
    console.error('❌ Unexpected error:', error.message);
  }
}

debugExistingTemplate();
