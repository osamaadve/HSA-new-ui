# 🧪 Quick Test Guide - Critical Fixes

**Test Date:** November 27, 2025  
**Status:** Ready for Testing  
**Time Required:** 30-45 minutes

---

## 🚀 Quick Start

### **1. Start the Development Server**

```bash
cd apps/admin
npm run dev
```

Server should start at: `http://localhost:3000`

---

## ✅ CRITICAL FLOW TESTS

### **Test 1: Login with Valid Credentials** (2 min)

**Steps:**

1. Go to `http://localhost:3000/login`
2. Enter valid email and password
3. Click "Sign in"

**Expected:**

- ✅ Redirects to `/dashboard`
- ✅ User is logged in
- ✅ Session created in database
- ✅ Console shows: "Session expiring in..." (monitoring active)

**Check DevTools:**

- Network tab should show `POST /api/auth/login` → 200 OK
- Application tab → Cookies → `sb-access-token` present
- Console → No errors

---

### **Test 2: Account Lockout** (5 min)

**Steps:**

1. Go to `http://localhost:3000/login`
2. Enter email: `test@example.com`
3. Enter wrong password
4. Click "Sign in" **5 times**

**Expected:**

- ✅ First 4 attempts: "Invalid email or password"
- ✅ Attempts 3-4: Yellow warning "Only X attempts remaining"
- ✅ 5th attempt: Red alert "Account Temporarily Locked"
- ✅ Shows countdown: "Try again in: 5 minutes"
- ✅ Login button should still work but immediately show lockout

**Verify:**

- After lockout, trying to login returns 403
- After 5 minutes (or reset manually), can login again

---

### **Test 3: Rate Limiting on Login** (3 min)

**Steps:**

1. Open DevTools → Network tab
2. Rapid fire 6 login attempts (use Console):

```javascript
for (let i = 0; i < 6; i++) {
  fetch("/api/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: "test@test.com", password: "wrong" }),
  });
}
```

**Expected:**

- ✅ First 5 requests: 401 Unauthorized
- ✅ 6th request: 429 Too Many Requests
- ✅ Response headers include `Retry-After`

---

### **Test 4: CSRF Protection** (3 min)

**Steps:**

1. Open DevTools → Console
2. Try login WITHOUT CSRF token:

```javascript
fetch("/api/auth/login", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ email: "test@test.com", password: "pass123" }),
});
```

**Expected:**

- ✅ Returns 403 Forbidden
- ✅ Error: "Invalid or missing CSRF token"

**Now try WITH CSRF token:**

```javascript
// Get CSRF token first
const csrfResp = await fetch("/api/auth/csrf");
const { token } = await csrfResp.json();

// Use it in login
fetch("/api/auth/login", {
  method: "POST",
  headers: {
    "Content-Type": "application/json",
    "X-CSRF-Token": token,
  },
  body: JSON.stringify({ email: "valid@test.com", password: "validpass" }),
});
```

**Expected:**

- ✅ Returns 200 OK (if credentials valid)

---

### **Test 5: Registration with Auto-Login** (3 min)

**Prerequisites:** Have a valid invitation code

**Steps:**

1. Go to `http://localhost:3000/register?code=INV_xxx&email=test@test.com`
2. Fill in the form:
   - Name: "Test User"
   - Password: "Password123!"
   - Confirm Password: "Password123!"
3. Submit

**Expected:**

- ✅ Shows loading state
- ✅ Success message: "Your account has been created successfully!"
- ✅ **Auto-redirects to `/dashboard?welcome=true`** (NOT login page!)
- ✅ User is already logged in
- ✅ Session active

**Verify:**

- Check if session exists in database
- User should NOT need to login again

---

### **Test 6: Session Persistence** (5 min)

**Steps:**

1. Login successfully
2. Wait for console message: "Session expiring in..."
3. Refresh the page (F5)
4. Check DevTools → Application → Cookies

**Expected:**

- ✅ After refresh, still logged in
- ✅ Session restored from database
- ✅ Session info available in AuthContext
- ✅ Monitoring continues

**Advanced Test:**

1. Close browser completely
2. Reopen browser
3. Go to `http://localhost:3000`

**Expected:**

- ✅ Still logged in (if within 24 hours)
- ✅ Session restored

---

### **Test 7: Session Timeout** (2 min - use browser tools to speed up time)

**Manual Test:**

1. Login successfully
2. Open DevTools → Console
3. Check session manager:

```javascript
// Get session info
const { sessionInfo } = window.yourAuthContext;
console.log("Expires at:", sessionInfo.expiresAt);
console.log("Time left:", sessionInfo.timeLeft);
```

**Note:** To test actual timeout, you'd need to wait 24 hours OR modify the database:

```sql
-- Make session expire in 1 minute
UPDATE persistent_sessions
SET expires_at = NOW() + INTERVAL '1 minute'
WHERE user_id = 'your-user-id';
```

**Expected after timeout:**

- ✅ Auto-redirects to `/login?error=session_expired`
- ✅ Shows error message

---

### **Test 8: Idle Timeout** (30 min - optional)

**Steps:**

1. Login successfully
2. Don't interact with the page for 30 minutes
3. Try to navigate or click something

**Expected:**

- ✅ After 30 minutes idle, auto-logout
- ✅ Redirects to `/login?error=session_idle`
- ✅ Shows "You were logged out due to inactivity"

---

### **Test 9: Remember Me Functionality** (2 min)

**Steps:**

1. Go to login page
2. Check "Remember me (7 days)"
3. Login

**Expected:**

- ✅ Session created with 168-hour expiry
- ✅ Verify in database:

```sql
SELECT expires_at FROM persistent_sessions
WHERE user_id = 'your-user-id'
ORDER BY created_at DESC LIMIT 1;
```

- ✅ Should be ~7 days from now

---

### **Test 10: Invitation Validation Rate Limiting** (2 min)

**Steps:**

1. Open DevTools → Network
2. Rapid fire validation requests:

```javascript
for (let i = 0; i < 25; i++) {
  fetch(
    "/api/auth/register/validate-invitation?code=INV_test&email=test@test.com"
  );
}
```

**Expected:**

- ✅ First 20 requests: 200 OK or 400 (depending on validity)
- ✅ Requests 21-25: 429 Too Many Requests

---

## 🔍 DATABASE VERIFICATION

### **Check Session Created**

```sql
SELECT
  session_id,
  user_id,
  tenant_id,
  ip_address,
  device_info,
  created_at,
  expires_at
FROM public.persistent_sessions
WHERE user_id = 'your-user-id'
ORDER BY created_at DESC
LIMIT 5;
```

### **Check Login Attempts**

This is in-memory, so check console logs or implement:

```typescript
import { getLockoutStats } from "@/lib/security/account-lockout";
console.log(getLockoutStats());
```

### **Check Audit Logs**

```sql
SELECT
  action,
  user_id,
  changes,
  created_at
FROM public.audit_logs
WHERE action = 'USER_LOGIN'
ORDER BY created_at DESC
LIMIT 10;
```

---

## 🐛 TROUBLESHOOTING

### **Login fails with "Invalid CSRF token"**

**Fix:** Make sure CSRF token is being fetched:

```typescript
// Check if CSRFProvider is in app/providers.tsx
// Check if token endpoint works: http://localhost:3000/api/auth/csrf
```

### **Session not persisting**

**Fix:** Check if database function exists:

```sql
SELECT * FROM pg_proc WHERE proname = 'create_persistent_session';
```

### **Account lockout not working**

**Fix:** Verify account-lockout module imported:

```typescript
import { checkAccountLockout } from "@/lib/security/account-lockout";
```

### **Rate limiting not working**

**Fix:** Check if rate-limiter module exists and is imported in middleware

---

## ✅ ACCEPTANCE CRITERIA

All tests should pass before deploying to production:

- [ ] Login with valid credentials works
- [ ] Account lockout triggers after 5 failures
- [ ] Lockout UI shows countdown
- [ ] Rate limiting blocks excess requests
- [ ] CSRF protection rejects invalid tokens
- [ ] Registration auto-login works
- [ ] Session persists across page refresh
- [ ] Session persists across browser restart (24h)
- [ ] Remember me creates 7-day session
- [ ] Invitation validation rate limited
- [ ] Session timeout works
- [ ] Idle timeout works (optional - takes 30 min)
- [ ] Database sessions created
- [ ] Audit logs recorded

---

## 📊 EXPECTED RESULTS SUMMARY

| Test               | Expected Result                   | Status |
| ------------------ | --------------------------------- | ------ |
| Valid Login        | 200 OK, redirect to dashboard     | ⏳     |
| 5 Failed Logins    | Account locked, 5min countdown    | ⏳     |
| 6th Login Attempt  | 429 Too Many Requests             | ⏳     |
| Login without CSRF | 403 Forbidden                     | ⏳     |
| Registration       | Auto-login, redirect to dashboard | ⏳     |
| Page Refresh       | Session restored, still logged in | ⏳     |
| Browser Restart    | Session restored (if <24h)        | ⏳     |
| Remember Me        | 7-day session created             | ⏳     |
| 25 Validations     | Last 5 get 429 error              | ⏳     |

---

## 🚀 NEXT STEPS AFTER TESTING

1. **If all tests pass:**

   - ✅ Mark as ready for staging deployment
   - ✅ Create staging deployment plan
   - ✅ Schedule production deployment

2. **If any tests fail:**

   - ❌ Document the failure
   - ❌ Create issue/bug report
   - ❌ Fix and retest

3. **Performance Testing:**
   - Load test login endpoint (100 concurrent users)
   - Stress test rate limiting
   - Monitor session cleanup

---

**Happy Testing!** 🎉

**If you encounter any issues, check:**

1. `CRITICAL_FIXES_IMPLEMENTATION_COMPLETE.md` - Full implementation details
2. `USER_FLOW_PRODUCTION_AUDIT.md` - Original gap analysis
3. Console logs for error messages
4. Database logs for SQL errors
