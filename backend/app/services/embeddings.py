from google import genai
from google.genai import types

from ..config import EMBEDDING_DIMENSION, EMBEDDING_MODEL, GEMINI_API_KEY

client = genai.Client(api_key=GEMINI_API_KEY)

DIMENSION = EMBEDDING_DIMENSION
BATCH_SIZE = 50


def _embed(texts: list[str], task_type: str) -> list[list[float]]:
    vectors = []
    for start in range(0, len(texts), BATCH_SIZE):
        batch = texts[start:start + BATCH_SIZE]
        result = client.models.embed_content(
            model=EMBEDDING_MODEL,
            contents=batch,
            config=types.EmbedContentConfig(
                task_type=task_type,
                output_dimensionality=DIMENSION,
            ),
        )
        vectors.extend(embedding.values for embedding in result.embeddings)
    return vectors


def embed_chunks(texts: list[str]) -> list[list[float]]:
    return _embed(texts, "RETRIEVAL_DOCUMENT")


def embed_query(question: str) -> list[float]:
    return _embed([question], "RETRIEVAL_QUERY")[0]
