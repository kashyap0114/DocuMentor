from pydantic import BaseModel, ConfigDict
from typing import List, Optional, Dict, Any
from datetime import datetime
from uuid import UUID

class MessageBase(BaseModel):
    role: str
    content: str
    sources: Optional[List[Dict[str, Any]]] = None

class MessageCreate(BaseModel):
    content: str

class MessageResponse(MessageBase):
    id: UUID
    chat_id: UUID
    timestamp: datetime

    model_config = ConfigDict(from_attributes=True)


class ChatCreate(BaseModel):
    document_id: Optional[UUID] = None
    title: Optional[str] = "New Conversation"


class ChatResponse(BaseModel):
    id: UUID
    user_id: UUID
    document_id: Optional[UUID] = None
    title: str
    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)


class ChatQueryRequest(BaseModel):
    chat_id: Optional[UUID] = None
    document_id: Optional[UUID] = None
    query: str


class FlashcardItem(BaseModel):
    question: str
    answer: str


class FlashcardsResponse(BaseModel):
    flashcards: List[FlashcardItem]


class QuizQuestion(BaseModel):
    id: int
    question: str
    options: List[str]
    correct_option_index: int
    explanation: str


class QuizResponse(BaseModel):
    title: str
    questions: List[QuizQuestion]


class MindMapNode(BaseModel):
    id: str
    label: str
    parent_id: Optional[str] = None


class MindMapResponse(BaseModel):
    nodes: List[MindMapNode]