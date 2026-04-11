# Vercel Deployment Troubleshooting Guide

This document captures all issues encountered during the HSA Admin Dashboard deployment to Vercel and their solutions.

---

## Table of Contents

1. [Build Configuration Issues](#1-build-configuration-issues)
2. [Node.js Version Issues](#2-nodejs-version-issues)
3. [Missing Dependencies](#3-missing-dependencies)
4. [Route Group Build Error](#4-route-group-build-error)
5. [Middleware Tenant Redirect Issue](#5-middleware-tenant-redirect-issue)
6. [CSRF Origin Validation Failure](#6-csrf-origin-validation-failure)
7. [Environment Variables](#7-environment-variables)

---

## 1. Build Configuration Issues

### Problem
Initial deployment failed due to conflicting build commands between root `vercel.json` and the Vercel dashboard settings when using a monorepo structure.

### Symptoms
- Build commands not executing correctly
- Output directory mismatches
- Install command conflicts

### Solution
1. Removed `buildCommand`, `installCommand`, `outputDirectory`, and `ignoreCommand` from root `vercel.json`
2. Configured these settings directly in Vercel Dashboard:
   - **Root Directory**: `apps/admin`
   - **Build Command**: `npm run build`
   - **Install Command**: `npm install --legacy-peer-deps`
   - **Output Directory**: `.next`

### Files Modified
- `vercel.json` (root) - Removed build-related commands
- `apps/admin/vercel.json` - Kept only headers, functions, and regions config

---

## 2. Node.js Version Issues

### Problem
Vercel rejected Node.js version 18.x as deprecated/discontinued.

### Symptoms
```
Error: Found invalid or discontinued Node.js Version: "18.x". 
Please set "engines": { "node": "24.x" } in your `package.json` file to use Node.js 24.
```

### Solution
Updated Node.js version to `20.x` in `apps/admin/package.json`:

```json
{
  "engines": {
    "node": "20.x"
  }
}
```

### Files Modified
- `apps/admin/package.json` - Updated `engines.node` to `20.x`

---

## 3. Missing Dependencies

### Problem
Build failed due to missing `@radix-ui/react-radio-group` dependency.

### Symptoms
```
Failed to compile.
Module not found: Can't resolve '@radix-ui/react-radio-group'
```

### Solution
Installed the missing dependency:

```bash
npm install @radix-ui/react-radio-group --workspace=@hsa/admin
```

### Files Modified
- `apps/admin/package.json` - Added dependency
- `package-lock.json` - Updated lockfile

---

## 4. Route Group Build Error

### Problem
Next.js 14 bug with route groups causing `ENOENT` error during build finalization.

### Symptoms
```
Error: ENOENT: no such file or directory, lstat 
'/vercel/path0/apps/admin/.next/server/app/(customer)/page_client-reference-manifest.js'
```

### Root Cause
The `app/(customer)/page.tsx` file contained a server-side redirect that caused Next.js to fail generating the client reference manifest.

### Solution
Removed the problematic `app/(customer)/page.tsx` file entirely. The redirect functionality can be handled at the middleware level.

### Files Removed
- `apps/admin/app/(customer)/page.tsx`

---

## 5. Middleware Tenant Redirect Issue

### Problem
On Vercel, unauthenticated users were being redirected to `/landing/{vercel-subdomain}`, treating the Vercel deployment URL as a tenant subdomain.

### Symptoms
- "Landing page not found" error on root URL
- API calls to `/api/public/landing-page/admin-rho-tan` returning 404
- "Tenant not found or inactive" errors in logs

### Root Cause
The middleware logic checked for `localhost`, `admin`, or `www` subdomains to skip tenant handling, but didn't account for Vercel deployment URLs (e.g., `admin-rho-tan.vercel.app`).

### Solution
Added Vercel deployment URL detection in `middleware.ts`:

```typescript
// ✅ VERCEL: Detect Vercel deployment URLs (e.g., admin-rho-tan.vercel.app)
const isVercelDeployment = hostname.includes('.vercel.app')

if (isLocalhost || isAdminSubdomain || isVercelDeployment) {
  // Handle as admin/main domain, skip tenant redirect
}
```

### Files Modified
- `apps/admin/middleware.ts` - Added `isVercelDeployment` check

---

## 6. CSRF Origin Validation Failure

### Problem
Login requests failed with "Invalid origin" CSRF validation error.

### Symptoms
```json
{
  "path": "/api/auth/login",
  "method": "POST",
  "error": "Invalid origin",
  "origin": "https://admin-rho-tan.vercel.app",
  "hasCSRFHeader": true
}
```

### Root Cause
The CSRF validation only allowed origins from `NEXT_PUBLIC_APP_URL` and `NEXT_PUBLIC_DOMAIN` environment variables, plus localhost in development. Vercel deployment URLs weren't recognized.

### Solution
1. Added helper function to detect Vercel deployment origins:

```typescript
export function isVercelDeploymentOrigin(origin: string): boolean {
  try {
    const url = new URL(origin)
    return url.hostname.endsWith('.vercel.app')
  } catch {
    return false
  }
}
```

2. Updated `validateCSRFForAPIRoute()` to allow Vercel origins:

```typescript
// Allow Vercel deployment URLs (*.vercel.app)
const isVercelOrigin = origin ? isVercelDeploymentOrigin(origin) : false

if (origin && !isVercelOrigin && !verifyOrigin(origin, allowedOrigins)) {
  return { valid: false, error: 'Invalid origin' }
}
```

### Files Modified
- `apps/admin/lib/security/csrf.ts` - Added Vercel origin detection

---

## 7. Environment Variables

### Problem
Build and runtime failures due to missing environment variables.

### Required Environment Variables

Configure these in Vercel Dashboard → Settings → Environment Variables:

| Variable | Description | Environments |
|----------|-------------|--------------|
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase project URL | Production, Preview, Development |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase anonymous key | Production, Preview, Development |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase service role key | Production, Preview, Development |
| `NEXT_PUBLIC_APP_NAME` | Application name | Production, Preview, Development |
| `NEXT_PUBLIC_DOMAIN` | Production domain | Production |
| `GEMINI_API_KEY` | Google Gemini API key (if using AI features) | Production, Preview, Development |

### Solution
1. Added all required environment variables via Vercel Dashboard
2. Ensured `NEXT_PUBLIC_SUPABASE_URL` was set for all environments (Production, Preview, Development)

---

## Vercel Dashboard Configuration Summary

### Project Settings

| Setting | Value |
|---------|-------|
| Framework Preset | Next.js |
| Root Directory | `apps/admin` |
| Build Command | `npm run build` |
| Install Command | `npm install --legacy-peer-deps` |
| Output Directory | `.next` |
| Node.js Version | 20.x |

### GitHub Integration

- **Repository**: Connected via GitHub integration
- **Branch**: `main` (auto-deploy on push)
- **Build Trigger**: Automatic on push to main branch

---

## Deployment Checklist

Before deploying, verify:

- [ ] All environment variables set in Vercel Dashboard
- [ ] Node.js version is 20.x in `package.json`
- [ ] No conflicting build commands in `vercel.json`
- [ ] Root Directory set to `apps/admin`
- [ ] All dependencies installed and committed
- [ ] No route group pages with server-side redirects

---

## Quick Fix Commands

```bash
# Install missing dependency
npm install <package-name> --workspace=@hsa/admin

# Commit and push to trigger new deployment
git add .
git commit -m "fix: <description>"
git push origin main
```

---

## Useful Links

- [Vercel Dashboard](https://vercel.com/ammar-it7s-projects/admin)
- [Deployment Logs](https://vercel.com/ammar-it7s-projects/admin/logs)
- [Next.js on Vercel Docs](https://vercel.com/docs/frameworks/nextjs)
- [Vercel Monorepo Guide](https://vercel.com/docs/monorepos)

---

*Document created: March 9, 2026*
*Last updated: March 9, 2026*
