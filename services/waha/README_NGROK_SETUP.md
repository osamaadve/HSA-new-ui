# WAHA + Ngrok Setup Guide

## Quick Start

### 1. Start WAHA Service
```powershell
docker compose up -d
```

### 2. Start Ngrok Tunnel
```powershell
ngrok http 3005 --log=stdout
```

### 3. Update Tenant Configuration

**Option A: Automated (Recommended)**
```powershell
# For tenant_taiz
.\update_ngrok_url.ps1 -Tenant taiz

# For tenant_nojomarwa
.\update_ngrok_url.ps1 -Tenant nojomarwa
```

**Option B: Manual**
1. Get ngrok URL:
   ```powershell
   (Invoke-RestMethod -Uri "http://localhost:4040/api/tunnels").tunnels[0].public_url
   ```

2. Run the generated SQL in Supabase SQL Editor

### 4. Verify Connection

- Open your admin panel: `http://localhost:3000`
- Navigate to: Tenants → [Your Tenant] → Integrations tab
- WhatsApp should show "متصل" (Connected) status

## Troubleshooting

### WhatsApp shows "غير متصل" (Disconnected)

1. **Check WAHA is running:**
   ```powershell
   docker compose ps
   ```

2. **Check ngrok is running:**
   ```powershell
   curl http://localhost:4040/api/tunnels
   ```

3. **Verify database configuration:**
   ```sql
   SELECT 
       config->>'waha_server_url' as waha_url,
       is_enabled
   FROM tenant_taiz.messaging_channels
   WHERE channel_type = 'whatsapp';
   ```

4. **Check WAHA logs:**
   ```powershell
   docker compose logs -f waha
   ```

### 401 Webhook Errors

If you see `Error sending POST request: 'Request failed with status code 401'` in WAHA logs:

1. The tenant has WAHA configured but webhook secret doesn't match
2. Run the unlink script for that tenant:
   ```sql
   -- See: unlink_waha_nojomarwa.sql
   ```

### Ngrok URL Changed

Ngrok free tier URLs expire after 2 hours. When this happens:

1. Restart ngrok: `ngrok http 3005 --log=stdout`
2. Run: `.\update_ngrok_url.ps1 -Tenant taiz`
3. Execute the generated SQL in Supabase

## Service URLs

- **WAHA Local**: http://localhost:3005
- **Ngrok Dashboard**: http://localhost:4040
- **Admin Panel**: http://localhost:3000

## Files

- `configure_waha_taiz.sql` - Initial setup for tenant_taiz
- `unlink_waha_nojomarwa.sql` - Disable WAHA for tenant_nojomarwa
- `update_ngrok_url.ps1` - Automated ngrok URL updater
- `docker-compose.yml` - WAHA service configuration
