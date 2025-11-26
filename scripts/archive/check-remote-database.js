#!/usr/bin/env node

// =====================================================
// CHECK REMOTE DATABASE STATE
// =====================================================
// Check what's currently in your remote Supabase database
// before applying new migrations
// =====================================================

const { createClient } = require('@supabase/supabase-js')
const path = require('path')
const fs = require('fs')

// Load environment variables from admin app
function loadEnvConfig() {
  const envPath = path.join(__dirname, '../apps/admin/.env.local')
  
  if (fs.existsSync(envPath)) {
    console.log('📋 Loading configuration from apps/admin/.env.local...')
    const envContent = fs.readFileSync(envPath, 'utf8')
    const envVars = {}
    
    envContent.split('\n').forEach(line => {
      const match = line.match(/^([^#][^=]+)=(.*)$/)
      if (match) {
        envVars[match[1].trim()] = match[2].trim()
      }
    })
    return envVars
  }
  
  throw new Error('Environment configuration not found')
}

async function checkRemoteDatabase() {
  console.log('🔍 HSA Remote Database State Check\n')
  
  try {
    const config = loadEnvConfig()
    const supabase = createClient(config.NEXT_PUBLIC_SUPABASE_URL, config.SUPABASE_SERVICE_ROLE_KEY)
    
    console.log(`🔗 Connected to: ${config.NEXT_PUBLIC_SUPABASE_URL}\n`)

    // 1. Check existing tables
    console.log('📊 Checking existing tables...')
    try {
      const { data: tables, error: tablesError } = await supabase
        .rpc('get_schema_tables', { schema_name: 'public' })
        .catch(async () => {
          // Fallback method
          const { data, error } = await supabase
            .from('information_schema.tables')
            .select('table_name')
            .eq('table_schema', 'public')
            .in('table_name', [
              'tenants', 'user_tenant_mappings', 'tenant_invitations', 
              'persistent_sessions', 'audit_logs'
            ])
          return { data, error }
        })

      if (!tablesError && tables) {
        console.log('✅ Existing tables found:', tables.map(t => t.table_name || t).join(', '))
      } else {
        console.log('⚠️  Could not query tables directly, trying individual checks...')
        
        const tablesToCheck = ['tenants', 'user_tenant_mappings', 'tenant_invitations', 'persistent_sessions']
        for (const table of tablesToCheck) {
          try {
            await supabase.from(table).select('count').limit(1)
            console.log(`✅ Table '${table}' exists`)
          } catch (error) {
            console.log(`❌ Table '${table}' missing`)
          }
        }
      }
    } catch (error) {
      console.log('⚠️  Table check failed:', error.message)
    }

    // 2. Check existing functions
    console.log('\n🔧 Checking existing functions...')
    const functionsToCheck = [
      'get_custom_claims',
      'create_tenant_invitation',
      'validate_invitation_code', 
      'create_persistent_session',
      'get_tenant_users',
      'setup_isolation_test_data',
      'run_complete_isolation_tests'
    ]

    const existingFunctions = []
    const missingFunctions = []

    for (const funcName of functionsToCheck) {
      try {
        // Try to call function with dummy parameters to see if it exists
        if (funcName === 'get_custom_claims') {
          await supabase.rpc(funcName, { user_id: '00000000-0000-0000-0000-000000000000' })
        } else if (funcName === 'validate_invitation_code') {
          await supabase.rpc(funcName, { invitation_code: 'TEST', email: 'test@test.com' })
        } else if (funcName === 'setup_isolation_test_data') {
          await supabase.rpc(funcName)
        } else {
          await supabase.rpc(funcName)
        }
        existingFunctions.push(funcName)
      } catch (error) {
        if (error.message.includes('function') && error.message.includes('does not exist')) {
          missingFunctions.push(funcName)
        } else {
          // Function exists but failed with parameter error (expected)
          existingFunctions.push(funcName)
        }
      }
    }

    console.log(`✅ Existing functions (${existingFunctions.length}):`, existingFunctions.join(', '))
    console.log(`❌ Missing functions (${missingFunctions.length}):`, missingFunctions.join(', '))

    // 3. Check migrations applied
    console.log('\n📋 Checking applied migrations...')
    try {
      const { data: migrations, error } = await supabase
        .from('supabase_migrations.schema_migrations')
        .select('version, name, applied_at')
        .order('version')

      if (!error && migrations) {
        console.log('✅ Applied migrations:')
        migrations.forEach(m => {
          console.log(`   - ${m.version}: ${m.name || 'No name'} (${new Date(m.applied_at).toLocaleDateString()})`)
        })
      } else {
        console.log('⚠️  Could not read migration history')
      }
    } catch (error) {
      console.log('⚠️  Migration check failed:', error.message)
    }

    // 4. Summary and recommendations
    console.log('\n📋 MIGRATION RECOMMENDATIONS')
    console.log('═══════════════════════════════')
    
    const hasBasicTables = existingFunctions.length > 0
    const needsNewMigrations = missingFunctions.length > 0

    if (!hasBasicTables) {
      console.log('🟠 FRESH DATABASE - Need to apply all migrations')
      console.log('   Recommended: Apply migrations 20241126000002 through 20241126000006')
      console.log('   Action: Run the migration script I\'ll provide')
    } else if (needsNewMigrations) {
      console.log('🟡 PARTIAL SETUP - Some functions missing')
      console.log('   Recommended: Apply only the missing migrations')
      console.log('   Action: Selective migration application')
    } else {
      console.log('🟢 COMPLETE SETUP - All functions exist')
      console.log('   Recommended: No migrations needed')
      console.log('   Action: You\'re ready to go!')
    }

    console.log('\n💡 Next Steps:')
    if (needsNewMigrations) {
      console.log('   1. I\'ll create a safe migration script for your remote database')
      console.log('   2. We\'ll apply only the needed migrations')
      console.log('   3. Validate everything works correctly')
    } else {
      console.log('   1. Your database is already set up correctly')
      console.log('   2. Run the validation script to confirm everything works')
      console.log('   3. Proceed with Phase 2 development')
    }

  } catch (error) {
    console.error('💥 Database check error:', error.message)
  }
}

// Run check
checkRemoteDatabase()
