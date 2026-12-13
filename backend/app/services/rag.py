import json
import uuid

from fastapi import HTTPException
from google.genai import errors
from sqlalchemy.orm import Session

from ..config import SCORE_THRESHOLD
from ..models import Conversation, Message, User, now
from . import vector_store
from .embeddings import embed_query
from .generation import UNKNOWN_ANSWER, AIServiceOverloaded, generate_answer

OVERLOADED = HTTPException(
    status_code=503,
    detail="Le service IA est momentanément surchargé. Réessayez dans quelques instants.",
    headers={"Retry-After": "30"},
)


def get_conversation(
    db: Session, user: User, conversation_id: uuid.UUID, source: str | None = None
) -> Conversation:
    conversation = db.get(Conversation, conversation_id)
    # Same 404 whether it does not exist or belongs to someone else: no information leak.
    if (
        conversation is None
        or conversation.user_id != user.id
        or (source is not None and conversation.source != source)
    ):
        raise HTTPException(status_code=404, detail="Conversation introuvable.")
    return conversation


def answer(
    db: Session,
    user: User,
    question: str,
    conversation_id: uuid.UUID | None,
    k: int,
    source: str,
) -> tuple[Conversation, Message, bool]:
    if conversation_id is not None:
        conversation = get_conversation(db, user, conversation_id, source)
    else:
        conversation = Conversation(user_id=user.id, source=source, title=question[:80])
        db.add(conversation)

    history = [{"role": m.role, "content": m.content} for m in conversation.messages]

    # Add the previous question so follow-ups like "and for managers?" find the right passages.
    previous_questions = [m["content"] for m in history if m["role"] == "user"]
    query = f"{previous_questions[-1]}\n{question}" if previous_questions else question

    try:
        vector = embed_query(query)
        passages = [
            p for p in vector_store.search(db, user.id, vector, k)
            if p["score"] >= SCORE_THRESHOLD
        ]
        reply = (
            generate_answer(question, passages, history, user.description)
            if passages else UNKNOWN_ANSWER
        )
    except AIServiceOverloaded:
        raise OVERLOADED
    except errors.APIError as error:  # Gemini embedding errors
        if error.code in (429, 503):
            raise OVERLOADED
        raise HTTPException(status_code=502, detail=f"Erreur du service IA : {error}")
    except HTTPException:
        raise
    except Exception as error:
        raise HTTPException(status_code=502, detail=f"Erreur du service IA : {error}")

    found = UNKNOWN_ANSWER not in reply
    if not found:
        passages = []

    sources = [
        {
            "numero": numero,
            "filename": p["filename"],
            "page": p["page"],
            "extrait": p["content"][:300],
            "score": p["score"],
        }
        for numero, p in enumerate(passages, start=1)
    ]

    conversation.messages.append(Message(role="user", content=question))
    message = Message(
        role="assistant",
        content=reply,
        sources=json.dumps(sources, ensure_ascii=False),
    )
    conversation.messages.append(message)
    conversation.updated_at = now()
    db.commit()
    db.refresh(message)

    return conversation, message, found
