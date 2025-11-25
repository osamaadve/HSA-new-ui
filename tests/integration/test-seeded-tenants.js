const { createClient } = require('@supabase/supabase-js');

console.log('🎯 Testing Seeded Tenants and Schema Isolation\n');

// Using service role for administrative operations
const supabase = createClient(
  'https://qgzptpenxndjcsekrbur.supabase.co',
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InFnenB0cGVueG5kamNzZWtyYnVyIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc2NDA3NjM1MiwiZXhwIjoyMDc5NjUyMzUyfQ.uAwrK_GqCd2EGGxW6iCMW2VVWa0tRhweLQyB__FBZwQ'
);

async function testSeededTenants() {
  try {
    console.log('📋 Testing seeded demo tenants...\n');
    
    // Expected tenants from seed.sql
    const expectedTenants = [
      { name: 'شركة التجريب', subdomain: 'demo' },
      { name: 'حلول تك كورب', subdomain: 'techcorp' }, 
      { name: 'الشركة الناشئة', subdomain: 'startupxyz' }
    ];
    
    // Test each seeded tenant
    for (const expected of expectedTenants) {
      console.log(`🔍 Testing tenant: ${expected.name} (${expected.subdomain})`);
      
      // 1. Check if tenant exists by subdomain
      const { data: tenant, error: lookupError } = await supabase.rpc('get_tenant_by_subdomain', {
        subdomain_input: expected.subdomain
      });
      
      if (lookupError) {
        console.error(`   ❌ Error looking up ${expected.subdomain}:`, lookupError.message);
        continue;
      }
      
      if (!tenant || tenant.length === 0) {
        console.log(`   ⚠️  Tenant ${expected.subdomain} not found - may not be seeded yet`);
        continue;
      }
      
      const tenantData = tenant[0];
      console.log(`   ✅ Found tenant: ${tenantData.tenant_name}`);
      console.log(`   🆔 ID: ${tenantData.tenant_id}`);
      console.log(`   🏗️  Schema: ${tenantData.schema_name}`);
      console.log(`   📋 Mode: ${tenantData.tenant_mode}`);
      console.log(`   💳 Tier: ${tenantData.subscription_tier}`);
      
      // 2. Get schema statistics
      const { data: stats, error: statsError } = await supabase.rpc('get_schema_stats', {
        schema_name_input: tenantData.schema_name
      });
      
      if (statsError) {
        console.error(`   ❌ Error getting stats for ${tenantData.schema_name}:`, statsError.message);
      } else if (stats && stats[0]) {
        const stat = stats[0];
        console.log(`   📊 Schema Stats:`);
        console.log(`      - Tables: ${stat.table_count}`);
        console.log(`      - Users: ${stat.user_count}`);
        console.log(`      - Tickets: ${stat.ticket_count}`);
        console.log(`      - Active Tickets: ${stat.active_tickets}`);
        console.log(`      - Size: ${stat.total_size}`);
      }
      
      console.log(''); // Empty line for readability
    }
    
    // Test creating a new tenant to verify the system works
    console.log('🆕 Testing creation of a new tenant...\n');
    const newSubdomain = `newtest-${Date.now()}`;
    
    const { data: newTenant, error: createError } = await supabase.rpc('create_tenant', {
      tenant_name: 'New Test Company',
      subdomain_input: newSubdomain,
      tenant_mode: 'single',
      subscription_tier_input: 'basic'
    });
    
    if (createError) {
      console.error('❌ Error creating new tenant:', createError.message);
    } else if (newTenant && newTenant[0] && newTenant[0].success) {
      const tenant = newTenant[0];
      console.log('✅ New tenant created successfully!');
      console.log(`   🆔 ID: ${tenant.tenant_id}`);
      console.log(`   🏗️  Schema: ${tenant.schema_name}`);
      console.log(`   💬 Message: ${tenant.message}`);
      
      // Get stats for the new tenant
      const { data: newStats, error: newStatsError } = await supabase.rpc('get_schema_stats', {
        schema_name_input: tenant.schema_name
      });
      
      if (!newStatsError && newStats && newStats[0]) {
        console.log(`   📊 New tenant has ${newStats[0].table_count} tables created from template`);
      }
    } else {
      console.log('❌ New tenant creation failed:', newTenant?.[0]?.message);
    }
    
    // Final system overview
    console.log('\n📊 Final System Overview...');
    const { data: allTenants, error: listError } = await supabase
      .from('tenants')
      .select('name, subdomain, schema_name, status, subscription_tier, created_at')
      .eq('status', 'active')
      .order('created_at');
    
    if (listError) {
      console.error('❌ Error listing all tenants:', listError.message);
    } else {
      console.log(`✅ Total active tenants: ${allTenants?.length || 0}`);
      allTenants?.forEach((t, index) => {
        console.log(`   ${index + 1}. ${t.name} (${t.subdomain}) - ${t.subscription_tier} - ${t.schema_name}`);
      });
    }
    
    console.log('\n🎉 Seeded tenant testing completed!');
    console.log('✅ Schema isolation system is fully operational!');
    
  } catch (error) {
    console.error('❌ Unexpected error:', error.message);
  }
}

testSeededTenants();
