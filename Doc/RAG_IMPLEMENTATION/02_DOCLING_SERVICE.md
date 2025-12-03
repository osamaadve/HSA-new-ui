# 🔧 Docling Service Setup

**Step 2 of 7** | Estimated Time: 2-3 hours

---

## What is Docling?

Docling is a document parsing library that converts various file formats to clean Markdown:

| Input Format | Support                 |
| ------------ | ----------------------- |
| PDF          | ✅ Full (including OCR) |
| DOCX/DOC     | ✅ Full                 |
| PPTX/PPT     | ✅ Full                 |
| HTML         | ✅ Full                 |
| Markdown     | ✅ Pass-through         |
| Images       | ✅ OCR extraction       |

---

## Project Structure

```
docling-service/
├── Dockerfile
├── requirements.txt
├── main.py
└── README.md
```

---

## Files to Create

### requirements.txt

```text
fastapi==0.109.0
uvicorn[standard]==0.27.0
python-multipart==0.0.6
docling==2.15.0
python-dotenv==1.0.0
```

### Dockerfile

```dockerfile
FROM python:3.11-slim

WORKDIR /app

# Install system dependencies for OCR
RUN apt-get update && apt-get install -y --no-install-recommends \
    tesseract-ocr \
    tesseract-ocr-ara \
    tesseract-ocr-eng \
    poppler-utils \
    libmagic1 \
    && rm -rf /var/lib/apt/lists/*

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY main.py .

EXPOSE 8000

HEALTHCHECK --interval=30s --timeout=10s --start-period=5s --retries=3 \
    CMD curl -f http://localhost:8000/health || exit 1

CMD ["uvicorn", "main:app", "--host", "0.0.0.0", "--port", "8000"]
```

### main.py

```python
"""
Docling Document Parsing Service
Converts PDF, DOCX, PPTX, HTML to Markdown for RAG
"""

import os
import tempfile
import logging
from typing import Optional
from fastapi import FastAPI, UploadFile, File
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

app = FastAPI(
    title="Docling Document Parser",
    description="Convert documents to Markdown for RAG",
    version="1.0.0"
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

_converter = None

def get_converter():
    global _converter
    if _converter is None:
        from docling.document_converter import DocumentConverter
        _converter = DocumentConverter()
        logger.info("Docling initialized")
    return _converter


class ParseResponse(BaseModel):
    success: bool
    markdown: Optional[str] = None
    metadata: Optional[dict] = None
    error: Optional[str] = None


@app.get("/health")
async def health():
    return {"status": "healthy", "version": "1.0.0"}


@app.post("/parse", response_model=ParseResponse)
async def parse_document(file: UploadFile = File(...)):
    if not file.filename:
        return ParseResponse(success=False, error="No filename")

    ext = os.path.splitext(file.filename)[1].lower()
    supported = {'.pdf', '.docx', '.doc', '.pptx', '.ppt', '.html', '.htm', '.md', '.txt'}

    if ext not in supported:
        return ParseResponse(success=False, error=f"Unsupported: {ext}")

    try:
        with tempfile.NamedTemporaryFile(delete=False, suffix=ext) as tmp:
            content = await file.read()
            tmp.write(content)
            tmp_path = tmp.name

        converter = get_converter()
        result = converter.convert(tmp_path)
        markdown = result.document.export_to_markdown()

        metadata = {
            "filename": file.filename,
            "file_type": ext,
            "file_size": len(content),
        }

        if hasattr(result.document, 'pages'):
            metadata["page_count"] = len(result.document.pages)

        logger.info(f"Converted: {file.filename} -> {len(markdown)} chars")

        return ParseResponse(success=True, markdown=markdown, metadata=metadata)

    except Exception as e:
        logger.error(f"Failed: {file.filename}: {e}")
        return ParseResponse(success=False, error=str(e))
    finally:
        try:
            os.unlink(tmp_path)
        except:
            pass


@app.get("/")
async def root():
    return {
        "service": "Docling Parser",
        "endpoints": {"/parse": "POST", "/health": "GET"},
        "formats": ["PDF", "DOCX", "PPTX", "HTML", "MD", "TXT"]
    }
```

---

## Deployment Options

### Option 1: Railway (Recommended)

1. **Create Railway account:** [railway.app](https://railway.app)

2. **Push to GitHub:**

```bash
cd docling-service
git init
git add .
git commit -m "Docling service"
git remote add origin https://github.com/you/docling-service
git push -u origin main
```

3. **Deploy on Railway:**

   - New Project → Deploy from GitHub
   - Railway auto-detects Dockerfile
   - Copy public URL

4. **Set in Supabase:**

```bash
supabase secrets set DOCLING_SERVICE_URL=https://your-app.railway.app
```

### Option 2: Render

1. **Create render.yaml:**

```yaml
services:
  - type: web
    name: docling-service
    env: docker
    plan: starter
    healthCheckPath: /health
```

2. **Deploy via Render dashboard**

### Option 3: Local Docker

```bash
# Build
docker build -t docling-service .

# Run
docker run -p 8000:8000 docling-service

# Test
curl http://localhost:8000/health
```

---

## Test the Service

```bash
# Health check
curl https://your-docling-service.railway.app/health

# Parse a document
curl -X POST https://your-docling-service.railway.app/parse \
  -F "file=@test-document.pdf"
```

### Expected Response

```json
{
  "success": true,
  "markdown": "# Document Title\n\n## Section 1\n\nContent here...",
  "metadata": {
    "filename": "test-document.pdf",
    "file_type": ".pdf",
    "file_size": 125432,
    "page_count": 5
  }
}
```

---

## Cost

| Platform | Cost       | Notes            |
| -------- | ---------- | ---------------- |
| Railway  | $5/mo      | 512MB RAM        |
| Render   | Free-$7/mo | Free tier sleeps |
| Fly.io   | $0-5/mo    | Pay per use      |

---

**Next:** [03_EDGE_FUNCTIONS.md](./03_EDGE_FUNCTIONS.md) - Supabase Edge Functions
