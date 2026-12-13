from datetime import datetime, timedelta, timezone

import jwt
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pwdlib import PasswordHash
from sqlalchemy.orm import Session

from .config import JWT_EXPIRATION_MINUTES, JWT_SECRET
from .database import get_db
from .models import User

ALGORITHM = "HS256"

hasher = PasswordHash.recommended()
# Verified when the email is unknown, so login takes the same time either way.
DUMMY_HASH = hasher.hash("dummy-password")

bearer_scheme = HTTPBearer(auto_error=False)


def hash_password(password: str) -> str:
    return hasher.hash(password)


def verify_password(password: str, hash_: str | None) -> bool:
    if hash_ is None:
        hasher.verify(password, DUMMY_HASH)
        return False
    return hasher.verify(password, hash_)


def create_token(user: User) -> str:
    expires_at = datetime.now(timezone.utc) + timedelta(minutes=JWT_EXPIRATION_MINUTES)
    return jwt.encode({"sub": str(user.id), "exp": expires_at}, JWT_SECRET, algorithm=ALGORITHM)


def current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    db: Session = Depends(get_db),
) -> User:
    error = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Non authentifié ou session expirée.",
        headers={"WWW-Authenticate": "Bearer"},
    )
    if credentials is None:
        raise error
    try:
        claims = jwt.decode(credentials.credentials, JWT_SECRET, algorithms=[ALGORITHM])
        user_id = int(claims["sub"])
    except (jwt.PyJWTError, KeyError, ValueError):
        raise error

    user = db.get(User, user_id)
    if user is None:
        raise error
    return user
