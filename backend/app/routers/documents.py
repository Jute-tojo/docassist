from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from pypdf.errors import PdfReadError
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..database import get_db
from ..models import Chunk, Document, User
from ..schemas import ChunkOut, DocumentOut, DocumentUploadOut
from ..security import current_user
from ..services.chunking import split_text
from ..services.embeddings import embed_chunks
from ..services.pdf import extract_pages

router = APIRouter(prefix="/documents", tags=["Documents"])

MAX_SIZE = 10 * 1024 * 1024


def _my_document(db: Session, user: User, document_id: int) -> Document:
    document = db.get(Document, document_id)
    # Same 404 whether it does not exist or belongs to another account: no information leak.
    if document is None or document.user_id != user.id:
        raise HTTPException(status_code=404, detail="Document introuvable.")
    return document


@router.post("", response_model=DocumentUploadOut, status_code=201)
def upload_document(
    file: UploadFile = File(...),
    user: User = Depends(current_user),
    db: Session = Depends(get_db),
):
    if not file.filename or not file.filename.lower().endswith(".pdf"):
        raise HTTPException(status_code=400, detail="Seuls les fichiers PDF sont acceptés.")

    content = file.file.read()
    if len(content) > MAX_SIZE:
        raise HTTPException(status_code=413, detail="Le fichier dépasse 10 Mo.")

    try:
        pages = extract_pages(content)
    except PdfReadError:
        raise HTTPException(status_code=400, detail="Le PDF est illisible ou corrompu.")

    document = Document(user_id=user.id, filename=file.filename, nb_pages=len(pages))
    for page_number, text in enumerate(pages, start=1):
        for piece in split_text(text):
            document.chunks.append(
                Chunk(
                    user_id=user.id,
                    position=len(document.chunks),
                    page=page_number,
                    content=piece,
                )
            )

    if not document.chunks:
        raise HTTPException(
            status_code=422,
            detail="Aucun texte trouvé dans ce PDF. S'agit-il d'un document scanné ?",
        )

    # Embed before saving so a failure leaves nothing half-indexed in the database.
    try:
        vectors = embed_chunks([chunk.content for chunk in document.chunks])
    except Exception as error:
        raise HTTPException(status_code=502, detail=f"Échec de l'indexation : {error}")

    for chunk, vector in zip(document.chunks, vectors):
        chunk.embedding = vector

    db.add(document)
    db.commit()
    db.refresh(document)

    return DocumentUploadOut(
        id=document.id,
        filename=document.filename,
        nb_pages=document.nb_pages,
        created_at=document.created_at,
        nb_chunks=len(document.chunks),
    )


@router.get("", response_model=list[DocumentOut])
def list_documents(user: User = Depends(current_user), db: Session = Depends(get_db)):
    return db.scalars(
        select(Document).where(Document.user_id == user.id).order_by(Document.created_at.desc())
    ).all()


@router.get("/{document_id}/chunks", response_model=list[ChunkOut])
def list_chunks(
    document_id: int,
    user: User = Depends(current_user),
    db: Session = Depends(get_db),
):
    return _my_document(db, user, document_id).chunks


@router.delete("/{document_id}", status_code=204)
def delete_document(
    document_id: int,
    user: User = Depends(current_user),
    db: Session = Depends(get_db),
):
    db.delete(_my_document(db, user, document_id))
    db.commit()
