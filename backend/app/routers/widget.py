import uuid

from fastapi import APIRouter, Depends, HTTPException, Request
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..config import WIDGET_RATE_LIMIT_PER_MINUTE
from ..database import get_db
from ..models import User
from ..schemas import ChatIn, ChatOut, ConversationDetailOut
from ..services.rag import answer, get_conversation
from ..services.rate_limit import RateLimiter

router = APIRouter(prefix="/widget", tags=["Widget (public)"])

per_visitor_limit = RateLimiter(WIDGET_RATE_LIMIT_PER_MINUTE)
# Caps the AI cost of one account even if many visitors (or a bot) use its widget.
per_account_limit = RateLimiter(WIDGET_RATE_LIMIT_PER_MINUTE * 6)


def _visitor_ip(request: Request) -> str:
    # Render's proxy appends the real client IP at the end of X-Forwarded-For.
    forwarded = request.headers.get("x-forwarded-for")
    if forwarded:
        return forwarded.split(",")[-1].strip()
    return request.client.host if request.client else "unknown"


def widget_owner(widget_key: str, request: Request, db: Session = Depends(get_db)) -> User:
    user = db.scalar(select(User).where(User.widget_key == widget_key))
    if user is None:
        raise HTTPException(status_code=404, detail="Widget introuvable.")

    if user.widget_origins:
        origin = (request.headers.get("origin") or "").rstrip("/").lower()
        if origin not in user.widget_origins.split(","):
            raise HTTPException(status_code=403, detail="Ce site n'est pas autorisé à utiliser ce widget.")
    return user


@router.post("/{widget_key}/chat", response_model=ChatOut)
def chat_widget(
    query: ChatIn,
    request: Request,
    user: User = Depends(widget_owner),
    db: Session = Depends(get_db),
):
    if not per_visitor_limit.allow(f"{user.id}:{_visitor_ip(request)}") \
            or not per_account_limit.allow(str(user.id)):
        raise HTTPException(
            status_code=429,
            detail="Trop de messages. Patientez une minute avant de réessayer.",
            headers={"Retry-After": "60"},
        )

    conversation, message, found = answer(
        db, user, query.question, query.conversation_id, query.k, source="widget"
    )
    return ChatOut(conversation_id=conversation.id, found=found, message=message)


@router.get("/{widget_key}/conversations/{conversation_id}", response_model=ConversationDetailOut)
def get_widget_conversation(
    conversation_id: uuid.UUID,
    user: User = Depends(widget_owner),
    db: Session = Depends(get_db),
):
    return get_conversation(db, user, conversation_id, source="widget")
