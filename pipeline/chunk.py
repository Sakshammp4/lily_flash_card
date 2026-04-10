"""Text chunking using LangChain's RecursiveCharacterTextSplitter."""

from langchain_text_splitters import RecursiveCharacterTextSplitter

# Chunk size tuned for flashcard granularity:
# large enough to carry a full concept, small enough to map to 1-2 cards.
_CHUNK_SIZE = 1000
_CHUNK_OVERLAP = 150


def chunk_text(text: str) -> list[str]:
    """
    Split raw extracted text into overlapping chunks suitable for card generation.

    Returns:
        List of text chunk strings (non-empty).
    """
    splitter = RecursiveCharacterTextSplitter(
        chunk_size=_CHUNK_SIZE,
        chunk_overlap=_CHUNK_OVERLAP,
        separators=["\n\n", "\n", ". ", " ", ""],
    )
    chunks = splitter.split_text(text)
    return [c.strip() for c in chunks if c.strip()]
