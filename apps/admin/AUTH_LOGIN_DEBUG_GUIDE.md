# Login 401 Error - Debugging Guide

## Issue

Getting `POST /api/auth/login 401` even with correct email and password.

## Root Cause Analysis

### 1. **CSRF Token Bug (FIXED)**

The primary issue was in `/apps/admin/app/providers.tsx` lines 188-201. The code was fetching a new CSRF token but using the old (null) value immediately after, sending an empty CSRF token to the server.

**Fix Applied:**

- Now stores the fetched token in a local variable `tokenToUse`
- Uses this variable immediately in the request
- Added validation to ensure token exists before making the request

### 2. **Possible Additional Issues**

#### A. Missing Environment Variables

Verify you have these in your `.env.local` file:

```env
NEXT_PUBLIC_SUPABASE_URL=your_supabase_url
NEXT_PUBLIC_SUPABASE_ANON_KEY=your_anon_key
SUPABASE_SERVICE_ROLE_KEY=your_service_role_key
NEXT_PUBLIC_APP_URL=http://localhost:3000
```

#### B. Supabase Authentication Settings

Check your Supabase dashboard:

1. Go to Authentication > Settings
2. Verify "Enable email confirmations" setting
3. Check if the user's email is confirmed in Auth > Users

#### C. Account Lockout

The system has account lockout protection. Check if the account is locked by looking at the login attempts.

## Testing Steps

### 1. Check Browser Console

Open DevTools console and look for these logs:

- `🔐 Login attempt:` - Shows the login is being attempted
- `✅ CSRF validation passed` - Confirms CSRF is working
- `❌ Login failed:` - Shows the actual Supabase error

### 2. Check Server Logs

Look at your terminal/server logs for:

```
🔐 Login attempt: { email: '...', ipAddress: '...', userAgent: '...' }
✅ CSRF validation passed for: /api/auth/login
```

If you see:

```
🛡️ CSRF validation failed
```

Then the CSRF fix didn't work. Clear your browser cache and cookies.

### 3. Test CSRF Token Endpoint

Open browser console and run:

```javascript
fetch("/api/auth/csrf")
  .then((r) => r.json())
  .then(console.log);
```

Should return: `{ token: "...", success: true }`

### 4. Verify User Exists

Check your Supabase dashboard:

1. Go to Authentication > Users
2. Find the user by email
3. Verify:
   - Email is confirmed (green checkmark)
   - Account is not banned
   - User has appropriate metadata

## Quick Fixes

### Option 1: Temporarily Disable CSRF (Development Only)

In `apps/admin/app/api/auth/login/route.ts` line 345, change:

```typescript
export const POST = withSecurity(handleLogin, {
  rateLimit: {
    limit: 5,
    windowMs: 15 * 60 * 1000,
  },
  csrf: false, // ⚠️ DISABLE ONLY FOR TESTING
});
```

### Option 2: Clear Browser Data

1. Open DevTools
2. Go to Application > Storage
3. Click "Clear site data"
4. Refresh and try again

### Option 3: Create Test User

Run this in Supabase SQL Editor:

```sql
-- Check if user exists and email is confirmed
SELECT id, email, email_confirmed_at, banned_until
FROM auth.users
WHERE email = 'your-email@example.com';

-- If email_confirmed_at is null, confirm it
UPDATE auth.users
SET email_confirmed_at = NOW()
WHERE email = 'your-email@example.com';
```

## Expected Behavior

### Successful Login Flow:

1. Browser fetches CSRF token: `GET /api/auth/csrf`
2. Browser sends login request with CSRF token header
3. Server validates CSRF token (should pass)
4. Server authenticates with Supabase
5. Server validates user (email confirmed, not banned, etc.)
6. Returns 200 with session and user data

### Current Error (401):

The 401 error means authentication failed. With the logs added, you'll see exactly where it's failing:

- **CSRF failed** (403, not 401): Missing or invalid CSRF token
- **Auth failed** (401): Supabase rejected credentials
- **No user data** (401): User authenticated but no data returned
- **Email not verified** (403): Email needs confirmation
- **No tenant** (403): User not associated with a tenant

## Next Steps

1. **Test the login** with the fixes applied
2. **Check the console logs** to see which stage is failing
3. **If still failing**, share the console logs that show:
   - The CSRF validation result
   - The login attempt log
   - The error log with details

## Files Modified

- ✅ `/apps/admin/app/providers.tsx` - Fixed CSRF token usage
- ✅ `/apps/admin/app/api/auth/login/route.ts` - Added detailed logging
- ✅ `/apps/admin/lib/security/api-helpers.ts` - Added CSRF validation logging
