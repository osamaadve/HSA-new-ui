# Cache Troubleshooting Guide

## Problem: Styles Missing After Refresh

If you see the login page without styling (plain HTML), it's a browser cache issue where old CSS file versions are being requested.

## Quick Fixes

### Option 1: Hard Refresh (Fastest) ⚡

Press `Ctrl + Shift + R` in your browser to force a complete page reload.

### Option 2: Open Browser with Cache Disabled 🌐

```powershell
cd apps/admin
npm run open
```

This opens your browser with caching disabled for development.

### Option 3: Clear Build Cache and Restart 🧹

```powershell
cd apps/admin
npm run dev:clean
```

This clears the Next.js build cache and starts the dev server fresh.

### Option 4: Manual Steps 🔧

1. Open DevTools (F12)
2. Go to **Network** tab
3. Check **"Disable cache"**
4. Refresh the page

## Prevention

### For Development

Always open the app with cache disabled:

```powershell
npm run open
```

### In Browser

Keep DevTools open with "Disable cache" checked during development.

## Understanding the Issue

Next.js generates versioned static files (e.g., `layout.css?v=1764252115877`). When you:

1. Stop the dev server
2. Clear the build cache
3. Restart the server

The version number changes, but your browser still requests the old version, resulting in 404 errors and missing styles.

## Verification

Check if the CSS file is accessible:

```powershell
curl http://localhost:3000/_next/static/css/app/layout.css -UseBasicParsing
```

If you see `StatusCode: 200` and ~65KB content, the server is working correctly - it's just a browser cache issue.

## Scripts Reference

| Command              | Description                      |
| -------------------- | -------------------------------- |
| `npm run dev`        | Start dev server normally        |
| `npm run dev:clean`  | Clear cache and start dev server |
| `npm run open`       | Open browser with cache disabled |
| `.\clear-cache.ps1`  | Clear build cache only           |
| `.\open-browser.ps1` | Open browser only                |

## Still Having Issues?

1. Close all browser windows
2. Run: `npm run dev:clean`
3. Wait for "✓ Ready" message
4. Run: `npm run open`
5. You should see styled login page

If styles still don't load, check the browser console (F12) for 404 errors on CSS files and report them.
