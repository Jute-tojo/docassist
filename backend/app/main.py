import logging

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy import text

from . import models
from .config import CORS_ORIGINS
from .database import Base, engine
from .routers import auth, chat, documents, search, widget

logger = logging.getLogger("docassist")

with engine.begin() as connection:
    connection.execute(text("CREATE EXTENSION IF NOT EXISTS vector"))
Base.metadata.create_all(bind=engine)

# Block access through Supabase's public REST API (anon key); the backend owns the tables, so it is not affected.
with engine.begin() as connection:
    for table in Base.metadata.tables:
        connection.execute(text(f'ALTER TABLE "{table}" ENABLE ROW LEVEL SECURITY'))


class CorsByPath:
    """Dashboard routes only accept CORS_ORIGINS; /widget/ routes accept any site
    (each account restricts its own widget with widget_origins)."""

    def __init__(self, app, dashboard_origins: list[str]):
        self.dashboard = CORSMiddleware(
            app, allow_origins=dashboard_origins, allow_methods=["*"], allow_headers=["*"]
        )
        self.widget = CORSMiddleware(
            app, allow_origins=["*"], allow_methods=["GET", "POST"], allow_headers=["Content-Type"]
        )

    async def __call__(self, scope, receive, send):
        if scope["type"] == "http" and scope["path"].startswith("/widget/"):
            await self.widget(scope, receive, send)
        else:
            await self.dashboard(scope, receive, send)


app = FastAPI(
    title="DocAssist",
    description="SaaS : chaque compte crée son assistant IA à partir de ses propres documents (RAG)",
    version="0.2.0",
)

@app.middleware("http")
async def unhandled_errors(request: Request, call_next):
    """Turn crashes into a JSON 500 *inside* the CORS layer, so the browser sees the
    real error instead of a misleading "blocked by CORS policy"."""
    try:
        return await call_next(request)
    except Exception:
        logger.exception("Erreur inattendue sur %s %s", request.method, request.url.path)
        return JSONResponse(
            status_code=500,
            content={"detail": "Erreur interne du serveur. Consultez les logs du backend."},
        )


# Added after the error middleware so CORS wraps it (the last middleware added runs first).
app.add_middleware(CorsByPath, dashboard_origins=CORS_ORIGINS)

app.include_router(auth.router)
app.include_router(documents.router)
app.include_router(search.router)
app.include_router(chat.router)
app.include_router(widget.router)


@app.get("/health")
def health():
    return {"status": "ok"}
