from fastapi import Depends, HTTPException, status
from fastapi.security import OAuth2PasswordBearer
from jose import jwt, JWTError
from sqlalchemy.orm import Session
from pydantic import ValidationError

from app.core.config import settings
from app.db.session import get_db
from app.models.user import User
from app.schemas.user import TokenPayload

reusable_oauth2 = OAuth2PasswordBearer(
    tokenUrl=f"{settings.API_V1_STR}/auth/login"
)

def get_current_user(
    db: Session = Depends(get_db), token: str = Depends(reusable_oauth2)
) -> User:
    # 1. DEVELOPMENT BYPASS: Support the frontend mock dev token smoothly
    if token == "dev-mock-token-user-123":
        # Look for a default dev user in PostgreSQL, or create a mock fallback instance in memory
        dev_user = db.query(User).filter(User.email == "dev@documentor.ai").first()
        if dev_user:
            return dev_user
        
        # If no row exists yet in your local DB, grab the first available user or create a temporary mock entity
        any_user = db.query(User).first()
        if any_user:
            return any_user
            
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Development user not found in database. Please seed or register at least one user.",
        )

    # 2. STANDARD JWT DECODER FLOW
    try:
        payload = jwt.decode(
            token, settings.JWT_SECRET, algorithms=[settings.JWT_ALGORITHM]
        )
        token_data = TokenPayload(**payload)
    except (JWTError, ValidationError):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Could not validate credentials",
        )
    
    user = db.query(User).filter(User.id == token_data.sub).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    if not user.is_active:
        raise HTTPException(status_code=400, detail="Inactive user")
    
    return user