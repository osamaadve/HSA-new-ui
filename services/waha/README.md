# WAHA (WhatsApp HTTP API) Service

WhatsApp integration service using WAHA Docker.

## Quick Start

```bash
# Start WAHA
docker-compose up -d

# View logs
docker-compose logs -f waha

# Stop
docker-compose down
```

## Configuration

Edit `.env` file before starting:

```env
WAHA_API_KEY=your-secret-api-key
SUPABASE_FUNCTION_URL=https://your-project.supabase.co/functions/v1/whatsapp-webhook
```

## Endpoints

| Endpoint | Description |
|----------|-------------|
| `http://localhost:3000` | WAHA Dashboard |
| `http://localhost:3000/api/sessions` | Session management |
| `http://localhost:3000/api/sendText` | Send messages |

## Session Setup

1. Open http://localhost:3000
2. Create session named: `nojomarwa`
3. Scan QR code with WhatsApp
4. Verify status shows "CONNECTED"

## Webhook Events

WAHA will send these events to your Supabase function:
- `message` - New incoming message
- `message.ack` - Delivery status update
- `session.status` - Connection status change
