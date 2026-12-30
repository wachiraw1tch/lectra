"use client";

import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import {
  CheckCircle2,
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  ShieldCheck,
  Trash2,
  X,
} from "lucide-react";

export function ApiKeyModal({
  initialKey,
  onSave,
  onClear,
  onClose,
}: {
  initialKey: string;
  onSave: (key: string) => void;
  onClear: () => void;
  onClose: () => void;
}) {
  const [draft, setDraft] = useState(initialKey);
  const [visible, setVisible] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);

  const hasSavedKey = Boolean(initialKey.trim());

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = draft.trim();
    if (!trimmed) {
      onClear();
      onClose();
      return;
    }
    if (trimmed.length < 20 || trimmed.length > 256 || !/^[\x21-\x7E]+$/.test(trimmed)) {
      setValidationError("Please paste a valid Gemini API key (at least 20 printable characters).");
      return;
    }
    setValidationError(null);
    onSave(trimmed);
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="byok-modal-title"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="lectra-no-print fixed inset-0 z-50 flex items-center justify-center p-4 backdrop-blur-sm print:hidden"
      style={{ backgroundColor: "rgba(26, 26, 25, 0.42)" }}
    >
      <motion.div
        initial={{ opacity: 0, y: 12, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.18, ease: "easeOut" }}
        className="lectra-card relative w-full max-w-lg overflow-hidden rounded-3xl border border-[var(--border-card)] p-6 sm:p-7"
        style={{ boxShadow: "0 20px 48px -12px rgba(26, 26, 25, 0.28)" }}
      >
        <div
          aria-hidden
          className="absolute inset-x-0 top-0 h-[3px]"
          style={{ background: "var(--accent)" }}
        />

        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <span
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border"
              style={{
                borderColor: "var(--accent-border)",
                backgroundColor: "var(--accent-soft)",
                color: "var(--accent)",
              }}
            >
              <KeyRound size={18} />
            </span>
            <div>
              <h2
                id="byok-modal-title"
                className="text-lg font-bold tracking-tight text-[var(--text-primary)]"
              >
                Bring Your Own Gemini API Key
              </h2>
              <div className="mt-1 flex items-center gap-2">
                <span
                  className="inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold"
                  style={
                    hasSavedKey
                      ? {
                          borderColor: "var(--success-border)",
                          backgroundColor: "var(--success-soft)",
                          color: "var(--success-ink)",
                        }
                      : {
                          borderColor: "var(--border-subtle)",
                          backgroundColor: "var(--bg-pill-muted)",
                          color: "var(--text-secondary)",
                        }
                  }
                >
                  {hasSavedKey ? (
                    <>
                      <CheckCircle2 size={11} style={{ color: "var(--success)" }} />
                      Custom key active
                    </>
                  ) : (
                    "Using public server key"
                  )}
                </span>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close API key settings"
            className="rounded-xl p-1.5 text-[var(--text-muted)] transition hover:bg-[var(--bg-control-hover)] hover:text-[var(--text-primary)]"
          >
            <X size={16} />
          </button>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <label
              htmlFor="lectra-byok-input"
              className="mb-1.5 block text-xs font-semibold uppercase tracking-[0.11em] text-[var(--text-secondary)]"
            >
              Gemini API Key (Optional)
            </label>
            <div className="relative flex items-center">
              <input
                id="lectra-byok-input"
                type={visible ? "text" : "password"}
                value={draft}
                onChange={(e) => {
                  setDraft(e.target.value);
                  if (validationError) setValidationError(null);
                }}
                autoComplete="off"
                spellCheck={false}
                placeholder="AIzaSy..."
                className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-input)] py-2.5 pl-3.5 pr-11 font-mono text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none transition focus:border-[var(--accent)]"
              />
              <button
                type="button"
                onClick={() => setVisible((v) => !v)}
                aria-label={visible ? "Hide API key" : "Show API key"}
                className="absolute right-2 rounded-lg p-1.5 text-[var(--text-muted)] transition hover:bg-[var(--bg-control-hover)] hover:text-[var(--text-primary)]"
              >
                {visible ? <EyeOff size={15} /> : <Eye size={15} />}
              </button>
            </div>
            {validationError && (
              <p className="mt-1.5 text-xs font-medium" style={{ color: "var(--danger-ink)" }}>
                {validationError}
              </p>
            )}
          </div>

          {/* Privacy & Rate Limit Guarantee */}
          <div
            className="lectra-inset flex items-start gap-3 rounded-2xl border p-3.5 text-xs leading-relaxed text-[var(--text-secondary)]"
            style={{ borderColor: "var(--border-subtle)" }}
          >
            <ShieldCheck
              size={16}
              className="mt-0.5 shrink-0"
              style={{ color: "var(--success)" }}
            />
            <div className="space-y-1">
              <p>
                Stored <strong className="text-[var(--text-primary)]">only in your browser</strong>{" "}
                (<code className="font-mono">localStorage</code>) and forwarded per request via{" "}
                <code className="font-mono">x-gemini-api-key</code>. Never stored or logged on the
                server.
              </p>
              <p>
                Supplying your own key bypasses public demo IP rate limits for uninterrupted study.
              </p>
            </div>
          </div>

          <a
            href="https://aistudio.google.com/apikey"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 text-xs font-semibold underline underline-offset-4 transition hover:opacity-80"
            style={{ color: "var(--accent-ink)" }}
          >
            Get a free Gemini API key from Google AI Studio
            <ExternalLink size={12} />
          </a>

          {/* Actions */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-divider)] pt-4">
            {hasSavedKey ? (
              <button
                type="button"
                onClick={() => {
                  onClear();
                  onClose();
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold transition hover:brightness-97"
                style={{
                  borderColor: "var(--danger-border)",
                  backgroundColor: "var(--danger-soft)",
                  color: "var(--danger-ink)",
                }}
              >
                <Trash2 size={13} />
                Remove Key
              </button>
            ) : (
              <span />
            )}

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-control)] px-4 py-2 text-xs font-semibold text-[var(--text-secondary)] transition hover:border-[var(--border-strong)] hover:bg-[var(--bg-control-hover)] hover:text-[var(--text-primary)]"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="lectra-btn-primary rounded-xl px-5 py-2 text-xs font-semibold transition active:scale-[0.99]"
              >
                Save Key
              </button>
            </div>
          </div>
        </form>
      </motion.div>
    </div>
  );
}
