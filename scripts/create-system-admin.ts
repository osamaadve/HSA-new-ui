#!/usr/bin/env tsx
// =====================================================
// CREATE SYSTEM ADMIN SCRIPT
// =====================================================
// Quick script to create a system administrator
// Usage: tsx scripts/create-system-admin.ts
// =====================================================

import { createClient } from '@supabase/supabase-js'
import * as readline from 'readline'

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout
})

function question(query: string): Promise<string> {
  return new Promise(resolve => rl.question(query, resolve))
}

async function main() {
  console.log('\n🔐 HSA System - Create System Administrator\n')
  console.log('==========================================\n')

  // Check environment variables
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
  const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY

  if (!supabaseUrl || !supabaseServiceKey) {
    console.error('❌ Error: Missing environment variables')
    console.error('   Please set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY')
    process.exit(1)
  }

  const supabase = createClient(supabaseUrl, supabaseServiceKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false
    }
  })

  try {
    // Get admin details
    const email = await question('Email: ')
    const password = await question('Password: ')
    const name = await question('Full Name: ')
    const adminLevel = await question('Admin Level (super_admin/admin/support) [admin]: ') || 'admin'

    if (!email || !password || !name) {
      console.error('\n❌ Error: All fields are required')
      process.exit(1)
    }

    if (!['super_admin', 'admin', 'support'].includes(adminLevel)) {
      console.error('\n❌ Error: Invalid admin level')
      process.exit(1)
    }

    console.log('\n⏳ Creating authentication user...')

    // Create auth user
    const { data: authData, error: authError } = await supabase.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: {
        name,
        role: 'system_admin',
        admin_level: adminLevel
      },
      app_metadata: {
        role: 'system_admin',
        is_system_admin: true,
        admin_level: adminLevel
      }
    })

    if (authError || !authData.user) {
      console.error('\n❌ Error creating auth user:', authError?.message)
      process.exit(1)
    }

    console.log('✅ Auth user created:', authData.user.id)

    console.log('\n⏳ Creating system admin record...')

    // Create system admin record
    const { data: adminData, error: adminError } = await supabase
      .rpc('create_system_admin', {
        auth_user_id_param: authData.user.id,
        full_name_param: name,
        email_param: email,
        admin_level_param: adminLevel,
        created_by_param: null
      })
      .single()

    if (adminError || !adminData) {
      console.error('\n❌ Error creating system admin:', adminError?.message)
      
      // Cleanup: delete the auth user
      console.log('⏳ Cleaning up auth user...')
      await supabase.auth.admin.deleteUser(authData.user.id)
      
      process.exit(1)
    }

    const result = adminData as { success: boolean; admin_id?: string; message: string }

    if (!result.success) {
      console.error('\n❌ Error:', result.message)
      
      // Cleanup: delete the auth user
      console.log('⏳ Cleaning up auth user...')
      await supabase.auth.admin.deleteUser(authData.user.id)
      
      process.exit(1)
    }

    console.log('\n✅ SUCCESS! System administrator created!\n')
    console.log('==========================================')
    console.log('📧 Email:', email)
    console.log('🆔 User ID:', authData.user.id)
    console.log('🎫 Admin ID:', result.admin_id)
    console.log('👤 Name:', name)
    console.log('🔐 Role: system_admin')
    console.log('⭐ Level:', adminLevel)
    console.log('==========================================\n')
    console.log('✨ You can now login at: http://localhost:3000/login\n')

  } catch (error) {
    console.error('\n❌ Unexpected error:', error)
    process.exit(1)
  } finally {
    rl.close()
  }
}

main()
