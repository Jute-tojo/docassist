import uuid

from fastapi import APIRouter, Depends, Query
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..database import get_db
from ..models import Conversation, User
from ..schemas import ChatIn, ChatOut, ConversationDetailOut, ConversationOut
from ..security import current_user
from ..services.rag import answer, get_conversation

router = APIRouter(tags=["Chat"])


@router.post("/chat", response_model=ChatOut)
def chat(
    query: ChatIn,
    user: User = Depends(current_user),
    db: Session = Depends(get_db),
):
    conversation, message, found = answer(
        db, user, query.question, query.conversation_id, query.k, source="app"
    )
    return ChatOut(conversation_id=conversation.id, found=found, message=message)


@router.get("/conversations", response_model=list[ConversationOut])
def list_conversations(
    source: str | None = Query(default=None, pattern="^(app|widget)$"),
    limit: int = Query(default=50, ge=1, le=200),
    user: User = Depends(current_user),
    db: Session = Depends(get_db),
):
    statement = select(Conversation).where(Conversation.user_id == user.id)
    if source:
        statement = statement.where(Conversation.source == source)
    return db.scalars(statement.order_by(Conversation.updated_at.desc()).limit(limit)).all()


@router.get("/conversations/{conversation_id}", response_model=ConversationDetailOut)
def get_conversation_detail(
    conversation_id: uuid.UUID,
    user: User = Depends(current_user),
    db: Session = Depends(get_db),
):
    return get_conversation(db, user, conversation_id)


@router.delete("/conversations/{conversation_id}", status_code=204)
def delete_conversation(
    conversation_id: uuid.UUID,
    user: User = Depends(current_user),
    db: Session = Depends(get_db),
):
    db.delete(get_conversation(db, user, conversation_id))
    db.commit()
