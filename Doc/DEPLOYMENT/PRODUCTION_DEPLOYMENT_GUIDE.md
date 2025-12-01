# HSA System - Production Deployment Guide

## ⚠️ IMPORTANT: Security Assessment

**Status:** ❌ **NOT READY FOR PRODUCTION**  
**Required Work:** 2-3 weeks of security hardening  
**Risk Level:** 🔴 HIGH without critical fixes

**See:** `SECURITY_AUDIT_REPORT.md` for complete analysis

---

## Pre-Deployment Checklist

### 🔴 BLOCKERS (Must Complete)

```bash
# 1. Implement rate limiting
□ Install rate-limiter: lib/security/rate-limiter.ts (provided)
□ Add to middleware
□ Test on all auth endpoints

# 2. Add CSRF protection
□ Install CSRF module: lib/security/csrf.ts (provided)
□ Add to API routes
□ Update client-side requests

# 3. Fix next.config.js
□ Remove hardcoded 'development' build ID
□ Remove SUPABASE_SERVICE_ROLE_KEY from client env
□ Add complete security headers (see report)

# 4. Add file upload validation
□ Implement file type checking
□ Add file size limits
□ Scan for malware

# 5. Sanitize error messages
□ Review all API error responses
□ Remove stack traces in production
□ Use generic error messages
```

### 🟡 HIGH PRIORITY (Strongly Recommended)

```bash
□ Configure session timeout
□ Add account lockout (3-5 failed attempts)
□ Implement CAPTCHA (after 3 failures)
□ Enhance audit logging
□ Set up monitoring/alerts
□ Configure HTTP-only cookies properly
```

---

## Environment Variables

### Required for Production

```bash
# Supabase (NEVER commit these!)
NEXT_PUBLIC_SUPABASE_URL=https://YOUR_PROJECT.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=YOUR_ANON_KEY
SUPABASE_SERVICE_ROLE_KEY=YOUR_SERVICE_KEY  # ⚠️ SERVER ONLY

# App Configuration
NEXT_PUBLIC_APP_URL=https://yourdomain.com
NEXT_PUBLIC_DOMAIN=yourdomain.com
NEXT_PUBLIC_ENVIRONMENT=production
NODE_ENV=production

# Security
NEXTAUTH_SECRET=YOUR_RANDOM_SECRET_HERE  # Generate with: openssl rand -base64 32
NEXTAUTH_URL=https://yourdomain.com

# Optional but recommended
SENTRY_DSN=YOUR_SENTRY_DSN  # Error tracking
NEXT_PUBLIC_ANALYTICS_ID=YOUR_GA_ID
```

### Generating Secrets

```bash
# Generate NEXTAUTH_SECRET
openssl rand -base64 32

# Generate CSRF secret
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

---

## Next.js Configuration Changes

### Update `next.config.js`

```javascript
/** @type {import('next').NextConfig} */
const nextConfig = {
  // ✅ FIX: Dynamic build ID for production
  generateBuildId: async () => {
    if (process.env.NODE_ENV === "production") {
      return (
        process.env.VERCEL_GIT_COMMIT_SHA ||
        process.env.BUILD_ID ||
        Date.now().toString()
      );
    }
    return "development";
  },

  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "**.supabase.com",
      },
      {
        protocol: "https",
        hostname: "avatars.githubusercontent.com",
      },
    ],
  },

  // ✅ FIX: Remove sensitive keys from client
  env: {
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    // ❌ REMOVED: SUPABASE_SERVICE_ROLE_KEY (use server-side only)
  },

  // ✅ Enhanced security headers
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-XSS-Protection", value: "1; mode=block" },
          {
            key: "Strict-Transport-Security",
            value: "max-age=31536000; includeSubDomains; preload",
          },
          {
            key: "Content-Security-Policy",
            value: [
              "default-src 'self'",
              "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://www.googletagmanager.com",
              "style-src 'self' 'unsafe-inline'",
              "img-src 'self' data: https:",
              "font-src 'self' data:",
              "connect-src 'self' https://*.supabase.co wss://*.supabase.co",
              "frame-ancestors 'none'",
              "base-uri 'self'",
              "form-action 'self'",
            ].join("; "),
          },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=()",
          },
        ],
      },
    ];
  },

  async rewrites() {
    return [
      {
        source: "/api/supabase/:path*",
        destination: `${process.env.NEXT_PUBLIC_SUPABASE_URL}/:path*`,
      },
    ];
  },
};

module.exports = nextConfig;
```

---

## Database Setup

### 1. Run Migrations

```bash
# Apply all migrations to production database
npx supabase db push --linked

# Verify RLS policies are enabled
# Check: supabase/migrations/20240101000002_rls_policies.sql
```

### 2. Verify Security

```sql
-- Check RLS is enabled on all tables
SELECT schemaname, tablename, rowsecurity
FROM pg_tables
WHERE schemaname NOT IN ('pg_catalog', 'information_schema')
AND rowsecurity = false;  -- Should return 0 rows

-- Verify tenant isolation
SELECT * FROM public.tenants WHERE status = 'active';

-- Test RLS policies work
SET ROLE authenticated;
SELECT * FROM users;  -- Should only see current user
```

---

## Deployment Steps

### Option 1: Vercel (Recommended)

```bash
# 1. Install Vercel CLI
npm i -g vercel

# 2. Login
vercel login

# 3. Link project
vercel link

# 4. Set environment variables
vercel env add NEXT_PUBLIC_SUPABASE_URL
vercel env add NEXT_PUBLIC_SUPABASE_ANON_KEY
vercel env add SUPABASE_SERVICE_ROLE_KEY
vercel env add NEXTAUTH_SECRET
# ... add all required vars

# 5. Deploy
vercel --prod
```

### Option 2: Docker

```dockerfile
# Dockerfile
FROM node:18-alpine AS base

# Install dependencies only when needed
FROM base AS deps
RUN apk add --no-cache libc6-compat
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

# Rebuild the source code only when needed
FROM base AS builder
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .

ENV NEXT_TELEMETRY_DISABLED 1

RUN npm run build

# Production image
FROM base AS runner
WORKDIR /app

ENV NODE_ENV production
ENV NEXT_TELEMETRY_DISABLED 1

RUN addgroup --system --gid 1001 nodejs
RUN adduser --system --uid 1001 nextjs

COPY --from=builder /app/public ./public
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static

USER nextjs

EXPOSE 3000

ENV PORT 3000

CMD ["node", "server.js"]
```

```bash
# Build and run
docker build -t hsa-admin .
docker run -p 3000:3000 --env-file .env.production hsa-admin
```

---

## Post-Deployment

### 1. Health Checks

```bash
# Test endpoints
curl https://yourdomain.com/api/health

# Test rate limiting
for i in {1..10}; do curl https://yourdomain.com/api/auth/login; done

# Test CSRF protection
curl -X POST https://yourdomain.com/api/tickets
# Should return 403 without CSRF token
```

### 2. Security Scanning

```bash
# Install security tools
npm install -g snyk

# Scan for vulnerabilities
npm audit
snyk test

# Fix issues
npm audit fix
```

### 3. Performance Monitoring

- Set up Sentry for error tracking
- Configure Google Analytics
- Monitor Supabase usage
- Set up uptime monitoring (UptimeRobot, Pingdom)

### 4. Backup Strategy

```bash
# Automated Supabase backups are enabled by default
# Additional backup via pg_dump:
pg_dump -h db.PROJECT.supabase.co \
  -U postgres \
  -d postgres \
  --clean --if-exists \
  > backup-$(date +%Y%m%d).sql
```

---

## Rollback Plan

### If deployment fails:

```bash
# Vercel
vercel rollback

# Docker
docker stop hsa-admin
docker run -p 3000:3000 hsa-admin:previous-tag

# Database
psql -h db.PROJECT.supabase.co -U postgres -d postgres < backup-YYYYMMDD.sql
```

---

## Monitoring & Alerts

### Set up alerts for:

1. **High error rates** (> 1% of requests)
2. **Slow response times** (> 2s p95)
3. **Rate limit violations** (monitor suspicious IPs)
4. **Failed authentication attempts** (> 10/min from single IP)
5. **Database connection errors**
6. **Low disk space** (< 10% free)

### Recommended Tools

- **Error Tracking:** Sentry
- **APM:** Vercel Analytics, New Relic
- **Uptime:** UptimeRobot, Pingdom
- **Logs:** Logtail, Papertrail

---

## Security Incident Response

### If you detect a breach:

1. **Immediate Actions:**

   - Revoke all auth tokens
   - Reset Supabase service role key
   - Enable maintenance mode
   - Collect logs

2. **Investigation:**

   - Review audit logs
   - Check database for unauthorized changes
   - Analyze access patterns
   - Identify attack vector

3. **Remediation:**

   - Fix vulnerability
   - Deploy patch
   - Force password reset for affected users
   - Notify affected parties

4. **Post-Incident:**
   - Document incident
   - Update security measures
   - Conduct security review
   - Implement additional monitoring

---

## Compliance Checklist

### GDPR (if applicable)

- [ ] Data processing agreement with Supabase
- [ ] Privacy policy updated
- [ ] Cookie consent implemented
- [ ] Data export functionality
- [ ] Data deletion functionality
- [ ] Data breach notification process

### SOC 2 (if applicable)

- [ ] Access control documented
- [ ] Audit logs enabled
- [ ] Encryption at rest and in transit
- [ ] Incident response plan
- [ ] Regular security assessments

---

## Estimated Timeline

### Week 1: Critical Security

- Days 1-2: Rate limiting + CSRF
- Days 3-4: Config fixes + headers
- Day 5: Testing

### Week 2: Production Hardening

- Days 1-2: File upload + validation
- Days 3-4: Session management + audit logging
- Day 5: Security testing

### Week 3: Deployment & Launch

- Days 1-2: Staging deployment + testing
- Days 3-4: Production deployment
- Day 5: Monitoring + documentation

---

## Support

For questions or issues during deployment:

1. Check `SECURITY_AUDIT_REPORT.md`
2. Review Supabase documentation
3. Contact development team
4. Escalate security issues immediately

---

**Last Updated:** November 27, 2025  
**Version:** 1.0.0  
**Status:** Pre-Production
