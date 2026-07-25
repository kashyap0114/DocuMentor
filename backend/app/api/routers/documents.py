import os
import shutil
from datetime import datetime, timezone, timedelta
from uuid import UUID, uuid4
from typing import List
from fastapi import APIRouter, Depends, HTTPException, UploadFile, File, status
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.models.document import Document
from app.models.user import User
# Importing Chat and Message guarantees SQLAlchemy mapper registry never breaks!
from app.models.chat import Chat, Message 
from app.api.dependencies import get_current_user
from app.schemas.document import DocumentResponse # Or your equivalent schema
from app.tasks.worker import process_document_task

router = APIRouter()

@router.get("/", response_model=List[DocumentResponse])
def get_documents(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """
    Retrieve all documents with AUTOMATIC SELF-HEALING:
    Any document stuck in 'processing' or 'pending' for > 3 minutes is auto-marked as 'failed'.
    """
    # --- PERMANENT SELF-HEALING SWEEP ---
    three_minutes_ago = datetime.now(timezone.utc) - timedelta(minutes=3)
    
    stuck_docs = db.query(Document).filter(
        Document.user_id == current_user.id,
        Document.status.in_(["processing", "pending"]),
        Document.created_at < three_minutes_ago
    ).all()
    
    if stuck_docs:
        for doc in stuck_docs:
            doc.status = "failed"
        db.commit()
    # ------------------------------------

    return db.query(Document).filter(Document.user_id == current_user.id).order_by(Document.created_at.desc()).all()


@router.post("/upload", response_model=DocumentResponse, status_code=status.HTTP_201_CREATED)
async def upload_document(
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """
    Upload a file, save it locally, and trigger the Celery background ingestion task.
    """
    # Validate extension
    ext = os.path.splitext(file.filename)[1].lower()
    if ext not in [".pdf", ".txt", ".md", ".csv"]:
        raise HTTPException(status_code=400, detail="Unsupported file format.")

    # Create storage directory if needed
    upload_dir = "uploaded_files"
    os.makedirs(upload_dir, exist_ok=True)
    
    file_id = uuid4()
    file_path = os.path.join(upload_dir, f"{file_id}_{file.filename}")
    
    # Save file to disk
    with open(file_path, "wb") as buffer:
        shutil.copyfileobj(file.file, buffer)
        
    # Create database record
    new_doc = Document(
        id=file_id,
        user_id=current_user.id,
        filename=file.filename,
        file_path=file_path,
        status="pending",
        size_bytes=os.path.getsize(file_path)
    )
    db.add(new_doc)
    db.commit()
    db.refresh(new_doc)
    
    # Trigger Celery background task
    process_document_task.delay(str(new_doc.id), str(current_user.id), file_path)
    
    return new_doc


@router.delete("/{document_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_document(
    document_id: UUID,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """
    Permanently delete a document and its database record.
    """
    doc = db.query(Document).filter(Document.id == document_id, Document.user_id == current_user.id).first()
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found")
        
    # Clean up file from disk if it exists
    if doc.file_path and os.path.exists(doc.file_path):
        try:
            os.remove(doc.file_path)
        except Exception:
            pass
            
    db.delete(doc)
    db.commit()
    return None

from fastapi.responses import FileResponse # Make sure this is imported from fastapi.responses!

@router.get("/{document_id}/file", response_class=FileResponse)
def get_document_file(
    document_id: UUID,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """
    Serve the raw uploaded document file (PDF) securely to authenticated users.
    """
    doc = db.query(Document).filter(Document.id == document_id, Document.user_id == current_user.id).first()
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found in database")
        
    if not doc.file_path or not os.path.exists(doc.file_path):
        raise HTTPException(status_code=404, detail="Physical file not found on disk")
        
    return FileResponse(
        path=doc.file_path,
        media_type="application/pdf",
        filename=doc.filename
    )