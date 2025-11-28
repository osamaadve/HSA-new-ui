# Development Best Practices

## Common Issues & Permanent Fixes

### 1. Hydration Errors

**Problem:** Server-rendered HTML doesn't match client-side React output.

**Permanent Solutions:**

#### A. Use Stable IDs

```tsx
// ❌ BAD: Random IDs cause hydration mismatch
const id = `input-${Math.random()}`;

// ✅ GOOD: Use React.useId()
const id = React.useId();
```

#### B. Client-Only Components

```tsx
// For components that must render client-side only
import { ClientOnly } from "@/lib/client-only";

<ClientOnly>
  <ComponentWithDynamicContent />
</ClientOnly>;
```

#### C. Dynamic Imports with ssr: false

```tsx
import dynamic from "next/dynamic";

const ClientComponent = dynamic(() => import("./ClientComponent"), {
  ssr: false,
});
```

---

### 2. Content Security Policy (CSP)

**Problem:** External scripts/resources blocked by strict CSP.

**Solution:** Configure `next.config.js` properly.

```js
// next.config.js
{
  key: 'Content-Security-Policy',
  value: [
    "default-src 'self'",
    "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://www.googletagmanager.com",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: https: https://www.googletagmanager.com",
    "font-src 'self' data:",
    "connect-src 'self' https://*.supabase.co wss://*.supabase.co https://www.google-analytics.com",
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'self'",
  ].join('; ')
}
```

**For Development Only:**

```js
// Disable strict CSP in development
const isDev = process.env.NODE_ENV === "development";

headers: isDev ? [] : productionSecurityHeaders;
```

---

### 3. Cache Issues (404 Errors for Webpack Chunks)

**Problem:** Stale `.next` build cache causing 404s.

**Permanent Solution:**

#### A. Add Clean Script

```json
// package.json
{
  "scripts": {
    "dev": "next dev",
    "dev:clean": "npm run clean && npm run dev",
    "clean": "rimraf .next && rimraf node_modules/.cache"
  }
}
```

#### B. Use PowerShell Script (Already exists)

```powershell
# clear-cache.ps1
Remove-Item -Recurse -Force .next -ErrorAction SilentlyContinue
Remove-Item -Recurse -Force node_modules/.cache -ErrorAction SilentlyContinue
```

**When to Clean:**

- After modifying `next.config.js`
- After modifying core UI components
- When seeing 404 errors for chunks
- After git pull with dependency changes

---

### 4. CSRF Token Issues

**Problem:** Cached CSRF tokens causing 403 errors.

**Solution:** Always use `cache: 'no-store'` for token fetches.

```tsx
// ✅ GOOD
const response = await fetch("/api/auth/csrf", { cache: "no-store" });

// ❌ BAD (Next.js caches by default)
const response = await fetch("/api/auth/csrf");
```

---

### 5. Environment-Specific Configurations

**Development vs Production:**

```js
// lib/config.ts
export const config = {
  isDevelopment: process.env.NODE_ENV === "development",
  isProduction: process.env.NODE_ENV === "production",

  // Disable strict checks in development
  security: {
    strictCSP: process.env.NODE_ENV === "production",
    enableCSRF: true,
    enableRateLimit: process.env.NODE_ENV === "production",
  },
};
```

---

## Daily Development Workflow

### Starting Development

```bash
# 1. Pull latest changes
git pull

# 2. Install/update dependencies if needed
npm install

# 3. Start with clean cache (if issues)
npm run dev:clean

# 4. Or normal start
npm run dev
```

### After Making Component Changes

1. **Save file** → Next.js auto-reloads
2. **If errors persist** → Hard refresh browser (Ctrl+Shift+R)
3. **If still broken** → Clean restart:
   ```bash
   # Stop server (Ctrl+C)
   npm run dev:clean
   ```

### Before Committing

```bash
# 1. Type check
npm run type-check

# 2. Lint
npm run lint

# 3. Test build
npm run build
```

---

## Debugging Checklist

### Hydration Errors

- [ ] Check for `Math.random()` or `Date.now()` in component render
- [ ] Verify all `useId()` hooks are used correctly
- [ ] Look for client-only APIs (window, localStorage) in render
- [ ] Wrap problematic components in `<ClientOnly>`

### 404 Errors for Static Files

- [ ] Clear `.next` folder
- [ ] Clear browser cache or use Incognito
- [ ] Restart dev server
- [ ] Check `next.config.js` for `rewrites` or `redirects`

### CSP Violations

- [ ] Update `next.config.js` CSP headers
- [ ] Restart dev server after config change
- [ ] Hard refresh browser (Ctrl+Shift+R)
- [ ] Check browser console for specific blocked resource

### CSRF 403 Errors

- [ ] Verify `cache: 'no-store'` on CSRF fetch
- [ ] Clear cookies for localhost
- [ ] Check token in header matches cookie

---

## Production Deployment Checklist

- [ ] Run `npm run build` successfully
- [ ] No TypeScript errors (`npm run type-check`)
- [ ] No ESLint warnings (`npm run lint`)
- [ ] All environment variables set
- [ ] Database migrations applied
- [ ] CSP headers configured for production domains
- [ ] CSRF tokens working in production environment

---

## Quick Fixes Reference

| Error                  | Quick Fix                               |
| ---------------------- | --------------------------------------- |
| Hydration mismatch     | Hard refresh (Ctrl+Shift+R)             |
| 404 for webpack chunks | `npm run dev:clean`                     |
| CSP violation          | Update `next.config.js`, restart server |
| CSRF 403               | Add `cache: 'no-store'` to fetch        |
| Toaster hydration      | Already fixed with `dynamic` import     |

---

## Tools

### Browser DevTools

- **React DevTools:** Debug component state/props
- **Network Tab:** Check failed requests
- **Console:** See hydration warnings early
- **Application Tab:** Clear cache/cookies

### VS Code Extensions (Recommended)

- ESLint
- Prettier
- TypeScript and JavaScript Language Features
- Error Lens (shows errors inline)

---

## Getting Help

1. **Check this document first**
2. **Search Next.js docs:** https://nextjs.org/docs
3. **Check error messages carefully** - they usually tell you what's wrong
4. **Use Incognito mode** to rule out cache issues
5. **Restart dev server** when in doubt

---

**Last Updated:** November 28, 2024  
**Maintained by:** Development Team
