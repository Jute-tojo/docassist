from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..database import get_db
from ..models import User, new_widget_key
from ..schemas import LoginIn, ProfileIn, RegisterIn, TokenOut, UserOut
from ..security import create_token, current_user, hash_password, verify_password

router = APIRouter(prefix="/auth", tags=["Account"])


def _normalize_origin(origin: str) -> str:
    return origin.strip().rstrip("/").lower()


@router.post("/register", response_model=TokenOut, status_code=201)
def register(payload: RegisterIn, db: Session = Depends(get_db)):
    email = payload.email.lower()
    if db.scalar(select(User).where(User.email == email)):
        raise HTTPException(status_code=409, detail="Un compte existe déjà avec cet email.")

    user = User(
        email=email,
        password_hash=hash_password(payload.password),
        description=payload.description.strip(),
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    return TokenOut(access_token=create_token(user), user=user)


@router.post("/login", response_model=TokenOut)
def login(payload: LoginIn, db: Session = Depends(get_db)):
    user = db.scalar(select(User).where(User.email == payload.email.lower()))
    if not verify_password(payload.password, user.password_hash if user else None):
        raise HTTPException(status_code=401, detail="Email ou mot de passe incorrect.")
    return TokenOut(access_token=create_token(user), user=user)


@router.get("/me", response_model=UserOut)
def me(user: User = Depends(current_user)):
    return user


@router.patch("/me", response_model=UserOut)
def update_account(
    payload: ProfileIn,
    user: User = Depends(current_user),
    db: Session = Depends(get_db),
):
    if payload.description is not None:
        user.description = payload.description.strip()
    if payload.widget_origins is not None:
        origins = {_normalize_origin(o) for o in payload.widget_origins if o.strip()}
        for origin in origins:
            if not origin.startswith(("http://", "https://")):
                raise HTTPException(
                    status_code=422,
                    detail=f"Origine invalide : « {origin} ». Exemple : https://monsite.com",
                )
        user.widget_origins = ",".join(sorted(origins))
    db.commit()
    db.refresh(user)
    return user


@router.post("/me/widget-key", response_model=UserOut)
def regenerate_widget_key(user: User = Depends(current_user), db: Session = Depends(get_db)):
    user.widget_key = new_widget_key()
    db.commit()
    db.refresh(user)
    return user


@router.delete("/me", status_code=204)
def delete_account(user: User = Depends(current_user), db: Session = Depends(get_db)):
    db.delete(user)
    db.commit()
