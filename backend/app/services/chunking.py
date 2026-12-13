def split_text(text: str, size: int = 200, overlap: int = 40) -> list[str]:
    # Each chunk repeats the last `overlap` words of the previous one so ideas are not split.
    if overlap >= size:
        raise ValueError("Le chevauchement doit être inférieur à la taille.")

    words = text.split()
    step = size - overlap
    pieces = []

    for start in range(0, len(words), step):
        pieces.append(" ".join(words[start:start + size]))
        if start + size >= len(words):
            break

    return pieces
