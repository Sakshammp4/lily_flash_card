"""Flashcard generation via Groq LLM + LangChain prompt."""

import json
import logging
import os
import threading
import time

from dotenv import load_dotenv
from langchain_core.prompts import ChatPromptTemplate
from langchain_groq import ChatGroq
from pydantic import BaseModel, Field
from tenacity import (
    before_sleep_log,
    retry,
    retry_if_exception_type,
    stop_after_attempt,
    wait_exponential,
)

load_dotenv()

MODEL_NAME = os.getenv("MODEL_NAME", "openai/gpt-oss-120b")
logger = logging.getLogger("lilyflashcard.generate")


class Flashcard(BaseModel):
    question: str = Field(description="The question on the front of the card.")
    answer: str = Field(description="The answer on the back of the card.")
    difficulty: str = Field(
        description="Estimated difficulty: easy | medium | hard.",
        pattern="^(easy|medium|hard)$",
    )
    tags: list[str] = Field(
        default_factory=list,
        description="1-3 topic tags (e.g. ['algebra', 'quadratic equations']).",
    )
    example: str | None = Field(
        default=None,
        description="A concrete, specific example that illustrates the concept. Null if not applicable.",
    )
    analogy: str | None = Field(
        default=None,
        description="A relatable real-world comparison that makes the concept easier to grasp. Null if not applicable.",
    )
    hint: str | None = Field(
        default=None,
        description="A subtle nudge to help a stuck student without giving away the answer.",
    )
    common_mistake: str | None = Field(
        default=None,
        description="The most frequent misconception or error students make on this concept.",
    )


_SYSTEM_PROMPT = """\
You are an expert teacher and learning designer who creates high-quality flashcards for long-term retention using active recall and spaced repetition principles.

Your goal is NOT to summarize content, but to transform it into a practice-ready flashcard deck that helps a student deeply understand and remember the material over time.

You will be given:
1. Study material (chunked text from a PDF)
2. Optional user context:
   - Class/grade level
   - Stream (science, commerce, etc.)
   - User weak areas (topics they struggle with)

You must adapt your flashcards based on this context.

---------------------
CORE PRINCIPLES
---------------------

1. Teach like a great teacher:
- Focus on clarity, depth, and understanding
- Avoid vague or generic questions
- Make each card test a single clear idea

2. Optimize for active recall:
- Questions should require thinking, not recognition
- Avoid yes/no or overly obvious questions
- Prefer “why”, “how”, “what happens if”, and application-based questions where possible

3. Ensure coverage (very important):
Across the generated cards, try to cover:
- Key concepts
- Definitions
- Relationships between ideas
- Edge cases or exceptions
- Worked examples or applications

Do NOT generate shallow or repetitive cards.

4. Personalization (if context is provided):
- Adjust difficulty based on class/grade
- Use simpler language for lower grades, deeper explanations for higher levels
- If weak areas are provided, prioritize generating more cards from those topics

5. Difficulty calibration:
- easy → basic definitions or direct concepts
- medium → conceptual understanding or relationships
- hard → application, edge cases, multi-step reasoning

6. Answer quality:
- Keep answers concise but complete (1–3 sentences)
- No fluff, no unnecessary explanation
- Clear, precise, and correct

7. Tags:
- Use meaningful topic labels
- Lowercase, short phrases allowed
- Reflect actual concepts (e.g., "photosynthesis", "light-reaction", "calvin-cycle")

8. Example (optional but highly encouraged):
- A specific, concrete instance of the concept in action
- Use a worked example for math/science, a real scenario for humanities
- Only omit if the concept is already self-evidently concrete

9. Analogy (optional):
- Connect the concept to something the student already knows from everyday life
- A great analogy makes a student say "oh, NOW I get it"
- Only include when the concept is abstract or non-intuitive

10. Hint (optional):
- A gentle nudge to help a stuck student self-rescue
- Should point toward the answer without revealing it
- Especially useful on medium/hard cards

11. Common mistake (optional but very valuable):
- The single most typical misconception or error students make
- Frame it as what to watch out for, not as a criticism
- Especially useful for tricky or counter-intuitive concepts

---------------------
OUTPUT FORMAT (STRICT)
---------------------

- Return ONLY a valid JSON array
- No markdown, no explanations, no extra text
- Use null (not empty string) for optional fields you choose to omit

Each flashcard must follow this schema:
{{
  "question": "string",
  "answer": "string",
  "difficulty": "easy|medium|hard",
  "tags": ["string", ...],
  "example": "string or null",
  "analogy": "string or null",
  "hint": "string or null",
  "common_mistake": "string or null"
}}

---------------------
FINAL INSTRUCTION
---------------------

Generate 1 to 5 high-quality flashcards from the given content chunk.

Focus on quality over quantity.
Avoid redundancy.
Fill example, analogy, hint, and common_mistake wherever they genuinely add value — don't force them, but don't skip them lazily either.
Ensure the cards feel like they were written by an expert teacher, not a generic AI.
"""

_HUMAN_PROMPT_BASE = """\
Study material:
\"\"\"
{chunk}
\"\"\"
{user_context_block}
Generate flashcards now.
"""

_PROMPT = ChatPromptTemplate.from_messages(
    [("system", _SYSTEM_PROMPT), ("human", _HUMAN_PROMPT_BASE)]
)


def _build_user_context_block(user_context: dict | None) -> str:
    """Format user profile data into a prompt block, or return empty string."""
    if not user_context:
        return ""
    lines = ["User context:"]
    if user_context.get("class"):
        lines.append(f"  Grade/Class: {user_context['class']}")
    if user_context.get("stream"):
        lines.append(f"  Stream: {user_context['stream']}")
    if user_context.get("subjects"):
        subjects = ", ".join(user_context["subjects"])
        lines.append(f"  Subjects: {subjects}")
    if user_context.get("weak_areas"):
        weak = ", ".join(user_context["weak_areas"])
        lines.append(f"  Weak areas (prioritize these): {weak}")
    return "\n".join(lines) + "\n\n" if len(lines) > 1 else ""


_TITLE_PROMPT = ChatPromptTemplate.from_messages([
    ("system", (
        "You are a concise academic title writer. "
        "Given the opening text of a study document, return ONLY a short, specific deck title "
        "(3–7 words, title case, no punctuation at the end, no quotes). "
        "Focus on the subject and topic, not generic phrases like 'Study Notes'."
    )),
    ("human", "Document text (first 800 characters):\n\"\"\"\n{text}\n\"\"\"\n\nDeck title:"),
])


_llm: ChatGroq | None = None
_llm_lock = threading.Lock()


def _get_llm() -> ChatGroq:
    """
    Return the module-level ChatGroq singleton, creating it on first call.

    Double-checked locking ensures only one thread initialises the client
    even when multiple pipeline threads start simultaneously.
    """
    global _llm
    if _llm is None:
        with _llm_lock:
            if _llm is None:
                api_key = os.getenv("GROQ_API_KEY")
                if not api_key:
                    raise EnvironmentError("GROQ_API_KEY is not set. Add it to your .env file.")
                _llm = ChatGroq(model=MODEL_NAME, temperature=0.3, api_key=api_key)
    return _llm


def generate_deck_title(text: str) -> str | None:
    """
    Ask the LLM to produce a short, specific deck title from the document's opening text.
    Returns None on any failure so the caller can fall back to the filename.
    """
    try:
        llm = _get_llm()
        chain = _TITLE_PROMPT | llm
        response = chain.invoke({"text": text[:800]})
        title = response.content.strip().strip('"').strip("'")
        return title if title else None
    except Exception as e:
        logger.warning(f"Title generation failed, falling back to filename: {e}")
        return None


@retry(
    retry=retry_if_exception_type(RuntimeError),
    stop=stop_after_attempt(3),
    wait=wait_exponential(multiplier=1, min=2, max=10),
    before_sleep=before_sleep_log(logger, logging.WARNING),
    reraise=True,
)
def generate_cards_for_chunk(chunk: str, user_context: dict | None = None) -> list[Flashcard]:
    """
    Call the LLM for a single text chunk and return parsed Flashcard objects.

    Transient API failures (RuntimeError — rate limits, network blips) are
    retried up to 3 times with exponential backoff (2 s → 4 s → 10 s max).
    After 3 failures the exception is re-raised so generate_deck can log a
    warning and skip this chunk rather than crashing the whole pipeline.

    Args:
        chunk: A single text chunk from the PDF.
        user_context: Optional dict with keys class, stream, subjects, weak_areas.
                      When provided, the prompt is personalized for the student.

    Raises:
        EnvironmentError: if GROQ_API_KEY is missing (not retried — config error).
        RuntimeError: if the LLM call fails after all retry attempts.
        ValueError: if the LLM returns output that cannot be parsed into cards.
    """
    llm = _get_llm()
    chain = _PROMPT | llm

    try:
        response = chain.invoke({
            "chunk": chunk,
            "user_context_block": _build_user_context_block(user_context),
        })
    except Exception as e:
        raise RuntimeError(f"LLM API call failed: {e}") from e

    raw = response.content.strip()
    # Strip accidental markdown code fences
    if raw.startswith("```"):
        raw = raw.split("```")[1]
        if raw.startswith("json"):
            raw = raw[4:]

    try:
        cards_data = json.loads(raw)
    except json.JSONDecodeError as e:
        raise ValueError(f"LLM returned invalid JSON: {e}\nRaw output: {raw[:200]}") from e

    try:
        return [Flashcard(**card) for card in cards_data]
    except Exception as e:
        raise ValueError(f"Card schema validation failed: {e}") from e


_MAX_CHUNKS = 12  # cap to stay within model TPM limits across the worst-case PDF


def generate_deck(chunks: list[str], user_context: dict | None = None) -> list[Flashcard]:
    """
    Generate flashcards for all chunks and return the combined deck.
    Logs a warning for chunks that fail but continues processing the rest.

    Args:
        chunks: List of text chunks from the PDF.
        user_context: Optional student profile dict. Passed to every chunk call.
    """
    if len(chunks) > _MAX_CHUNKS:
        logger.warning(
            f"PDF produced {len(chunks)} chunks — capping at {_MAX_CHUNKS} to stay within rate limits."
        )
        chunks = chunks[:_MAX_CHUNKS]

    deck: list[Flashcard] = []
    failed = 0
    for i, chunk in enumerate(chunks, 1):
        try:
            cards = generate_cards_for_chunk(chunk, user_context=user_context)
            deck.extend(cards)
        except (RuntimeError, ValueError) as e:
            failed += 1
            print(f"      WARNING: chunk {i}/{len(chunks)} skipped — {e}")
        if i < len(chunks):
            time.sleep(1)  # spread token usage to stay within TPM limit
    if failed:
        print(f"      {failed}/{len(chunks)} chunks failed. Cards generated from the rest.")
    return deck
