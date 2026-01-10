# WAHA (WhatsApp HTTP API) Service for HSA

This directory contains the WAHA service for WhatsApp integration with the HSA ticketing system.

## Quick Start (Local Development)

### 1. Setup Environment

```bash
cd services/waha

# Copy the HSA-specific example
cp .env.hsa.example .env

# Edit .env and set your values:
# - WAHA_API_KEY: Generate with `openssl rand -hex 32`
# - WAHA_DASHBOARD_PASSWORD: Set a secure password
```

### 2. Start WAHA

```bash
# Using Docker (recommended)
docker-compose up -d

# View logs
docker-compose logs -f waha

# Stop
docker-compose down
```

### 3. Access Dashboard

- **URL**: http://localhost:3000
- **Username**: admin (or your WAHA_DASHBOARD_USERNAME)
- **Password**: Your WAHA_DASHBOARD_PASSWORD

### 4. Connect WhatsApp

1. Open http://localhost:3000
2. Create session named: `default` (WAHA Core only supports this name)
3. Scan the QR code with WhatsApp
4. Verify status shows "CONNECTED"

---

## Render Deployment (Production)

### Option A: Using Render Blueprint

1. Create a new Web Service on Render
2. Connect your GitHub repository
3. Select `services/waha` as the root directory
4. Render will auto-detect `render.yaml`
5. Set secrets in Render dashboard:
   - `WAHA_API_KEY`
   - `WAHA_DASHBOARD_PASSWORD`

### Option B: Manual Configuration

1. **New Web Service** → Docker
2. **Root Directory**: `services/waha`
3. **Environment Variables**:
   ```
   WAHA_API_KEY=your-secure-key
   WAHA_DASHBOARD_USERNAME=admin
   WAHA_DASHBOARD_PASSWORD=your-password
   WHATSAPP_HOOK_URL=https://qgzptpenxndjcsekrbur.supabase.co/functions/v1/whatsapp-webhook
   WHATSAPP_HOOK_EVENTS=message,message.ack,session.status
   WHATSAPP_DEFAULT_ENGINE=WEBJS
   WHATSAPP_START_SESSION=tenant_nojomarwa
   WHATSAPP_RESTART_ALL_SESSIONS=True
   WAHA_LOG_FORMAT=JSON
   WAHA_LOG_LEVEL=info
   ```
4. **Disk**: Add 1GB persistent disk at `/app/.sessions`

---

## Configuration for HSA Integration

### Update Admin UI Settings

After WAHA is running, configure in HSA admin:

1. Go to **Manager Settings** → **WhatsApp**
2. Set:
   - **Provider**: WAHA (Self-hosted)
   - **Server URL**: `http://localhost:3000` (local) or `https://your-waha.onrender.com` (Render)
   - **API Key**: Your `WAHA_API_KEY`
   - **Session Name**: `tenant_nojomarwa`
3. **Save** and verify connection status

### Update Supabase Secrets (Optional)

If using webhook signature verification:

```bash
npx supabase secrets set WAHA_WEBHOOK_SECRET=your-webhook-secret --project-ref qgzptpenxndjcsekrbur
```

---

## File Structure

```
services/waha/
├── .env.hsa.example    # HSA-specific env template
├── .env                # Your local configuration (gitignored)
├── docker-compose.yaml # Docker configuration
├── render.yaml         # Render.com deployment config
├── Dockerfile          # Docker build instructions
├── src/                # WAHA source code
└── README.md           # This file
```

---

## Troubleshooting

### QR Code Not Showing

- Check logs: `docker-compose logs -f waha`
- Ensure `WAHA_PRINT_QR=True` in `.env`

### Webhook Not Receiving Events

1. Verify `WHATSAPP_HOOK_URL` is correct
2. Check Supabase Edge Function logs
3. Test webhook manually: `curl -X POST <your-hook-url>`

### Session Keeps Disconnecting

- Ensure persistent disk is mounted (`/app/.sessions`)
- Check WhatsApp rate limits
- Try `WHATSAPP_DEFAULT_ENGINE=NOWEB` for more stability

---

## Security Notes

⚠️ **Never commit**:
- `.env` file (use `.env.hsa.example` as template)
- Session data (`.sessions/` folder)
- Media files (`.media/` folder)

All these are already in `.gitignore`.