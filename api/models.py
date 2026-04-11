"""Pydantic response models for the LilyFlashCard API.

These models drive both runtime validation and the OpenAPI schema shown at /docs.
"""

from pydantic import BaseModel, Field


class FlashcardOut(BaseModel):
    """A single flashcard with rich pedagogical fields."""

    question: str = Field(
        description="The question on the front of the card. Phrased to require active recall, not recognition.",
        examples=["What is the difference between a process and a thread?"],
    )
    answer: str = Field(
        description="Concise, accurate answer (1–3 sentences). No fluff.",
        examples=["A process is an independent program with its own memory space. A thread is a lightweight unit of execution that shares memory with other threads in the same process."],
    )
    difficulty: str = Field(
        description="Estimated difficulty level: `easy` | `medium` | `hard`.",
        examples=["medium"],
    )
    tags: list[str] = Field(
        description="1–3 lowercase topic tags that categorise the card.",
        examples=[["operating-systems", "concurrency", "threads"]],
    )
    example: str | None = Field(
        default=None,
        description="A concrete, specific instance of the concept in action. `null` when not applicable.",
        examples=["A web server spawns a new thread per request, all sharing the same database connection pool."],
    )
    analogy: str | None = Field(
        default=None,
        description="A real-world comparison that makes an abstract concept intuitive. `null` when not applicable.",
        examples=["Processes are like separate apartments; threads are like roommates sharing one apartment."],
    )
    hint: str | None = Field(
        default=None,
        description="A gentle nudge to help a stuck student self-rescue without revealing the answer. `null` when not applicable.",
        examples=["Think about what 'shared memory' implies for coordination."],
    )
    common_mistake: str | None = Field(
        default=None,
        description="The most frequent misconception students make on this concept. `null` when not applicable.",
        examples=["Confusing thread-safety with process isolation — threads share state, so race conditions are possible; processes do not."],
    )

    model_config = {
        "json_schema_extra": {
            "example": {
                "question": "What is the difference between a process and a thread?",
                "answer": "A process is an independent program with its own memory. A thread shares memory with sibling threads inside the same process.",
                "difficulty": "medium",
                "tags": ["operating-systems", "concurrency"],
                "example": "A web server spawns one thread per request, all sharing the same connection pool.",
                "analogy": "Processes are separate apartments; threads are roommates in the same apartment.",
                "hint": "Think about what 'shared memory' implies for coordination.",
                "common_mistake": "Assuming threads are isolated — they share state, so race conditions are possible.",
            }
        }
    }


class DeckOut(BaseModel):
    """A complete flashcard deck generated from an uploaded PDF."""

    deck_title: str = Field(
        description="Title of the deck. Defaults to the PDF filename (without extension) if not provided.",
        examples=["Biology Chapter 5 — Cell Division"],
    )
    source: str = Field(
        description="The original filename of the uploaded PDF.",
        examples=["bio_ch5.pdf"],
    )
    generated_at: str = Field(
        description="UTC ISO-8601 timestamp of when the deck was generated.",
        examples=["2026-04-10T14:23:01.456789+00:00"],
    )
    card_count: int = Field(
        description="Total number of flashcards in this deck after deduplication.",
        examples=[12],
    )
    cards: list[FlashcardOut] = Field(
        description="The ordered list of generated flashcards.",
    )

    model_config = {
        "json_schema_extra": {
            "example": {
                "deck_title": "Biology Chapter 5 — Cell Division",
                "source": "bio_ch5.pdf",
                "generated_at": "2026-04-10T14:23:01.456789+00:00",
                "card_count": 1,
                "cards": [FlashcardOut.model_config["json_schema_extra"]["example"]],
            }
        }
    }


class HealthOut(BaseModel):
    """Server health status."""

    status: str = Field(description="`ok` when the server is healthy.", examples=["ok"])
    pipeline_slots_free: int = Field(
        description="Number of pipeline worker slots currently available (out of the configured maximum).",
        examples=[8],
    )
