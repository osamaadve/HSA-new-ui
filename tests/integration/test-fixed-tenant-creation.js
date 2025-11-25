const { createClient } = require('@supabase/supabase-js');

console.log('🎯 Testing Fixed Tenant Creation\n');

const supabase = createClient(
  'https://qgzptpenxndjcsekrbur.supabase.co',
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InFnenB0cGVueG5kamNzZWtyYnVyIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc2NDA3NjM1MiwiZXhwIjoyMDc5NjUyMzUyfQ.uAwrK_GqCd2EGGxW6iCMW2VVWa0tRhweLQyB__FBZwQ'
);

async function testFixedTenantCreation() {
  try {
    console.log('1. 🔍 Testing fixed functions first...\n');
    
    // Test 1: Check if template schema exists (should work now)
    const { data: templateExists, error: checkError } = await supabase
      .rpc('check_schema_exists', { schema_name: 'template' });
    
    if (checkError) {
      console.log(`   ❌ check_schema_exists still has issues: ${checkError.message}`);
    } else {
      console.log(`   ✅ Template schema exists: ${templateExists}`);
    }
    
    // Test 2: List active tenants (should work now)
    console.log('\n2. 📋 Testing list_active_tenants...');
    const { data: tenants, error: listError } = await supabase.rpc('list_active_tenants');
    
    if (listError) {
      console.log(`   ❌ list_active_tenants error: ${listError.message}`);
    } else {
      console.log(`   ✅ Found ${tenants?.length || 0} active tenants:`);
      tenants?.forEach((tenant, index) => {
        console.log(`      ${index + 1}. ${tenant.tenant_name} (${tenant.subdomain})`);
      });
    }
    
    // Test 3: Test tenant lookup by subdomain (should work now)
    console.log('\n3. 🔍 Testing get_tenant_by_subdomain...');
    const { data: demoTenant, error: lookupError } = await supabase
      .rpc('get_tenant_by_subdomain', { subdomain_input: 'demo' });
    
    if (lookupError) {
      console.log(`   ❌ get_tenant_by_subdomain error: ${lookupError.message}`);
    } else if (demoTenant && demoTenant[0]) {
      console.log(`   ✅ Demo tenant found: ${demoTenant[0].tenant_name}`);
      console.log(`      Schema: ${demoTenant[0].schema_name}`);
      console.log(`      Status: ${demoTenant[0].status}`);
    }
    
    console.log('\n4. 🏗️  THE BIG TEST: Creating a new tenant...\n');
    
    const newSubdomain = `testfixed-${Date.now()}`;
    console.log(`Creating tenant with subdomain: ${newSubdomain}`);
    
    const { data: newTenant, error: createError } = await supabase.rpc('create_tenant', {
      tenant_name: 'Fixed Test Company',
      subdomain_input: newSubdomain,
      tenant_mode: 'single',
      subscription_tier_input: 'basic'
    });
    
    if (createError) {
      console.error('❌ Tenant creation failed:', createError.message);
      console.error('Error details:', createError);
    } else if (newTenant && newTenant[0]) {
      const tenant = newTenant[0];
      if (tenant.success) {
        console.log('🎉 SUCCESS! Tenant created successfully!');
        console.log(`   🆔 Tenant ID: ${tenant.tenant_id}`);
        console.log(`   🏗️  Schema: ${tenant.schema_name}`);
        console.log(`   💬 Message: ${tenant.message}`);
        
        // Test the new tenant's schema
        console.log('\n5. 📊 Testing new tenant schema...');
        const { data: newStats, error: statsError } = await supabase
          .rpc('get_schema_stats', { schema_name_input: tenant.schema_name });
        
        if (statsError) {
          console.log(`   ⚠️  Cannot get stats: ${statsError.message}`);
        } else if (newStats && newStats[0]) {
          const stats = newStats[0];
          console.log(`   ✅ New tenant schema statistics:`);
          console.log(`      📊 Tables: ${stats.table_count}`);
          console.log(`      👥 Users: ${stats.user_count}`);
          console.log(`      🎫 Tickets: ${stats.ticket_count}`);
          console.log(`      💾 Size: ${stats.total_size}`);
          
          if (stats.table_count >= 7) {
            console.log('   🎉 Perfect! Schema cloned successfully from template!');
          }
        }
        
        // Test tenant context switching
        console.log('\n6. 🎯 Testing tenant context switching...');
        const { error: contextError } = await supabase
          .rpc('set_tenant_context', { tenant_schema_name: tenant.schema_name });
        
        if (contextError) {
          console.log(`   ⚠️  Context switching issue: ${contextError.message}`);
        } else {
          console.log(`   ✅ Successfully switched to tenant context: ${tenant.schema_name}`);
        }
        
      } else {
        console.log('❌ Tenant creation failed:', tenant.message);
      }
    } else {
      console.log('❌ Unexpected response format');
    }
    
    console.log('\n🎊 Testing completed!');
    
  } catch (error) {
    console.error('❌ Unexpected error:', error.message);
  }
}

testFixedTenantCreation();
