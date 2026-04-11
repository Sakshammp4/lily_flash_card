"use client";

import { useCallback, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import api from "@/lib/api";

interface UploadModalProps {
  onClose: () => void;
  onSuccess: (deckId: string) => void;
}

type UploadState = "idle" | "uploading" | "error";

export default function UploadModal({ onClose, onSuccess }: UploadModalProps) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [state, setState] = useState<UploadState>("idle");
  const [error, setError] = useState("");
  const [dragging, setDragging] = useState(false);
  const [fileName, setFileName] = useState("");

  async function uploadFile(file: File) {
    if (!file.name.endsWith(".pdf")) {
      setError("Only PDF files are supported.");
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
      onSuccess(deckId);
      router.push(`/decks/${deckId}`);
    } catch (err: unknown) {
      const status = (err as { response?: { status?: number } })?.response?.status;
      if (status === 400) {
        setError("This PDF appears to be scanned or handwritten. Only digital/text PDFs are supported.");
      } else if (status === 422) {
        setError("No flashcards could be generated from this PDF. Try a different document.");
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
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  function handleDragOver(e: React.DragEvent) {
    e.preventDefault();
    setDragging(true);
  }

  function handleDragLeave() {
    setDragging(false);
  }

  return (
    <div
      className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 px-4"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="card w-full max-w-md p-8">

        {/* Header */}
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

        {/* Drop zone */}
        {state !== "uploading" && (
          <div
            onDrop={handleDrop}
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onClick={() => inputRef.current?.click()}
            className={`border-2 border-dashed rounded-xl p-10 text-center cursor-pointer transition-all mb-4 ${
              dragging
                ? "border-[var(--color-brand-yellow)] bg-yellow-50"
                : "border-[var(--color-border-subtle)] hover:border-[var(--color-brand-black)] hover:bg-gray-50"
            }`}
          >
            <div className="text-4xl mb-3 select-none">∫</div>
            <p className="text-sm font-semibold text-[var(--color-text-primary)] mb-1">
              {fileName || "Drag & drop your PDF here"}
            </p>
            <p className="text-xs text-[var(--color-text-muted)]">
              or click to browse — digital PDFs only
            </p>
            <input
              ref={inputRef}
              type="file"
              accept=".pdf"
              className="hidden"
              onChange={handleFileChange}
            />
          </div>
        )}

        {/* Uploading state */}
        {state === "uploading" && (
          <div className="border-2 border-dashed border-[var(--color-brand-yellow)] rounded-xl p-10 text-center mb-4 bg-yellow-50">
            <div className="flex justify-center mb-3">
              <div className="w-8 h-8 border-2 border-[var(--color-brand-black)] border-t-transparent rounded-full animate-spin" />
            </div>
            <p className="text-sm font-semibold text-[var(--color-text-primary)] mb-1">
              Generating your flashcards...
            </p>
            <p className="text-xs text-[var(--color-text-muted)]">
              {fileName} · This can take 10–30 seconds
            </p>
          </div>
        )}

        {/* Error */}
        {error && (
          <p className="text-xs text-[var(--color-accent-red)] bg-red-50 border border-red-200 rounded-lg px-3 py-2 mb-4">
            {error}
          </p>
        )}

        {/* Footer */}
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
            className="btn-secondary flex-1 disabled:opacity-40 disabled:cursor-not-allowed"
          >
            {state === "uploading" ? "Please wait..." : "Cancel"}
          </button>
        </div>

      </div>
    </div>
  );
}
