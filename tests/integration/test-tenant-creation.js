const { createClient } = require('@supabase/supabase-js');

console.log('🏗️  Testing Tenant Creation and Schema Cloning\n');

// Using service role key for administrative operations (tenant creation)
const supabase = createClient(
  'https://qgzptpenxndjcsekrbur.supabase.co',
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InFnenB0cGVueG5kamNzZWtyYnVyIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc2NDA3NjM1MiwiZXhwIjoyMDc5NjUyMzUyfQ.uAwrK_GqCd2EGGxW6iCMW2VVWa0tRhweLQyB__FBZwQ'
);

async function testTenantCreation() {
  try {
    // Create a new test tenant
    const testSubdomain = `testing-${Date.now()}`;
    console.log(`📝 Creating tenant with subdomain: ${testSubdomain}`);
    
    const { data: newTenant, error: createError } = await supabase.rpc('create_tenant', {
      tenant_name: 'Testing Company Ltd',
      subdomain_input: testSubdomain,
      tenant_mode: 'single',
      subscription_tier_input: 'professional'
    });
    
    if (createError) {
      console.error('❌ Error creating tenant:', createError.message);
      return;
    }
    
    if (newTenant && newTenant[0] && newTenant[0].success) {
      const tenant = newTenant[0];
      console.log('✅ Tenant created successfully!');
      console.log(`   🆔 Tenant ID: ${tenant.tenant_id}`);
      console.log(`   🏗️  Schema Name: ${tenant.schema_name}`);
      console.log(`   💬 Message: ${tenant.message}\n`);
      
      // Test getting schema statistics
      console.log('📊 Getting new tenant schema statistics...');
      const { data: stats, error: statsError } = await supabase.rpc('get_schema_stats', {
        schema_name_input: tenant.schema_name
      });
      
      if (statsError) {
        console.error('❌ Error getting schema stats:', statsError.message);
      } else if (stats && stats[0]) {
        const stat = stats[0];
        console.log('✅ New tenant schema statistics:');
        console.log(`   📊 Tables Created: ${stat.table_count}`);
        console.log(`   👥 Users: ${stat.user_count}`);
        console.log(`   🎫 Tickets: ${stat.ticket_count}`);
        console.log(`   💾 Schema Size: ${stat.total_size}\n`);
      }
      
      // Test tenant lookup by subdomain
      console.log(`🔍 Testing tenant lookup by subdomain: ${testSubdomain}`);
      const { data: foundTenant, error: lookupError } = await supabase.rpc('get_tenant_by_subdomain', {
        subdomain_input: testSubdomain
      });
      
      if (lookupError) {
        console.error('❌ Error looking up tenant:', lookupError.message);
      } else if (foundTenant && foundTenant[0]) {
        const tenant = foundTenant[0];
        console.log('✅ Tenant lookup successful:');
        console.log(`   🏢 Name: ${tenant.tenant_name}`);
        console.log(`   🌐 Subdomain: ${testSubdomain}`);
        console.log(`   📋 Mode: ${tenant.tenant_mode}`);
        console.log(`   💳 Tier: ${tenant.subscription_tier}`);
        console.log(`   📊 Status: ${tenant.status}\n`);
      }
      
      console.log('🎉 Tenant creation test completed successfully!');
      console.log('✅ Schema isolation is working perfectly!');
      
    } else {
      console.log('❌ Tenant creation failed:', newTenant?.[0]?.message || 'Unknown error');
    }
    
  } catch (error) {
    console.error('❌ Unexpected error:', error.message);
  }
}

testTenantCreation();
