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

### [2026-04-10] — Phase 1 Hardening: Error Handling Audit + Phase 2 Prep

**WHAT changed:** `pipeline/ingest.py`, `pipeline/generate.py`, `run_pipeline.py`, `tests/test_pipeline.py`

**WHY it changed:** Full end-to-end audit before closing Phase 1 revealed 4 gaps: crash on missing file, silent acceptance of non-PDF inputs, silent swallowing of per-chunk LLM failures, and incompatibility with FastAPI's bytes-based file uploads.

**HOW it was done:**

1. **pipeline/ingest.py** — `extract_text` now accepts `str | bytes`. In path mode: validates `.pdf` extension (raises `ValueError` for anything else), explicitly checks `os.path.exists` before calling `fitz.open` (raises `FileNotFoundError` with a clean message). In bytes mode: calls `fitz.open(stream=pdf_bytes, filetype="pdf")` — used by the FastAPI endpoint so uploaded files don't need to be written to disk first.

2. **pipeline/generate.py** — `generate_cards_for_chunk` now raises specific exceptions instead of swallowing them: `RuntimeError` for LLM API failures (rate limit, network, bad key), `ValueError` for unparseable JSON or schema validation failures. `generate_deck` catches these per-chunk, prints a visible `WARNING: chunk N/M skipped — <reason>` line, and continues processing remaining chunks.

3. **run_pipeline.py** — `except ValueError` expanded to `except (ValueError, FileNotFoundError)` to surface the new file-not-found error cleanly.

4. **tests/test_pipeline.py** — 2 new error-path tests added: `test_ingest_rejects_non_pdf_extension` and `test_ingest_raises_on_missing_file`. Total: **10 tests, all passing**.

**Bugs fixed:**

| # | Bug | Location | Root Cause | Fix |
|---|-----|----------|------------|-----|
| 5 | Crash on missing file (unhandled `pymupdf.FileNotFoundError`) | `run_pipeline.py` | `fitz.open` raises `pymupdf.FileNotFoundError` (not stdlib), only `ValueError` was caught | Added explicit `os.path.exists` check in `ingest.py`; expanded `except` in `run_pipeline.py` |
| 6 | Non-PDF files accepted silently | `pipeline/ingest.py` | No extension validation — `fitz.open` handles `.txt` without error | Added `_ALLOWED_EXTENSIONS = {".pdf"}` check before opening |
| 7 | Silent chunk failures (LLM errors swallowed) | `pipeline/generate.py` | Broad `except (json.JSONDecodeError, Exception): return []` hid rate limit errors | Raised specific exceptions; `generate_deck` logs per-chunk warnings |
| 8 | Phase 2 incompatibility — path-only `extract_text` | `pipeline/ingest.py` | FastAPI uploads arrive as bytes, not file paths | Added `str \| bytes` overload; bytes path uses `fitz.open(stream=..., filetype="pdf")` |

**End-to-end test result:** `Virtual_Env.pdf` → 13 cards generated, all 10 unit tests passing, all 3 error scenarios (missing file, wrong extension, bytes input) verified manually.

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
- Unit tests (10/10 passing, no LLM or PDF dependencies): working
- End-to-end tested on a real PDF: 13 cards generated

**Next steps (Phase 2 — not yet started):**
- Wrap pipeline in FastAPI: `POST /upload` accepts PDF bytes, returns deck JSON
- Add deduplication pass to remove near-identical cards generated from overlapping chunks
- Refactor LLM client to module-level singleton (avoids rebuilding `ChatGroq` per chunk under concurrent load)
- Add integration tests that mock the Groq API response (CI should not need a real key)
- Explore `StreamingResponse` for large PDFs so the user sees cards as they generate

**Deferred (not Phase 2):**
- OCR for handwritten/scanned PDFs → Phase 6 (vision LLM fallback)
- `grade`, `stream`, `weak_areas` personalization → Phase 6 (user profiling + personalized prompts)
