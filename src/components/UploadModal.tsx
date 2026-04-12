"use client";

import { useCallback, useRef, useState } from "react";
import api, { getApiError } from "@/lib/api";
import Spinner from "@/components/Spinner";
import ErrorAlert from "@/components/ErrorAlert";

// Geometric upload icon
function IconUpload({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
      <polyline points="17 8 12 3 7 8" />
      <line x1="12" y1="3" x2="12" y2="15" />
    </svg>
  );
}

interface UploadModalProps {
  onClose: () => void;
  onSuccess: (deckId: string) => void;
}

type UploadState = "idle" | "uploading" | "error";

export default function UploadModal({ onClose, onSuccess }: UploadModalProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [state, setState] = useState<UploadState>("idle");
  const [error, setError] = useState("");
  const [dragging, setDragging] = useState(false);
  const [fileName, setFileName] = useState("");

  async function uploadFile(file: File) {
    // Check MIME type (not just extension — extension can be spoofed)
    if (file.type !== "application/pdf") {
      setError("Only PDF files are supported.");
      return;
    }
    // 50 MB cap — server will also reject larger files but fail fast here
    if (file.size > 50 * 1024 * 1024) {
      setError("File is too large. Maximum size is 50 MB.");
      return;
    }

    setState("uploading");
    setError("");

    const formData = new FormData();
    formData.append("file", file);

    try {
      const { data } = await api.post("/upload", formData, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      const deckId = data.deck_id ?? data.id;
      onSuccess(deckId); // parent closes modal and navigates
    } catch (err: unknown) {
      const status = (err as { response?: { status?: number } })?.response?.status;
      if (status === 400) {
        // Pass through the exact backend message — it already explains page limits clearly
        setError(getApiError(err, "Invalid PDF. Check the file and try again."));
      } else if (status === 422) {
        setError("No flashcards could be generated from this PDF. Try a different document with more study content.");
      } else if (status === 503) {
        setError("Server is busy right now. Wait a moment and try again.");
      } else {
        setError("Upload failed. Please try again.");
      }
      setState("error");
    }
  }

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (file) {
      setFileName(file.name);
      uploadFile(file);
    }
  }

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      setFileName(file.name);
      uploadFile(file);
    }
  // uploadFile is stable within one modal mount; recreated on each open
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function handleDragOver(e: React.DragEvent) {
    e.preventDefault();
    setDragging(true);
  }

  return (
    <div
      className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 px-4 animate-fade-in"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="modal-card w-full max-w-md p-8 animate-scale-in">

        <div className="flex items-start justify-between mb-6">
          <div>
            <p className="text-[10px] font-mono uppercase tracking-widest text-[var(--color-text-muted)] mb-0.5">
              New Deck
            </p>
            <h2 className="text-xl font-bold text-[var(--color-text-primary)]">
              Upload a PDF
            </h2>
          </div>
          <button
            onClick={onClose}
            className="text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)] text-lg leading-none transition-colors mt-0.5"
          >
            ✕
          </button>
        </div>

        {state !== "uploading" && (
          <div
            onDrop={handleDrop}
            onDragOver={handleDragOver}
            onDragLeave={() => setDragging(false)}
            onClick={() => inputRef.current?.click()}
            className={`upload-dropzone mb-4 ${
              dragging ? "upload-dropzone-active" : ""
            }`}
          >
            <div className="w-16 h-16 mx-auto mb-4 rounded-xl bg-[var(--color-pastel-peach)] flex items-center justify-center">
              <IconUpload className="w-8 h-8 text-[var(--color-brand-black)]" />
            </div>
            <p className="text-sm font-semibold text-[var(--color-text-primary)] mb-1">
              {fileName || "Drag & drop your PDF here"}
            </p>
            <p className="text-xs text-[var(--color-text-muted)]">
              or click to browse
            </p>
            <div className="mt-3 flex gap-3 justify-center text-[10px] font-mono text-[var(--color-text-muted)]">
              <span className="bg-[var(--color-canvas)] border border-[var(--color-border-subtle)] rounded-full px-2.5 py-1">Text PDF — max 15 pages</span>
              <span className="bg-[var(--color-canvas)] border border-[var(--color-border-subtle)] rounded-full px-2.5 py-1">Handwritten — max 5 pages</span>
            </div>
            <input
              ref={inputRef}
              type="file"
              accept=".pdf"
              className="hidden"
              onChange={handleFileChange}
            />
          </div>
        )}

        {state === "uploading" && (
          <div className="upload-dropzone-active mb-4">
            <div className="flex justify-center mb-4">
              <div className="w-16 h-16 rounded-xl bg-[var(--color-pastel-peach)] flex items-center justify-center">
                <Spinner size="lg" />
              </div>
            </div>
            <p className="text-sm font-semibold text-[var(--color-text-primary)] mb-1">
              Generating your flashcards...
            </p>
            <p className="text-xs text-[var(--color-text-muted)]">
              {fileName} · This can take 10–30 seconds
            </p>
          </div>
        )}

        <ErrorAlert message={error} />
        {error && <div className="mb-4" />}

        <div className="flex gap-3">
          {state === "error" && (
            <button
              onClick={() => { setState("idle"); setFileName(""); setError(""); }}
              className="btn-primary flex-1"
            >
              Try Again
            </button>
          )}
          <button
            onClick={onClose}
            disabled={state === "uploading"}
            className="btn-secondary flex-1 disabled:opacity-50 disabled:cursor-not-allowed disabled:transform-none disabled:shadow-none"
          >
            {state === "uploading" ? "Please wait..." : "Cancel"}
          </button>
        </div>

      </div>
    </div>
  );
}
