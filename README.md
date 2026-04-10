# LilyFlashCard

> Turn any PDF into a smart flashcard deck — powered by LLM, built for deep learning.

LilyFlashCard is not your average flashcard app. Instead of just showing you a question and answer, every card is enriched with a concrete **example**, a relatable **analogy**, a self-rescue **hint**, and the most common **mistake** students make — so you understand concepts, not just memorize them.

---

## What makes this different

| Standard flashcard app | LilyFlashCard |
|---|---|
| Question + Answer | Question + Answer + Example + Analogy + Hint + Common Mistake |
| Manual card creation | Upload a PDF → cards generated automatically |
| Same cards for everyone | Personalized by grade, stream, and weak areas *(coming soon)* |
| Static review order | FSRS spaced repetition — reviews scheduled by science *(coming soon)* |

---

## How it works

```
PDF → extract text → chunk → LLM → structured JSON deck
```

1. **Ingest** — PyMuPDF extracts embedded text. Handwritten/scanned PDFs are detected and rejected early with a clear message.
2. **Chunk** — LangChain splits text into ~1000-character overlapping windows, preserving context at boundaries.
3. **Generate** — A Groq-hosted LLM (configurable via `MODEL_NAME`) reads each chunk and outputs 1–5 rich flashcards per chunk.
4. **Output** — Cards are saved as a structured JSON deck file, ready to be consumed by the API and frontend.

---

## Sample output

```json
{
  "deck_title": "Python Virtual Environments",
  "card_count": 13,
  "cards": [
    {
      "question": "What problem does a Python virtual environment solve?",
      "answer": "It isolates project dependencies so different projects can use different package versions without conflicting.",
      "difficulty": "easy",
      "tags": ["virtual-environment", "python", "dependency-management"],
      "example": "Project A needs requests==2.28, Project B needs requests==2.31 — both can coexist with separate venvs.",
      "analogy": "Like having separate toolboxes for each job — you only bring the tools that job needs.",
      "hint": "Think about what happens when two projects need different versions of the same package.",
      "common_mistake": "Installing packages globally and wondering why they disappear after activating a venv."
    }
  ]
}
```

---

## Setup

### Prerequisites
- Python 3.11+
- A [Groq API key](https://console.groq.com/) (free tier is sufficient)

### Install

```bash
git clone https://github.com/Sakshammp4/lily_flash_card.git
cd lily_flash_card

pip install -r requirements.txt
```

### Configure

```bash
cp .env.example .env
# Open .env and add your GROQ_API_KEY
```

You can also set `MODEL_NAME` in `.env` to use a different Groq model (defaults to `openai/gpt-oss-120b`).

### Run

```bash
python run_pipeline.py path/to/your.pdf --title "My Deck"
```

Output is saved to `./output/<title>.json`.

---

## Project structure

```
lily_flash_card/
├── pipeline/
│   ├── ingest.py       # PDF text extraction + handwritten detection
│   ├── chunk.py        # LangChain text splitting
│   ├── generate.py     # LLM prompt + Flashcard model
│   └── output.py       # JSON serialization
├── tests/              # Unit tests (no LLM calls required)
├── run_pipeline.py     # CLI entry point
├── requirements.txt
└── .env.example
```

---

## Running tests

```bash
python -m pytest tests/ -v
```

All tests run locally with no API calls or real PDFs needed.

---

## Roadmap

| Phase | Status |
|---|---|
| Phase 1 — PDF → JSON pipeline | ✅ Complete |
| Phase 2 — FastAPI backend | 🔜 Next |
| Phase 3 — Supabase auth + persistence | Planned |
| Phase 4 — FSRS spaced repetition | Planned |
| Phase 5 — Next.js frontend | Planned |
| Phase 6 — Personalization + Chat with PDF | Planned |

---

## Tech stack

| Component | Technology |
|---|---|
| PDF Ingestion | PyMuPDF |
| Chunking | LangChain |
| LLM | Groq API |
| Spaced Repetition | py-fsrs *(Phase 4)* |
| Database | Supabase *(Phase 3)* |
| API | FastAPI *(Phase 2)* |
| Frontend | Next.js *(Phase 5)* |
