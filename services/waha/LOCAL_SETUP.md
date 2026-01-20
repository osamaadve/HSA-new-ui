# WAHA Local Development Setup - Complete Guide

This is a **step-by-step guide** to set up WAHA locally after restarting your laptop.
Follow these steps in order every time you need to start fresh.

---

## Prerequisites (One-Time Setup)

- ✅ Docker Desktop installed with **Hyper-V backend** (not WSL2)
- ✅ ngrok installed and configured with authtoken
- ✅ Access to Supabase SQL Editor

---

# 🚀 QUICK START (Every Time You Restart)

## Step 1: Start Docker Desktop

1. Open **Docker Desktop** application
2. Wait for it to fully start (whale icon in system tray is stable)

---

## Step 2: Start WAHA Container

Open PowerShell and run:

```powershell
cd d:\Projects\Web\HSA\services\waha
docker compose up -d
```

**Verify it's running:**
```powershell
docker compose ps
```

You should see `waha-waha-1` with status `Up`.

---

## Step 3: Start ngrok Tunnel

Open a **new PowerShell window** (keep it open!) and run:

```powershell
ngrok http 3005
```

**Copy the public URL** from the output, it looks like:
```
Forwarding    https://xxxx-xxxx-xxxx.ngrok-free.app -> http://localhost:3005
```

⚠️ **IMPORTANT:** Keep this window open! Closing it stops the tunnel.

---

## Step 4: Update Database with ngrok URL

1. Open **Supabase SQL Editor**: https://supabase.com/dashboard/project/qgzptpenxndjcsekrbur/sql

2. Run this SQL (replace `YOUR_NGROK_URL` with your actual ngrok URL):

```sql
UPDATE tenant_nojomarwa.messaging_channels
SET 
    config = jsonb_set(
        jsonb_set(
            COALESCE(config, '{}'::jsonb),
            '{waha_server_url}',
            '"https://YOUR_NGROK_URL.ngrok-free.app"'::jsonb
        ),
        '{waha_api_key}',
        '"7f3a9c2d8e1b6f4a5c0d9e8b7a6f5c4d3e2b1a0f9e8d7c6b5a4f3e2d1c0b9a8f"'::jsonb
    ),
    provider_type = 'waha',
    session_name = 'default',
    is_enabled = true,
    updated_at = now()
WHERE channel_type = 'whatsapp';
```

3. Verify the update:

```sql
SELECT 
    config->>'waha_server_url' as waha_url,
    session_name,
    is_enabled
FROM tenant_nojomarwa.messaging_channels
WHERE channel_type = 'whatsapp';
```

---

## Step 5: Update WAHA .env File (Optional)

If you want the `.env` to match your new ngrok URL:

1. Open `d:\Projects\Web\HSA\services\waha\.env`
2. Update line 58:
```
WAHA_BASE_URL=https://YOUR_NGROK_URL.ngrok-free.app
```
3. Restart WAHA:
```powershell
cd d:\Projects\Web\HSA\services\waha
docker compose restart
```

---

## Step 6: Configure WAHA Session (First Time or After Session Reset)

1. Open WAHA Dashboard: **http://localhost:3005/dashboard**

2. Login:
   - **Username:** `admin`
   - **Password:** `HSA_Waha_2026_Secure!`

3. Go to **Sessions** → Click **+ Start New Session**

4. Fill in the session configuration:

### 🖥️ Session
| Field | Value |
|-------|-------|
| **Name** | `default` |
| **Server** | (leave empty) |

### 🏭 Engine Settings
| Field | Value |
|-------|-------|
| **Engine** | `WEBJS` |

### 🔄 Webhooks
| Field | Value |
|-------|-------|
| **URL** | `https://qgzptpenxndjcsekrbur.supabase.co/functions/v1/whatsapp-webhook` |
| **Events** | ✅ `session.status`, ✅ `message`, ✅ `message.ack` |
| **Retries Attempts** | `3` |
| **Delay, seconds** | `5` |

### Custom Headers (Click + to add)
| Key | Value |
|-----|-------|
| `Authorization` | `Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InFnenB0cGVueG5kamNzZWtyYnVyIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NjQwNzYzNTIsImV4cCI6MjA3OTY1MjM1Mn0.c0FbuYEqXzZFxonWkduFT-sRNDNUBJtdU47BTO0X35g` |

5. Click **Start** button

6. **Scan QR Code** with your WhatsApp app:
   - Open WhatsApp on your phone
   - Go to Settings → Linked Devices → Link a Device
   - Scan the QR code shown in WAHA dashboard

---

## Step 7: Verify Everything Works

1. **Check session status** in WAHA dashboard - should show "WORKING"

2. **Send a test message** to your WhatsApp number

3. **Check admin panel** WhatsApp configuration dialog

---

# 📋 CREDENTIALS REFERENCE

| Service | Username | Password/Key |
|---------|----------|--------------|
| WAHA Dashboard | `admin` | `HSA_Waha_2026_Secure!` |
| WAHA API Key | - | `7f3a9c2d8e1b6f4a5c0d9e8b7a6f5c4d3e2b1a0f9e8d7c6b5a4f3e2d1c0b9a8f` |
| Supabase Project | - | `qgzptpenxndjcsekrbur` |

---

# 🏗️ ARCHITECTURE

```
┌─────────────────────┐
│   Your Browser      │
│  localhost:3005     │──────▶ WAHA Dashboard
└─────────────────────┘
         │
         ▼
┌─────────────────────┐       ┌─────────────────────┐
│   Admin Panel       │       │   WAHA Docker       │
│   (Next.js)         │──────▶│   localhost:3005    │
│   localhost:3000    │       │   (via ngrok)       │
└─────────────────────┘       └─────────────────────┘
         │                             │
         ▼                             ▼ webhooks
┌─────────────────────┐       ┌─────────────────────┐
│   Supabase Cloud    │◀──────│   WhatsApp Phone    │
│   Edge Functions    │       │   (Your Device)     │
└─────────────────────┘       └─────────────────────┘
         │
         ▼ sends messages via ngrok URL
┌─────────────────────┐
│   WAHA (ngrok)      │
│   Public URL        │
└─────────────────────┘
```

### Data Flow:
1. **Incoming messages:** WhatsApp → WAHA → Webhook → Supabase Edge Functions
2. **Outgoing messages:** Supabase Edge Functions → ngrok URL → WAHA → WhatsApp
3. **Admin Panel:** Reads config from database, calls WAHA via ngrok URL

---

# 🔧 COMMON COMMANDS

### Start WAHA
```powershell
cd d:\Projects\Web\HSA\services\waha
docker compose up -d
```

### Stop WAHA
```powershell
cd d:\Projects\Web\HSA\services\waha
docker compose down
```

### View Logs
```powershell
cd d:\Projects\Web\HSA\services\waha
docker compose logs -f waha
```

### Restart WAHA
```powershell
cd d:\Projects\Web\HSA\services\waha
docker compose restart
```

### Check ngrok Status
```powershell
# In PowerShell, query ngrok API
(Invoke-RestMethod -Uri "http://localhost:4040/api/tunnels").tunnels[0].public_url
```

---

# ❗ TROUBLESHOOTING

### WAHA not starting
```powershell
# Check Docker is running
docker info

# Check container logs
docker compose logs waha
```

### ngrok not connecting
```powershell
# Verify authtoken is set
ngrok config check

# If not set, add your authtoken
ngrok config add-authtoken YOUR_AUTHTOKEN
```

### Session not connecting
1. Delete the session in WAHA dashboard
2. Create a new session with the configuration above
3. Scan QR code again

### Webhook not receiving messages
1. Check webhook URL is correct in WAHA session
2. Verify Authorization header is set
3. Check Supabase Edge Function logs

### 401 Unauthorized errors
- Verify API key matches between `.env` and database

---

# 📁 RELATED FILES

| File | Purpose |
|------|---------|
| `services/waha/docker-compose.yaml` | Docker configuration |
| `services/waha/.env` | WAHA environment variables |
| `supabase/update_waha_local.sql` | Database update script |
| `supabase/functions/whatsapp-webhook/` | Incoming message handler |
| `supabase/functions/whatsapp-send/` | Outgoing message handler |

---

# 🔐 SECURITY NOTES

- ngrok URLs are temporary and change each restart
- Keep ngrok window open while developing
- Never commit ngrok URLs to git
- For production, use Render deployment instead
