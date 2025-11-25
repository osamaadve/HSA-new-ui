const { createClient } = require('@supabase/supabase-js');

console.log('🚀 Testing HSA Schema Isolation System\n');

const supabase = createClient(
  'https://qgzptpenxndjcsekrbur.supabase.co',
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InFnenB0cGVueG5kamNzZWtyYnVyIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NjQwNzYzNTIsImV4cCI6MjA3OTY1MjM1Mn0.c0FbuYEqXzZFxonWkduFT-sRNDNUBJtdU47BTO0X35g'
);

async function runTests() {
  try {
    // Test 1: List active tenants
    console.log('📋 Test 1: Listing active tenants...');
    const { data: tenants, error: tenantsError } = await supabase.rpc('list_active_tenants');
    
    if (tenantsError) {
      console.error('❌ Error listing tenants:', tenantsError.message);
    } else {
      console.log(`✅ Found ${tenants?.length || 0} active tenants:`);
      if (tenants && tenants.length > 0) {
        tenants.forEach(tenant => {
          console.log(`   - ${tenant.tenant_name} (${tenant.subdomain}) -> ${tenant.schema_name}`);
        });
      }
    }
    
    // Test 2: Deployment validation
    console.log('\n🔧 Test 2: Running deployment validation...');
    const { data: validation, error: validationError } = await supabase.rpc('validate_deployment');
    
    if (validationError) {
      console.error('❌ Validation error:', validationError.message);
    } else {
      console.log('✅ Deployment validation results:');
      if (validation && validation.length > 0) {
        validation.forEach(check => {
          const status = check.status === 'PASS' ? '✅' : '❌';
          console.log(`   ${status} ${check.check_name}: ${check.details}`);
        });
      }
    }
    
    // Test 3: System health check
    console.log('\n💚 Test 3: System health check...');
    const { data: health, error: healthError } = await supabase.rpc('get_system_health');
    
    if (healthError) {
      console.error('❌ Health check error:', healthError.message);
    } else {
      console.log('✅ System health metrics:');
      if (health && health.length > 0) {
        health.forEach(metric => {
          const status = metric.status === 'HEALTHY' ? '💚' : '⚠️';
          console.log(`   ${status} ${metric.metric_name}: ${metric.current_value}`);
          if (metric.recommendation) {
            console.log(`      Recommendation: ${metric.recommendation}`);
          }
        });
      }
    }
    
    console.log('\n🎉 Schema isolation testing completed successfully!');
    
  } catch (error) {
    console.error('❌ Unexpected error:', error.message);
  }
}

runTests();
