from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from sqlalchemy import func

from app.db.session import get_db
from app.models.document import Document
from app.models.chat import Message, Chat
from app.models.user import User
from app.api.dependencies import get_current_user

router = APIRouter()

@router.get("/overview")
def get_analytics_overview(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """
    Returns high-level statistics for the user's dashboard metrics.
    """
    total_docs = db.query(func.count(Document.id)).filter(Document.user_id == current_user.id).scalar() or 0
    
    total_storage = db.query(func.sum(Document.size_bytes)).filter(Document.user_id == current_user.id).scalar() or 0
    
    user_chats = db.query(Chat.id).filter(Chat.user_id == current_user.id).subquery()
    total_queries = db.query(func.count(Message.id)).filter(
        Message.chat_id.in_(user_chats), 
        Message.role == "user"
    ).scalar() or 0

    return {
        "total_documents": total_docs,
        "total_storage_bytes": total_storage,
        "total_queries_asked": total_queries,
        "storage_limit_bytes": 1073741824 # 1 GB free tier default
    }