from io import BytesIO

from pypdf import PdfReader


def extract_pages(content: bytes) -> list[str]:
    reader = PdfReader(BytesIO(content))
    return [(page.extract_text() or "").strip() for page in reader.pages]
