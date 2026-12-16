import os
import re
from fastapi import APIRouter, HTTPException, Depends
from app.schemas.wiki import WikiCreate
from app.services.ingestion import ingestion_service
from app.services.vector_db import vector_db_service
from app.api.api_v1.endpoints.auth import require_role
from app.core.logging import logger

router = APIRouter()

WIKI_STORAGE_DIR = "./wiki_storage"

# Ensure the wiki documents directory exists
os.makedirs(WIKI_STORAGE_DIR, exist_ok=True)

@router.post("")
async def create_wiki_article(
    payload: WikiCreate,
    _ = Depends(require_role(["Admin", "Editor"]))
):
    """
    Create a new wiki article, save it locally as a markdown file, and index it into the knowledge base.
    """
    logger.info(f"Received request to create Wiki article: '{payload.title}' ({payload.category})")
    
    # Sanitize title to create a safe filename
    safe_title = re.sub(r"[^\w\-_]", "_", payload.title.lower())
    filename = f"wiki_{safe_title}.md"
    file_path = os.path.join(WIKI_STORAGE_DIR, filename)

    try:
        # Format the markdown file content
        markdown_content = (
            f"# {payload.title}\n"
            f"**Category**: {payload.category}\n\n"
            f"{payload.content}\n"
        )
        
        # Save markdown file
        with open(file_path, "w", encoding="utf-8") as f:
            f.write(markdown_content)
            
        logger.info(f"Saved Wiki markdown file to: {file_path}")
        
        # Process and index the file
        chunks = ingestion_service.process_document(file_path, filename)
        
        if not chunks:
            # Clean up the file if parsing failed
            if os.path.exists(file_path):
                os.remove(file_path)
            raise HTTPException(status_code=400, detail="Wiki content is empty or cannot be parsed.")
            
        # Add to Vector Database
        vector_db_service.add_documents(chunks)
        
        return {
            "status": "success",
            "message": f"Successfully indexed wiki article: {payload.title}",
            "filename": filename,
            "chunks_count": len(chunks)
        }
        
    except Exception as e:
        logger.error(f"Error creating and indexing Wiki article '{payload.title}': {str(e)}")
        # Clean up file on error
        if os.path.exists(file_path):
            os.remove(file_path)
        raise HTTPException(status_code=500, detail=f"Failed to create Wiki article: {str(e)}")
