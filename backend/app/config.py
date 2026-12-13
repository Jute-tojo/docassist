import os

from dotenv import load_dotenv

load_dotenv()

DATABASE_URL = os.getenv("DATABASE_URL", "")

GEMINI_API_KEY = os.getenv("GEMINI_API_KEY", "")
EMBEDDING_MODEL = os.getenv("EMBEDDING_MODEL", "gemini-embedding-001")
# Must match the vector column size in the database; changing it requires re-indexing all documents.
EMBEDDING_DIMENSION = 768

GROQ_API_KEY = os.getenv("GROQ_API_KEY", "")
GROQ_MODEL = os.getenv("GROQ_MODEL", "openai/gpt-oss-120b")

# Minimum cosine similarity for a passage to be kept as context.
SCORE_THRESHOLD = float(os.getenv("SCORE_THRESHOLD", "0.5"))

JWT_SECRET = os.getenv("JWT_SECRET", "")
JWT_EXPIRATION_MINUTES = int(os.getenv("JWT_EXPIRATION_MINUTES", str(60 * 24)))

WIDGET_RATE_LIMIT_PER_MINUTE = int(os.getenv("WIDGET_RATE_LIMIT_PER_MINUTE", "10"))

# Comma-separated, e.g. "http://localhost:5173,https://my-front.vercel.app"
CORS_ORIGINS = [
    origin.strip().rstrip("/")
    for origin in os.getenv("CORS_ORIGINS", "http://localhost:5173").split(",")
    if origin.strip()
]

if not DATABASE_URL:
    raise RuntimeError("DATABASE_URL est manquante dans le fichier .env (adresse Supabase)")
if not GEMINI_API_KEY:
    raise RuntimeError("GEMINI_API_KEY est manquante dans le fichier .env")
if not GROQ_API_KEY:
    raise RuntimeError("GROQ_API_KEY est manquante dans le fichier .env")
if len(JWT_SECRET) < 32:
    raise RuntimeError("JWT_SECRET est manquante ou trop courte (32 caractères minimum) dans le fichier .env")
