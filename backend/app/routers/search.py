from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from ..database import get_db
from ..models import User
from ..schemas import PassageOut, SearchIn
from ..security import current_user
from ..services import vector_store
from ..services.embeddings import embed_query

router = APIRouter(prefix="/search", tags=["Search"])


@router.post("", response_model=list[PassageOut])
def search_passages(
    query: SearchIn,
    user: User = Depends(current_user),
    db: Session = Depends(get_db),
):
    vector = embed_query(query.question)
    return vector_store.search(db, user.id, vector, query.k)
