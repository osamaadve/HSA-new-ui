# Docling Document Parsing Service

A FastAPI service that converts PDF, DOCX, PPTX documents to Markdown for RAG ingestion.

## Features

- **Document Parsing**: PDF, DOCX, PPTX, HTML, images
- **Markdown Export**: Clean markdown output for RAG chunking
- **Health Check**: `/health` endpoint for monitoring

## Local Development

```bash
# Create virtual environment
python -m venv venv
venv\Scripts\activate  # Windows
source venv/bin/activate  # Linux/Mac

# Install dependencies
pip install -r requirements.txt

# Run server
python main.py
# Or
uvicorn main:app --reload --port 8000
```

## Deploy to Render (Free Tier)

### Option 1: Deploy from Dashboard

1. Go to [render.com](https://render.com) and create an account
2. Click **New** → **Web Service**
3. Connect your GitHub repo (or use public repo URL)
4. Configure:
   - **Root Directory**: `services/docling`
   - **Environment**: Docker
   - **Plan**: Free
5. Click **Create Web Service**

### Option 2: Deploy with Blueprint

1. Push this code to a GitHub repository
2. In Render dashboard, click **New** → **Blueprint**
3. Connect your repo and select the `services/docling` directory
4. Render will auto-detect `render.yaml`

### After Deployment

1. Copy your Render URL: `https://your-service.onrender.com`
2. Set in Supabase:
   ```bash
   supabase secrets set DOCLING_SERVICE_URL=https://your-service.onrender.com
   ```
3. Redeploy edge functions to pick up the new secret
   ```bash
   supabase functions deploy ingest-document
   ```

## API Endpoints

| Endpoint  | Method | Description                |
| --------- | ------ | -------------------------- |
| `/`       | GET    | Service info               |
| `/health` | GET    | Health check               |
| `/parse`  | POST   | Parse document to Markdown |

### Parse Document

```bash
curl -X POST https://your-service.onrender.com/parse \
  -F "file=@document.pdf"
```

**Response:**

```json
{
  "success": true,
  "markdown": "# Document Title\n\nContent...",
  "metadata": {
    "filename": "document.pdf",
    "file_type": "application/pdf",
    "size_bytes": 12345
  }
}
```

## Notes

- **Cold starts**: Free tier sleeps after 15 minutes of inactivity. First request may take ~30 seconds.
- **Memory**: Docling requires significant memory. Very large documents may fail on free tier.
- **Rate limits**: Free tier has limited bandwidth. For production, consider paid plans.
