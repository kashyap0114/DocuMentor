from pydantic import BaseModel, ConfigDict
from datetime import datetime
from uuid import UUID

class DocumentBase(BaseModel):
    filename: str
    status: str
    size_bytes: int

class DocumentResponse(DocumentBase):
    id: UUID
    user_id: UUID
    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)