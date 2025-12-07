"""
Docling Document Parsing Service
Converts PDF, DOCX, PPTX → Markdown for RAG ingestion
"""

import io
import logging
from typing import Optional
from fastapi import FastAPI, File, UploadFile, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

# Configure logging
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

app = FastAPI(
    title="Docling Service",
    description="Document parsing service for RAG knowledge base",
    version="1.0.0"
)

# CORS
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Response models
class HealthResponse(BaseModel):
    status: str
    version: str

class ParseResponse(BaseModel):
    success: bool
    markdown: str
    metadata: dict
    error: Optional[str] = None

# Lazy load docling to avoid slow startup
_converter = None

def get_converter():
    global _converter
    if _converter is None:
        logger.info("Loading Docling converter (first request may be slow)...")
        from docling.document_converter import DocumentConverter
        _converter = DocumentConverter()
        logger.info("Docling converter loaded successfully")
    return _converter


@app.get("/health", response_model=HealthResponse)
async def health_check():
    """Health check endpoint"""
    return {"status": "healthy", "version": "1.0.0"}


@app.post("/parse", response_model=ParseResponse)
async def parse_document(file: UploadFile = File(...)):
    """
    Parse a document and return Markdown content.
    
    Supports: PDF, DOCX, PPTX, HTML, images
    """
    try:
        # Validate file type
        allowed_types = [
            "application/pdf",
            "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
            "application/vnd.openxmlformats-officedocument.presentationml.presentation",
            "text/html",
            "image/png",
            "image/jpeg",
        ]
        
        content_type = file.content_type or ""
        filename = file.filename or "unknown"
        
        logger.info(f"Parsing file: {filename} ({content_type})")
        
        # Read file content
        content = await file.read()
        
        # For plain text files, return as-is
        if content_type in ["text/plain", "text/markdown"]:
            return {
                "success": True,
                "markdown": content.decode("utf-8"),
                "metadata": {
                    "filename": filename,
                    "file_type": content_type,
                    "size_bytes": len(content)
                }
            }
        
        # Use Docling for other formats
        try:
            from docling.datamodel.base_models import InputFormat
            from docling.datamodel.pipeline_options import PdfPipelineOptions
            from docling.document_converter import DocumentConverter, PdfFormatOption
            from pathlib import Path
            import tempfile
            import os
            
            # Save to temp file (Docling needs file path)
            suffix = Path(filename).suffix or ".pdf"
            with tempfile.NamedTemporaryFile(delete=False, suffix=suffix) as tmp:
                tmp.write(content)
                tmp_path = tmp.name
            
            try:
                # Convert document
                converter = get_converter()
                result = converter.convert(tmp_path)
                
                # Export to markdown
                markdown = result.document.export_to_markdown()
                
                return {
                    "success": True,
                    "markdown": markdown,
                    "metadata": {
                        "filename": filename,
                        "file_type": content_type,
                        "size_bytes": len(content),
                        "pages": getattr(result.document, 'page_count', None)
                    }
                }
            finally:
                # Clean up temp file
                os.unlink(tmp_path)
                
        except ImportError as e:
            logger.error(f"Docling import error: {e}")
            # Fallback: return raw text extraction attempt
            try:
                text = content.decode("utf-8", errors="ignore")
                return {
                    "success": True,
                    "markdown": text,
                    "metadata": {
                        "filename": filename,
                        "file_type": content_type,
                        "fallback": True,
                        "error": "Docling not fully installed, using raw text"
                    }
                }
            except:
                raise HTTPException(
                    status_code=500,
                    detail="Failed to parse document: Docling not available"
                )
                
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Parse error: {e}")
        raise HTTPException(
            status_code=500,
            detail=f"Failed to parse document: {str(e)}"
        )


@app.get("/")
async def root():
    """Root endpoint with service info"""
    return {
        "service": "Docling Document Parser",
        "version": "1.0.0",
        "endpoints": {
            "/health": "Health check",
            "/parse": "POST - Parse document to Markdown"
        },
        "supported_formats": ["PDF", "DOCX", "PPTX", "HTML", "PNG", "JPEG", "TXT", "MD"]
    }


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000)
