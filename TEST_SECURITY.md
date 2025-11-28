# Security Testing Guide

## ✅ CSRF Protection Tests

### Test 1: CSRF Token Generation

```powershell
# Get CSRF token
Invoke-WebRequest -Uri "http://localhost:3000/api/auth/csrf" -Method GET

# Should return: { "token": "...", "success": true }
```

### Test 2: Request Without CSRF Token (Should Fail)

```powershell
# Try to reset password without CSRF token
$body = @{
    email = "test@example.com"
} | ConvertTo-Json

Invoke-WebRequest -Uri "http://localhost:3000/api/auth/forgot-password" `
    -Method POST `
    -Body $body `
    -ContentType "application/json"

# Should return: 403 Forbidden with "Invalid request" error
```

### Test 3: Request With Valid CSRF Token (Should Succeed)

```powershell
# First, get the CSRF token
$csrfResponse = Invoke-WebRequest -Uri "http://localhost:3000/api/auth/csrf" -SessionVariable session
$csrfData = $csrfResponse.Content | ConvertFrom-Json
$token = $csrfData.token

# Now make request with CSRF token
$body = @{
    email = "test@example.com"
} | ConvertTo-Json

$headers = @{
    "Content-Type" = "application/json"
    "X-CSRF-Token" = $token
}

Invoke-WebRequest -Uri "http://localhost:3000/api/auth/forgot-password" `
    -Method POST `
    -Body $body `
    -Headers $headers `
    -WebSession $session

# Should succeed (200 OK or appropriate response)
```

---

## ✅ Rate Limiting Tests

### Test 1: Forgot Password Rate Limit (3 per hour)

```powershell
# Send 5 requests rapidly
1..5 | ForEach-Object {
    Write-Host "Request $_"
    try {
        $body = '{"email":"test@test.com"}'
        $response = Invoke-WebRequest `
            -Uri "http://localhost:3000/api/auth/forgot-password" `
            -Method POST `
            -Body $body `
            -ContentType "application/json" `
            -ErrorAction Stop

        Write-Host "Status: $($response.StatusCode)" -ForegroundColor Green
    } catch {
        Write-Host "Status: $($_.Exception.Response.StatusCode.value__)" -ForegroundColor Red
        Write-Host "Error: $($_.Exception.Message)"
    }
    Start-Sleep -Seconds 1
}

# First 3 should succeed (or return appropriate response)
# 4th and 5th should return 429 (Too Many Requests)
```

### Test 2: Check Rate Limit Headers

```powershell
$response = Invoke-WebRequest -Uri "http://localhost:3000/api/auth/forgot-password" `
    -Method POST `
    -Body '{"email":"test@test.com"}' `
    -ContentType "application/json"

# Check rate limit headers
$response.Headers['X-RateLimit-Remaining']
$response.Headers['X-RateLimit-Reset']

# Should see remaining count and reset time
```

### Test 3: Registration Rate Limit (5 per hour)

```powershell
# Test registration endpoint
1..7 | ForEach-Object {
    Write-Host "Registration attempt $_"
    try {
        $body = @{
            email = "test$_@example.com"
            password = "Test123!@#"
            name = "Test User $_"
            invitationCode = "test-code"
        } | ConvertTo-Json

        $response = Invoke-WebRequest `
            -Uri "http://localhost:3000/api/auth/register" `
            -Method POST `
            -Body $body `
            -ContentType "application/json" `
            -ErrorAction Stop

        Write-Host "Status: $($response.StatusCode)" -ForegroundColor Green
    } catch {
        Write-Host "Status: $($_.Exception.Response.StatusCode.value__)" -ForegroundColor Red
    }
    Start-Sleep -Milliseconds 500
}

# First 5 should process (may fail for other reasons, but not rate limited)
# 6th and 7th should return 429
```

---

## ✅ Security Headers Tests

### Test: Verify All Security Headers

```powershell
$response = Invoke-WebRequest -Uri "http://localhost:3000"
$headers = $response.Headers

Write-Host "`nSecurity Headers:`n" -ForegroundColor Cyan

# Check each security header
$requiredHeaders = @(
    'X-Frame-Options',
    'X-Content-Type-Options',
    'Referrer-Policy',
    'X-XSS-Protection',
    'Strict-Transport-Security',
    'Content-Security-Policy',
    'Permissions-Policy'
)

foreach ($header in $requiredHeaders) {
    if ($headers.ContainsKey($header)) {
        Write-Host "✅ $header : $($headers[$header])" -ForegroundColor Green
    } else {
        Write-Host "❌ $header : MISSING" -ForegroundColor Red
    }
}
```

### Expected Output:

```
✅ X-Frame-Options : DENY
✅ X-Content-Type-Options : nosniff
✅ Referrer-Policy : strict-origin-when-cross-origin
✅ X-XSS-Protection : 1; mode=block
✅ Strict-Transport-Security : max-age=31536000; includeSubDomains; preload
✅ Content-Security-Policy : default-src 'self'; script-src 'self' 'unsafe-inline' 'unsafe-eval'; ...
✅ Permissions-Policy : camera=(), microphone=(), geolocation=()
```

---

## ✅ Error Sanitization Tests

### Test 1: Trigger Error and Check Response

```powershell
# Send invalid data to trigger error
$body = '{"invalid": "data"}'
$response = Invoke-WebRequest `
    -Uri "http://localhost:3000/api/auth/forgot-password" `
    -Method POST `
    -Body $body `
    -ContentType "application/json" `
    -ErrorAction SilentlyContinue

$response.Content | ConvertFrom-Json

# Should see generic error message
# Should NOT see stack traces or internal details
```

### Test 2: Check Development vs Production Errors

```powershell
# In development (NODE_ENV=development)
# Should see more detailed errors

# In production (NODE_ENV=production)
# Should only see generic messages
```

---

## ✅ Middleware Rate Limiting Test

### Test: Global Rate Limiting

```powershell
# Hit any endpoint rapidly
1..70 | ForEach-Object {
    try {
        $response = Invoke-WebRequest `
            -Uri "http://localhost:3000/" `
            -Method GET `
            -ErrorAction Stop
        Write-Host "." -NoNewline -ForegroundColor Green
    } catch {
        if ($_.Exception.Response.StatusCode.value__ -eq 429) {
            Write-Host "`n❌ Rate limited at request $_" -ForegroundColor Red
            break
        }
    }
}

# Should trigger rate limit after 60 requests in 1 minute
```

---

## 🔍 Manual Testing Checklist

### Browser Testing

```markdown
□ Open http://localhost:3000/forgot-password
□ Open browser DevTools (F12)
□ Go to Network tab
□ Submit the form
□ Check request headers - should include X-CSRF-Token
□ Check response headers - should include rate limit headers
□ Submit form 4 times rapidly
□ 4th attempt should show "Too many requests" error
```

### CSRF Token in Cookies

```markdown
□ Open DevTools → Application → Cookies
□ Should see 'csrf-token' cookie
□ Should be HttpOnly
□ Should be SameSite=Strict
```

---

## 🚀 Automated Test Suite

Create this file: `apps/admin/__tests__/security.test.ts`

```typescript
import { describe, it, expect } from "@jest/globals";

describe("Security Tests", () => {
  describe("CSRF Protection", () => {
    it("should reject requests without CSRF token", async () => {
      const response = await fetch(
        "http://localhost:3000/api/auth/forgot-password",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email: "test@example.com" }),
        }
      );

      expect(response.status).toBe(403);
    });

    it("should accept requests with valid CSRF token", async () => {
      // Get token first
      const tokenResponse = await fetch("http://localhost:3000/api/auth/csrf");
      const { token } = await tokenResponse.json();

      // Make request with token
      const response = await fetch(
        "http://localhost:3000/api/auth/forgot-password",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-CSRF-Token": token,
          },
          body: JSON.stringify({ email: "test@example.com" }),
          credentials: "include",
        }
      );

      expect([200, 400]).toContain(response.status); // Not 403
    });
  });

  describe("Rate Limiting", () => {
    it("should rate limit forgot-password after 3 attempts", async () => {
      const requests = [];

      for (let i = 0; i < 5; i++) {
        requests.push(
          fetch("http://localhost:3000/api/auth/forgot-password", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ email: "test@example.com" }),
          })
        );
      }

      const responses = await Promise.all(requests);
      const statusCodes = responses.map((r) => r.status);

      expect(statusCodes.filter((s) => s === 429).length).toBeGreaterThan(0);
    });
  });

  describe("Security Headers", () => {
    it("should include all required security headers", async () => {
      const response = await fetch("http://localhost:3000");

      expect(response.headers.get("X-Frame-Options")).toBe("DENY");
      expect(response.headers.get("X-Content-Type-Options")).toBe("nosniff");
      expect(response.headers.get("Content-Security-Policy")).toBeTruthy();
      expect(response.headers.get("Strict-Transport-Security")).toBeTruthy();
    });
  });
});
```

Run tests:

```bash
npm test security.test.ts
```

---

## 📋 Test Results Template

```markdown
## Security Test Results

**Date:** ****\_****
**Tester:** ****\_****
**Environment:** Development / Staging / Production

### CSRF Protection

- [ ] Token generation works
- [ ] Requests without token rejected
- [ ] Requests with valid token accepted
- [ ] Cookie properly set (HttpOnly, SameSite)

### Rate Limiting

- [ ] Forgot password limited to 3/hour
- [ ] Registration limited to 5/hour
- [ ] Reset password limited to 5/15min
- [ ] Rate limit headers present
- [ ] 429 status returned when exceeded

### Security Headers

- [ ] All 7 headers present
- [ ] CSP properly configured
- [ ] HSTS enabled
- [ ] No missing headers

### Error Handling

- [ ] No stack traces in production
- [ ] Generic error messages only
- [ ] Errors logged server-side
- [ ] No sensitive data exposed

### Overall Status

- [ ] All tests passed
- [ ] Ready for deployment
- [ ] Issues found (list below)

**Issues/Notes:**

---

---
```

---

## 🎯 Quick Test Script

Save as `test-security.ps1`:

```powershell
Write-Host "`n🔒 HSA Security Test Suite`n" -ForegroundColor Cyan

# Test 1: Security Headers
Write-Host "Test 1: Security Headers..." -ForegroundColor Yellow
$response = Invoke-WebRequest -Uri "http://localhost:3000"
$headers = @('X-Frame-Options', 'Content-Security-Policy', 'Strict-Transport-Security')
$passed = 0
foreach ($header in $headers) {
    if ($response.Headers.ContainsKey($header)) {
        Write-Host "  ✅ $header" -ForegroundColor Green
        $passed++
    } else {
        Write-Host "  ❌ $header" -ForegroundColor Red
    }
}

# Test 2: CSRF Token
Write-Host "`nTest 2: CSRF Token..." -ForegroundColor Yellow
try {
    $csrfResponse = Invoke-WebRequest -Uri "http://localhost:3000/api/auth/csrf"
    $csrfData = $csrfResponse.Content | ConvertFrom-Json
    if ($csrfData.token) {
        Write-Host "  ✅ CSRF token generated" -ForegroundColor Green
        $passed++
    }
} catch {
    Write-Host "  ❌ CSRF token failed" -ForegroundColor Red
}

# Test 3: Rate Limiting
Write-Host "`nTest 3: Rate Limiting..." -ForegroundColor Yellow
$rateLimited = $false
for ($i = 1; $i -le 5; $i++) {
    try {
        $null = Invoke-WebRequest -Uri "http://localhost:3000/api/auth/forgot-password" `
            -Method POST `
            -Body '{"email":"test@test.com"}' `
            -ContentType "application/json" `
            -ErrorAction Stop
    } catch {
        if ($_.Exception.Response.StatusCode.value__ -eq 429) {
            $rateLimited = $true
            break
        }
    }
    Start-Sleep -Milliseconds 200
}
if ($rateLimited) {
    Write-Host "  ✅ Rate limiting active" -ForegroundColor Green
    $passed++
} else {
    Write-Host "  ⚠️  Rate limiting not triggered (may need more requests)" -ForegroundColor Yellow
}

# Summary
Write-Host "`n📊 Results: $passed/3 tests passed`n" -ForegroundColor Cyan
```

Run: `.\test-security.ps1`

---

**Remember:** Always test in a safe environment before production deployment!
