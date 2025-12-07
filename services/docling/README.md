# Docling Document Parsing Service

Local document parsing service for RAG knowledge base ingestion.

## Quick Start

```bash
# Windows
cd services/docling
run.bat

# Or manually:
python -m venv venv
venv\Scripts\activate
pip install -r requirements.txt
python -m uvicorn main:app --host 0.0.0.0 --port 8000 --reload
```

## Endpoints

| Endpoint  | Method | Description           |
| --------- | ------ | --------------------- |
| `/`       | GET    | Service info          |
| `/health` | GET    | Health check          |
| `/parse`  | POST   | Parse file → Markdown |

## Usage

### Health Check

```bash
curl http://localhost:8000/health
```

### Parse Document

```bash
curl -X POST http://localhost:8000/parse -F "file=@document.pdf"
```

### Response Example

```json
{
  "success": true,
  "markdown": "# Document Title\n\nContent here...",
  "metadata": {
    "filename": "document.pdf",
    "file_type": "application/pdf",
    "size_bytes": 12345,
    "pages": 5
  }
}
```

## Supported Formats

- PDF (with OCR)
- DOCX
- PPTX
- HTML
- PNG/JPEG (OCR)
- TXT/MD (passthrough)

## Environment

Set in your project:

```
DOCLING_SERVICE_URL=http://localhost:8000
```
