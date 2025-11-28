# Quick Fix Reference Guide

## 🚨 Common Errors & Instant Solutions

### Error: Hydration Mismatch

```
Warning: Prop `htmlFor` did not match. Server: "input-X" Client: "input-Y"
```

**Quick Fix:**

```bash
# Hard refresh browser
Ctrl + Shift + R  (Windows/Linux)
Cmd + Shift + R   (Mac)

# If persists, restart with clean cache
npm run dev:clean
```

**Permanent Fix:** Already implemented

- ✅ `React.useId()` in Input component
- ✅ `<Toaster />` loads client-side only
- ✅ `<ClientOnly>` wrapper available for problematic components

---

### Error: CSP Violation (Google Tag Manager)

```
Loading script 'https://www.googletagmanager.com/gtag/js' violates CSP
```

**Quick Fix:**

```bash
# 1. Restart server (config auto-reloads)
Ctrl + C
npm run dev

# 2. Hard refresh browser
Ctrl + Shift + R
```

**Status:** ✅ **PERMANENTLY FIXED**

- Environment-based CSP in `next.config.js`
- Development: Relaxed CSP (allows GTM, localhost)
- Production: Strict CSP with only necessary domains

---

### Error: 404 for Webpack Chunks

```
GET /_next/static/chunks/webpack.js 404 (Not Found)
Refused to execute script... MIME type 'text/html'
```

**Quick Fix:**

```bash
# Stop server
Ctrl + C

# Clean cache
npm run clean

# Restart
npm run dev

# Clear browser cache
Ctrl + Shift + R
```

**Prevention:**

- Use `npm run dev:clean` after pulling code
- Use `npm run dev:clean` after modifying `next.config.js`
- Always hard-refresh browser after server restarts

---

### Error: CSRF Token Mismatch (403)

```
POST /api/auth/login 403
CSRF validation failed
```

**Quick Fix:**

```bash
# Clear cookies for localhost
Browser DevTools > Application > Cookies > Delete All

# Refresh page
F5
```

**Status:** ✅ **PERMANENTLY FIXED**

- All CSRF fetches use `cache: 'no-store'`
- Token refresh implemented correctly

---

### Error: Toast Not Showing

```
Console: Toast [error]: Invalid email or password
UI: Nothing visible
```

**Status:** ✅ **PERMANENTLY FIXED**

- Toast UI fully implemented with Radix UI
- `<Toaster />` component integrated
- Styled and animated properly

---

## 🛠️ Development Commands

### Start Development

```bash
npm run dev              # Normal start
npm run dev:clean        # Start with clean cache (recommended)
npm run open             # Start and open browser
```

### Clean Cache

```bash
npm run clean            # Clean .next folder
npm run clean:all        # Clean .next + node_modules cache
```

### Code Quality

```bash
npm run lint             # Check for linting errors
npm run lint:fix         # Auto-fix linting errors
npm run type-check       # TypeScript type checking
npm run precommit        # Run before git commit
```

### Build & Test

```bash
npm run build            # Production build
npm run build:analyze    # Build with bundle analyzer
npm run test             # Run tests
npm run test:watch       # Watch mode
```

---

## 🔍 Debugging Workflow

### 1. See an Error?

1. **Read the error message** - it usually tells you what's wrong
2. **Check this guide** - look for the error pattern
3. **Try the quick fix** - usually a hard refresh or cache clear

### 2. Quick Fix Didn't Work?

```bash
# Nuclear option: Clean restart
Ctrl + C                 # Stop server
npm run clean:all        # Clean everything
npm install              # Reinstall (if needed)
npm run dev:clean        # Fresh start
```

### 3. Still Not Working?

1. **Open Incognito** - rules out browser cache
2. **Check Network tab** - see what's actually failing
3. **Check Console** - look for additional errors
4. **Check `.env.local`** - verify environment variables

---

## 📋 Pre-Commit Checklist

Before committing code:

```bash
# 1. Type check
npm run type-check

# 2. Lint
npm run lint

# 3. Try to build
npm run build

# 4. All passed? Commit!
git add .
git commit -m "Your message"
```

---

## 🎯 Best Practices (Already Implemented)

### ✅ Component Patterns

```tsx
// For stable IDs
const id = React.useId();

// For client-only components
import { ClientOnly } from "@/lib/client-only";
<ClientOnly>
  <Component />
</ClientOnly>;

// For dynamic imports
import dynamic from "next/dynamic";
const Component = dynamic(() => import("./Component"), { ssr: false });
```

### ✅ API Calls

```tsx
// Always use cache: 'no-store' for auth/csrf
await fetch("/api/auth/csrf", { cache: "no-store" });
```

### ✅ Environment Config

```tsx
// Use centralized config
import { ENV, SECURITY_CONFIG } from "@/lib/env-config";

if (ENV.isDevelopment) {
  console.log("Debug info");
}
```

---

## 📞 When All Else Fails

1. **Delete `.next` folder manually**
2. **Delete `node_modules/.cache` manually**
3. **Clear ALL browser data** for localhost
4. **Restart IDE** (sometimes TS server gets stuck)
5. **Restart computer** (last resort, but sometimes works)

---

## 📚 Additional Resources

- **Development Guide:** `DEVELOPMENT_BEST_PRACTICES.md`
- **Cache Troubleshooting:** `CACHE_TROUBLESHOOTING.md`
- **Next.js Docs:** https://nextjs.org/docs
- **React Docs:** https://react.dev

---

**Remember:**

- **90% of issues** are solved by cache clearing + hard refresh
- **9% of issues** are solved by reading error messages carefully
- **1% of issues** require actual code changes

**When in doubt: `npm run dev:clean` + hard refresh** 🔄
