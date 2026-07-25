from uuid import UUID
from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, status, Query
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.models.chat import Chat, Message
from app.models.user import User
from app.api.dependencies import get_current_user
from app.schemas.chat import (
    ChatCreate, ChatResponse, ChatQueryRequest, MessageResponse,
    FlashcardsResponse, QuizResponse, MindMapResponse
)
from app.services.rag_service import RAGService

router = APIRouter()
rag_service = RAGService()

@router.post("/sessions", response_model=ChatResponse, status_code=status.HTTP_201_CREATED)
def create_chat_session(
    chat_in: ChatCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    chat = Chat(
        user_id=current_user.id,
        document_id=chat_in.document_id,
        title=chat_in.title or "New Conversation"
    )
    db.add(chat)
    db.commit()
    db.refresh(chat)
    return chat


@router.get("/sessions", response_model=List[ChatResponse])
def get_user_chat_sessions(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    return db.query(Chat).filter(Chat.user_id == current_user.id).order_by(Chat.updated_at.desc()).all()


@router.get("/sessions/{chat_id}/messages", response_model=List[MessageResponse])
def get_chat_history(
    chat_id: UUID,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    chat = db.query(Chat).filter(Chat.id == chat_id, Chat.user_id == current_user.id).first()
    if not chat:
        raise HTTPException(status_code=404, detail="Chat session not found")
    return db.query(Message).filter(Message.chat_id == chat_id).order_by(Message.timestamp.asc()).all()


@router.post("/query", response_model=MessageResponse)
def query_rag_engine(
    payload: ChatQueryRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    if payload.chat_id:
        chat = db.query(Chat).filter(Chat.id == payload.chat_id, Chat.user_id == current_user.id).first()
        if not chat:
            raise HTTPException(status_code=404, detail="Chat session not found")
    else:
        chat = Chat(
            user_id=current_user.id,
            document_id=payload.document_id,
            title=payload.query[:40] + "..." if len(payload.query) > 40 else payload.query
        )
        db.add(chat)
        db.commit()
        db.refresh(chat)

    past_messages = db.query(Message).filter(Message.chat_id == chat.id).order_by(Message.timestamp.asc()).all()
    history_data = [{"role": msg.role, "content": msg.content} for msg in past_messages]

    user_msg = Message(
        chat_id=chat.id,
        role="user",
        content=payload.query
    )
    db.add(user_msg)
    db.commit()

    try:
        result = rag_service.answer_query(
            query=payload.query,
            user_id=str(current_user.id),
            document_id=str(chat.document_id) if chat.document_id else (str(payload.document_id) if payload.document_id else None),
            chat_history=history_data
        )
    except Exception as e:
        error_str = str(e).lower()
        if "429" in error_str or "resource_exhausted" in error_str or "quota" in error_str:
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail="Google Gemini API is currently experiencing high traffic. Please wait 30 seconds before sending another message."
            )
        raise HTTPException(status_code=500, detail=f"AI Service Error: {str(e)}")

    assistant_msg = Message(
        chat_id=chat.id,
        role="assistant",
        content=result["answer"],
        sources=result["sources"]
    )
    db.add(assistant_msg)
    db.commit()
    db.refresh(assistant_msg)

    return assistant_msg


@router.get("/features/summary/{document_id}")
def generate_document_summary(
    document_id: UUID,
    current_user: User = Depends(get_current_user)
):
    try:
        summary = rag_service.generate_summary(user_id=str(current_user.id), document_id=str(document_id))
        return {"summary": summary}
    except Exception as e:
        error_str = str(e).lower()
        if "429" in error_str or "resource_exhausted" in error_str:
            raise HTTPException(status_code=status.HTTP_429_TOO_MANY_REQUESTS, detail="Rate limit exceeded. Try again shortly.")
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/features/flashcards/{document_id}", response_model=FlashcardsResponse)
def generate_document_flashcards(
    document_id: UUID,
    current_user: User = Depends(get_current_user)
):
    try:
        flashcards = rag_service.generate_flashcards(user_id=str(current_user.id), document_id=str(document_id))
        return {"flashcards": flashcards}
    except Exception as e:
        error_str = str(e).lower()
        if "429" in error_str or "resource_exhausted" in error_str:
            raise HTTPException(status_code=status.HTTP_429_TOO_MANY_REQUESTS, detail="Rate limit exceeded. Try again shortly.")
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/features/quiz/{document_id}", response_model=QuizResponse)
def generate_document_quiz(
    document_id: UUID,
    difficulty: str = Query("medium", regex="^(easy|medium|hard)$"),
    current_user: User = Depends(get_current_user)
):
    """
    Generate an interactive quiz with selectable difficulty: easy, medium, or hard.
    """
    try:
        quiz_data = rag_service.generate_quiz(
            user_id=str(current_user.id), 
            document_id=str(document_id),
            difficulty=difficulty
        )
        return quiz_data
    except Exception as e:
        error_str = str(e).lower()
        if "429" in error_str or "resource_exhausted" in error_str:
            raise HTTPException(status_code=status.HTTP_429_TOO_MANY_REQUESTS, detail="Rate limit exceeded. Try again shortly.")
        raise HTTPException(status_code=500, detail=str(e))