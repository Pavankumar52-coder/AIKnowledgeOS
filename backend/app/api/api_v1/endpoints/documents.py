import os
import shutil
import tempfile
import urllib.parse
from typing import Optional
from fastapi import APIRouter, UploadFile, File, HTTPException, BackgroundTasks, Depends, Query
from app.services.ingestion import ingestion_service
from app.services.vector_db import vector_db_service
from app.services.analytics import analytics_service
from app.services.access_control import access_control_service
from app.services.doc_filter import filter_documents_by_conditions
from app.api.api_v1.endpoints.auth import require_role
from app.core.logging import logger

router = APIRouter()

ALLOWED_EXTENSIONS = {".pdf", ".docx", ".doc", ".txt", ".md", ".csv", ".json"}
MAX_UPLOAD_SIZE_BYTES = 25 * 1024 * 1024  # 25 MB

# Global in-memory dictionary to track background ingestion tasks status
tasks_status = {}

def process_document_background(file_path: str, filename: str):
    """
    Task to execute document chunk extraction and embedding insertion on a background thread.
    """
    tasks_status[filename] = {"status": "processing", "chunks_count": 0, "error": None}
    logger.info(f"Background task started for document: '{filename}'")
    try:
        # Process and chunk the file
        chunks = ingestion_service.process_document(file_path, filename)
        
        if not chunks:
            tasks_status[filename] = {"status": "failed", "chunks_count": 0, "error": "No searchable text found"}
            analytics_service.log_ingestion(filename, 0, "failed", "No searchable text found")
            return
            
        # Add chunks to Vector Database
        vector_db_service.add_documents(chunks)
        
        tasks_status[filename] = {
            "status": "completed",
            "chunks_count": len(chunks),
            "error": None
        }
        logger.info(f"Background task finished successfully for document: '{filename}'")
        analytics_service.log_ingestion(filename, len(chunks), "completed")
        
    except Exception as e:
        logger.error(f"Failed to process background document {filename}: {str(e)}")
        tasks_status[filename] = {
            "status": "failed",
            "chunks_count": 0,
            "error": str(e)
        }
        analytics_service.log_ingestion(filename, 0, "failed", str(e))
        
    finally:
        # Clean up local persistent file
        if os.path.exists(file_path):
            try:
                os.remove(file_path)
            except Exception as ex:
                logger.error(f"Error removing temp file: {str(ex)}")

@router.post("/upload")
async def upload_document(
    background_tasks: BackgroundTasks,
    file: UploadFile = File(...),
    _ = Depends(require_role(["Admin"]))
):
    """
    Upload and index a document in the vector store.
    """
    logger.info(f"Received upload request for file: {file.filename}")

    ext = os.path.splitext(file.filename or "")[1].lower()
    if ext not in ALLOWED_EXTENSIONS:
        raise HTTPException(
            status_code=400,
            detail=f"Unsupported file type '{ext}'. Allowed: {', '.join(sorted(ALLOWED_EXTENSIONS))}"
        )

    # Check upload size safely without loading huge payloads if Content-Length is available
    file.file.seek(0, os.SEEK_END)
    file_size = file.file.tell()
    file.file.seek(0)
    if file_size > MAX_UPLOAD_SIZE_BYTES:
        raise HTTPException(
            status_code=413,
            detail="File exceeds maximum allowed size of 25 MB."
        )
    
    # Create upload directory if missing
    upload_dir = os.path.join(
        os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))),
        "upload_storage"
    )
    os.makedirs(upload_dir, exist_ok=True)
    
    temp_file_path = os.path.join(upload_dir, file.filename)
    
    try:
        with open(temp_file_path, "wb") as buffer:
            shutil.copyfileobj(file.file, buffer)
            
        # Register queued task state
        tasks_status[file.filename] = {
            "status": "queued",
            "chunks_count": 0,
            "error": None
        }
        
        # Enqueue background task processing
        background_tasks.add_task(process_document_background, temp_file_path, file.filename)
        
        return {
            "status": "queued",
            "message": f"Successfully queued {file.filename} for parsing.",
            "filename": file.filename
        }
        
    except Exception as e:
        logger.error(f"Error initiating upload of {file.filename}: {str(e)}")
        raise HTTPException(status_code=500, detail=f"Failed to initiate file: {str(e)}")

@router.get("/status/{filename:path}")
async def get_document_status(
    filename: str,
    _ = Depends(require_role(["Admin", "Editor", "Viewer"]))
):
    """
    Retrieves the background ingestion status for a document.
    """
    decoded_filename = urllib.parse.unquote(filename)
    status = tasks_status.get(decoded_filename, {"status": "completed", "chunks_count": 0, "error": None})
    return status

@router.get("/content/{filename:path}")
async def get_document_content(
    filename: str,
    current_user: dict = Depends(require_role(["Admin", "Editor", "Viewer"]))
):
    """
    Get all text chunks of a document to display in the inline previewer, enforcing access control.
    """
    decoded_filename = urllib.parse.unquote(filename)
    username = current_user.get("sub", "Unknown")
    role = current_user.get("role", "Viewer")

    all_docs = vector_db_service.list_documents()
    doc_meta = next((d for d in all_docs if d["filename"] == decoded_filename), None)
    doc_category = doc_meta.get("category") if doc_meta else None

    if not access_control_service.can_access_document(username, role, decoded_filename, doc_category):
        analytics_service.log_audit_event(
            "DOC_PREVIEW_DENIED",
            username,
            role,
            decoded_filename,
            "DENIED",
            "Insufficient permissions to preview document"
        )
        raise HTTPException(status_code=403, detail="You don't have access to this document.")

    logger.info(f"Retrieving text content chunks for: '{decoded_filename}'")
    chunks = vector_db_service.get_document_chunks(decoded_filename)
    if not chunks:
        raise HTTPException(status_code=404, detail="Document content not found or index is empty.")
    return chunks

@router.get("")
async def get_indexed_documents(
    q: Optional[str] = Query(None, description="Search filename substring"),
    category: Optional[str] = Query(None, description="Comma-separated categories"),
    file_type: Optional[str] = Query(None, description="Comma-separated extensions (e.g. pdf,md)"),
    min_chunks: Optional[int] = Query(None, ge=1),
    date_from: Optional[str] = Query(None),
    date_to: Optional[str] = Query(None),
    match_mode: str = Query("AND"),
    current_user: dict = Depends(require_role(["Admin", "Editor", "Viewer"]))
):
    """
    Get a list of accessible documents, optionally filtered by custom condition rules.
    """
    username = current_user.get("sub", "Unknown")
    role = current_user.get("role", "Viewer")
    logger.info(f"Listing accessible indexed documents for '{username}' ({role})...")
    try:
        docs = vector_db_service.list_documents()
        accessible_docs = [
            d for d in docs
            if access_control_service.can_access_document(username, role, d["filename"], d.get("category"))
        ]
        cats = [c.strip() for c in category.split(",")] if category else None
        exts = [e.strip() for e in file_type.split(",")] if file_type else None
        return filter_documents_by_conditions(
            accessible_docs,
            categories=cats,
            file_types=exts,
            filename_contains=q,
            min_chunks=min_chunks,
            date_from=date_from,
            date_to=date_to,
            match_mode=match_mode,
        )
    except Exception as e:
        logger.error(f"Error listing documents: {str(e)}")
        raise HTTPException(status_code=500, detail=f"Failed to retrieve indexed documents: {str(e)}")

@router.delete("/{filename:path}")
async def delete_indexed_document(
    filename: str,
    current_user: dict = Depends(require_role(["Admin"]))
):
    """
    Delete a document and all its chunks from the database.
    """
    decoded_filename = urllib.parse.unquote(filename)
    logger.info(f"Received request to delete document: '{decoded_filename}'")
    try:
        vector_db_service.delete_document(decoded_filename)
        access_control_service.remove_document_policy(decoded_filename)
        analytics_service.log_audit_event(
            "DOC_DELETE",
            current_user.get("sub", "Admin"),
            current_user.get("role", "Admin"),
            decoded_filename,
            "SUCCESS",
            "Document purged from vector store"
        )
        # Clean from tasks dictionary if present
        if decoded_filename in tasks_status:
            del tasks_status[decoded_filename]
        return {
            "status": "success",
            "message": f"Successfully deleted document {decoded_filename}"
        }
    except Exception as e:
        logger.error(f"Error deleting document {decoded_filename}: {str(e)}")
        raise HTTPException(status_code=500, detail=f"Failed to delete document: {str(e)}")
