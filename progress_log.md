# LilyFlashCard
> PDF-to-flashcard pipeline that ingests a typed PDF, chunks its text, calls a Groq LLM, and writes a structured JSON deck with rich pedagogical fields — built for the Cuemath hiring challenge.

---

## Change Log

### [2026-04-10] — Phase 1 Complete: Full Pipeline Scaffolded, Tested, and End-to-End Verified

**WHAT changed:** Entire project — created from scratch.
Files added: `pipeline/ingest.py`, `pipeline/chunk.py`, `pipeline/generate.py`, `pipeline/output.py`, `run_pipeline.py`, `tests/test_pipeline.py`, `requirements.txt`, `.env.example`, `.gitignore`, `README.md`, plus `pipeline/__init__.py` and directory scaffolding for `data/`, `output/`.

**WHY it changed:** Initial build. Goal was a working, tested, end-to-end pipeline for Phase 1 of the Cuemath hiring challenge.

**HOW it was done:**

1. **pipeline/ingest.py** — Uses PyMuPDF (`fitz`) to extract embedded text from a PDF. Computes average characters per page; if below 100, raises a `ValueError` with a user-facing message explaining that handwritten/scanned PDFs are not yet supported (OCR deferred to a later phase). `FileNotFoundError` propagates naturally from `fitz.open`.

2. **pipeline/chunk.py** — Wraps LangChain's `RecursiveCharacterTextSplitter` (chunk size 1000 chars, overlap 150, separators ordered from paragraph → newline → sentence → word → character). Returns only non-empty stripped chunks. Parameters tuned so each chunk maps to 1–2 flashcards without losing cross-sentence context.

3. **pipeline/generate.py** — Defines the `Flashcard` Pydantic v2 model (8 fields: `question`, `answer`, `difficulty`, `tags`, `example`, `analogy`, `hint`, `common_mistake`). Last four are `str | None` — optional and nullable. Builds a `ChatPromptTemplate` with a detailed system prompt (active-recall principles, coverage rules, difficulty calibration, per-field instructions). Calls `ChatGroq` at temperature 0.3. Parses the LLM JSON response with a markdown code-fence stripper before `json.loads`. Falls back to an empty list on any parse failure rather than crashing the pipeline.

4. **pipeline/output.py** — `build_deck_json` wraps a list of `Flashcard` objects in a metadata envelope (`deck_title`, `source`, `generated_at` in UTC ISO-8601, `card_count`, `cards`). `save_deck` creates the output directory if needed, auto-generates filename from `deck_title` (spaces → underscores, slashes → dashes), and writes indented UTF-8 JSON.

5. **run_pipeline.py** — `argparse` CLI. Accepts positional `pdf` path, optional `--title` and `--out` (defaults to `./output`). Prints 4-step progress (`[1/4]` through `[4/4]`) with counts. Exits with code 1 on `ValueError` from ingest or if the LLM produces zero cards.

6. **tests/test_pipeline.py** — 8 unit tests covering `chunk_text` (long text splits, empty input, short text stays one chunk) and `output.py` (deck envelope structure, default title from filename, JSON round-trip, rich-field serialization including nullable fields, auto-filename generation). No LLM calls or real PDFs required.

**Side effects / Warnings:**
- `MODEL_NAME` env var defaults to `"openai/gpt-oss-120b"` but the runtime uses `ChatGroq`, so this default will fail unless a valid Groq model name is set in `.env` (e.g., `llama3-70b-8192`).
- LLM is re-instantiated per chunk (`_build_llm()` called inside `generate_cards_for_chunk`). This is correct but slightly wasteful; safe to refactor to a module-level singleton later.
- A broad `except (json.JSONDecodeError, Exception)` silently swallows LLM errors per chunk — useful for resilience but makes debugging failures harder without verbose logging.

---

**Bugs fixed during this session:**

| # | Bug | Location | Root Cause | Fix |
|---|-----|----------|------------|-----|
| 1 | `NameError: name '_MODEL' is not defined` | `pipeline/generate.py`, `_build_llm()` | Variable renamed from `_MODEL` to `MODEL_NAME` but the reference in `_build_llm` was not updated | Updated reference to `MODEL_NAME` |
| 2 | LangChain `KeyError` on `{` in system prompt | `pipeline/generate.py`, `_SYSTEM_PROMPT` | JSON schema example in the prompt used single braces `{}` which LangChain's `ChatPromptTemplate` interprets as template variables | Escaped all literal braces in the schema example with double braces `{{}}` |
| 3 | `ModuleNotFoundError: No module named 'langchain.text_splitter'` | `pipeline/chunk.py` | LangChain v1+ moved text splitters to a standalone package | Changed import to `from langchain_text_splitters import RecursiveCharacterTextSplitter`; added `langchain-text-splitters` to requirements |
| 4 | `ModuleNotFoundError: No module named 'langchain.prompts'` | `pipeline/generate.py` | LangChain v1+ moved core prompt classes | Changed import to `from langchain_core.prompts import ChatPromptTemplate` |

---

**End-to-end test result:** `Virtual_Env.pdf` → 13 cards generated, all 8 rich fields populated where applicable, deck saved to `output/Virtual_Env.json`.

---

## Dependencies

| Library | Version | Added | Reason |
|---------|---------|-------|--------|
| `pymupdf` | 1.24.5 | 2026-04-10 | PDF text extraction (`fitz`) |
| `langchain` | >=1.0 | 2026-04-10 | LangChain core (prompt templates, chain composition) |
| `langchain-groq` | >=0.3 | 2026-04-10 | Groq LLM integration via `ChatGroq` |
| `langchain-text-splitters` | >=0.3 | 2026-04-10 | `RecursiveCharacterTextSplitter` (moved out of `langchain` core in v1+) |
| `python-dotenv` | 1.0.1 | 2026-04-10 | Load `GROQ_API_KEY` and `MODEL_NAME` from `.env` |
| `pydantic` | 2.8.2 | 2026-04-10 | `Flashcard` model with validation and `model_dump()` serialization |

---

## Security Issues

| Issue | Severity | Date Found | Resolution |
|-------|----------|------------|------------|
| `GROQ_API_KEY` must not be committed | Medium | 2026-04-10 | `.env` listed in `.gitignore`; `.env.example` provided as template with no real values |

---

## Reversed Decisions

| Decision | Date Made | Date Reversed | Why Reversed |
|----------|-----------|---------------|--------------|
| N/A — no reversals this session | — | — | — |

---

## Current Status

**Last updated:** 2026-04-10

**State:** Phase 1 is complete and working.
- PDF ingestion with handwritten-PDF guard: working
- Text chunking: working
- LLM flashcard generation (Groq, via LangChain): working
- JSON deck output with metadata envelope: working
- CLI entry point (`run_pipeline.py`): working
- Unit tests (8/8 passing, no LLM or PDF dependencies): working
- End-to-end tested on a real PDF: 13 cards generated

**Next steps (Phase 2 — not yet started):**
- Add OCR support for scanned/handwritten PDFs (e.g., via `pytesseract` or a cloud vision API)
- Expose user context parameters (`grade`, `stream`, `weak_areas`) via CLI flags and thread them into the LLM prompt
- Add a deduplication pass to remove near-identical cards across chunks
- Consider persisting the LLM client as a module-level singleton instead of re-building per chunk
- Add integration tests that mock the Groq API response
- Explore streaming output for large PDFs so the user sees cards as they are generated
