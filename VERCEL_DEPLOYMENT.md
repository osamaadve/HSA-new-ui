# HSA Admin Dashboard - Vercel Deployment Guide

## Prerequisites

1. **Vercel Account**: Create an account at [vercel.com](https://vercel.com)
2. **Supabase Project**: Ensure your Supabase project is set up and running
3. **Git Repository**: Push your code to GitHub/GitLab/Bitbucket

## Quick Deploy

### Option 1: Vercel CLI
```bash
# Install Vercel CLI
npm i -g vercel

# Login to Vercel
vercel login

# Deploy from project root
cd d:\Projects\Web\HSA
vercel
```

### Option 2: Vercel Dashboard
1. Go to [vercel.com/new](https://vercel.com/new)
2. Import your Git repository
3. Configure as follows:
   - **Framework Preset**: Next.js
   - **Root Directory**: `apps/admin`
   - **Build Command**: `npm run build`
   - **Output Directory**: `.next`
   - **Install Command**: `npm install`

## Required Environment Variables

Configure these in Vercel Dashboard → Project Settings → Environment Variables:

| Variable | Required | Description |
|----------|----------|-------------|
| `NEXT_PUBLIC_SUPABASE_URL` | ✅ | Your Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | ✅ | Supabase anonymous/public key |
| `SUPABASE_SERVICE_ROLE_KEY` | ✅ | Supabase service role key (server-side only) |
| `NEXT_PUBLIC_APP_URL` | ✅ | Your Vercel deployment URL |
| `NEXT_PUBLIC_DOMAIN` | ✅ | Your domain without protocol |
| `NEXT_PUBLIC_APP_NAME` | ❌ | App display name |
| `NEXT_PUBLIC_ENVIRONMENT` | ❌ | Set to `production` |
| `NEXTAUTH_SECRET` | ❌ | Random secret for auth (if using NextAuth) |
| `NEXTAUTH_URL` | ❌ | Same as NEXT_PUBLIC_APP_URL |

### Getting Supabase Keys
1. Go to your [Supabase Dashboard](https://supabase.com/dashboard)
2. Select your project
3. Navigate to Settings → API
4. Copy the **Project URL** → `NEXT_PUBLIC_SUPABASE_URL`
5. Copy the **anon/public** key → `NEXT_PUBLIC_SUPABASE_ANON_KEY`
6. Copy the **service_role** key → `SUPABASE_SERVICE_ROLE_KEY`

## Project Structure

```
HSA/
├── apps/
│   └── admin/          # ← Deploy this app
│       ├── vercel.json # App-specific Vercel config
│       └── .vercelignore
├── vercel.json         # Root Vercel config (monorepo)
├── .vercelignore       # Files to exclude from deployment
└── supabase/           # Backend (not deployed to Vercel)
```

## Build Configuration

The project uses:
- **Framework**: Next.js 14.2.18
- **Node.js**: ≥18.0.0
- **Package Manager**: npm
- **Build Tool**: Turborepo (optional for monorepo builds)

## Deployment Regions

Default region is `iad1` (Washington, D.C., USA). Change in `vercel.json` if needed:
- `iad1` - Washington, D.C., USA (default)
- `sfo1` - San Francisco, USA
- `fra1` - Frankfurt, Germany
- `sin1` - Singapore

## Post-Deployment Checklist

- [ ] Verify environment variables are set correctly
- [ ] Test login/authentication flow
- [ ] Verify Supabase connection works
- [ ] Check that API routes respond correctly
- [ ] Test real-time features (if any)
- [ ] Verify CSP headers are working
- [ ] Check mobile responsiveness
- [ ] Monitor function execution times

## Troubleshooting

### Build Fails
1. Check build logs in Vercel Dashboard
2. Ensure all environment variables are set
3. Try local build: `cd apps/admin && npm run build`

### 500 Errors on API Routes
1. Check function logs in Vercel Dashboard
2. Verify `SUPABASE_SERVICE_ROLE_KEY` is set
3. Check Supabase connection string

### Authentication Issues
1. Verify `NEXT_PUBLIC_APP_URL` matches your deployment URL
2. Check Supabase Auth settings allow your domain
3. Add your Vercel domain to Supabase → Authentication → URL Configuration

### CORS Issues
1. Add your Vercel domain to Supabase allowed origins
2. Check CSP headers in `next.config.js`

## Custom Domain Setup

1. Go to Vercel Dashboard → Project → Settings → Domains
2. Add your custom domain
3. Update DNS records as instructed
4. Update environment variables:
   - `NEXT_PUBLIC_APP_URL=https://yourdomain.com`
   - `NEXT_PUBLIC_DOMAIN=yourdomain.com`
5. Update Supabase Auth redirect URLs

## Security Notes

- ⚠️ Never expose `SUPABASE_SERVICE_ROLE_KEY` to the client
- ✅ All sensitive keys should be server-side only
- ✅ HTTPS is enforced automatically by Vercel
- ✅ Security headers are configured in `next.config.js`
