"use client";

import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { AlertCircle, Loader2, Send, Sparkles, X } from "lucide-react";
import type { LessonModule } from "@/types/lesson";
import { buildGeminiHeaders } from "@/lib/storage";
import { RichText } from "@/components/ui/RichText";

interface SelectionAnchor {
  text: string;
  x: number;
  top: number;
  bottom: number;
}

interface TutorMessage {
  role: "user" | "model";
  text: string;
}

const MAX_FOLLOW_UPS = 2;
const IGNORED_SELECTOR =
  "input, textarea, select, button, a, [role='button'], [data-lectra-ignore-selection='true'], [data-lectra-tutor-popover='true']";

function nodeInsideIgnored(node: Node | null): boolean {
  if (!node) return false;
  const el = node instanceof HTMLElement ? node : node.parentElement;
  if (!el) return false;
  return Boolean(el.closest(IGNORED_SELECTOR));
}

export function SelectionTutorPopover({
  containerRef,
  module,
  lessonTitle,
}: {
  containerRef: RefObject<HTMLElement | null>;
  module: LessonModule;
  lessonTitle: string;
}) {
  const [anchor, setAnchor] = useState<SelectionAnchor | null>(null);
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<TutorMessage[]>([]);
  const [streaming, setStreaming] = useState(false);
  const [error, setError] = useState<{ message: string; isRateLimit?: boolean } | null>(null);
  const [followUpInput, setFollowUpInput] = useState("");
  const [followUpCount, setFollowUpCount] = useState(0);

  const popoverRef = useRef<HTMLDivElement>(null);
  const scrollBodyRef = useRef<HTMLDivElement>(null);
  const abortRef = useRef<AbortController | null>(null);

  const closePopover = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    setOpen(false);
    setAnchor(null);
    setMessages([]);
    setStreaming(false);
    setError(null);
    setFollowUpInput("");
    setFollowUpCount(0);
  }, []);

  // Abort in-flight stream on unmount and detach ref so finally never sets state after unmount.
  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      abortRef.current = null;
    };
  }, []);

  // Auto-scroll streamed answer body to bottom.
  useEffect(() => {
    if (!open || !scrollBodyRef.current) return;
    scrollBodyRef.current.scrollTop = scrollBodyRef.current.scrollHeight;
  }, [messages, open]);

  // Detect text selection inside the reading area when popover is closed.
  useEffect(() => {
    if (open) return;

    let settleTimer: ReturnType<typeof setTimeout> | null = null;

    const inspectSelection = () => {
      const container = containerRef.current;
      if (!container) return;

      const sel = window.getSelection();
      if (!sel || sel.isCollapsed || sel.rangeCount === 0) {
        setAnchor(null);
        return;
      }

      const text = sel.toString().replace(/\s+/g, " ").trim();
      if (text.length < 4 || text.length > 1200) {
        setAnchor(null);
        return;
      }

      const range = sel.getRangeAt(0);
      const ancestor = range.commonAncestorContainer;
      if (!container.contains(ancestor)) {
        setAnchor(null);
        return;
      }

      if (
        nodeInsideIgnored(ancestor) ||
        nodeInsideIgnored(sel.anchorNode) ||
        nodeInsideIgnored(sel.focusNode)
      ) {
        setAnchor(null);
        return;
      }

      const rect = range.getBoundingClientRect();
      if (rect.width === 0 && rect.height === 0) {
        setAnchor(null);
        return;
      }

      const centerX = rect.left + rect.width / 2;
      setAnchor({
        text,
        x: Math.max(96, Math.min(centerX, window.innerWidth - 96)),
        top: rect.top,
        bottom: rect.bottom,
      });
    };

    const scheduleInspect = () => {
      if (settleTimer) clearTimeout(settleTimer);
      settleTimer = setTimeout(inspectSelection, 60);
    };

    const onSelectionChange = () => {
      const sel = window.getSelection();
      if (!sel || sel.isCollapsed) {
        setAnchor(null);
      }
    };

    const onScroll = () => {
      setAnchor(null);
    };

    document.addEventListener("mouseup", scheduleInspect);
    document.addEventListener("keyup", scheduleInspect);
    document.addEventListener("touchend", scheduleInspect);
    document.addEventListener("selectionchange", onSelectionChange);
    window.addEventListener("scroll", onScroll, { passive: true });

    return () => {
      if (settleTimer) clearTimeout(settleTimer);
      document.removeEventListener("mouseup", scheduleInspect);
      document.removeEventListener("keyup", scheduleInspect);
      document.removeEventListener("touchend", scheduleInspect);
      document.removeEventListener("selectionchange", onSelectionChange);
      window.removeEventListener("scroll", onScroll);
    };
  }, [containerRef, open]);

  // Close popover on Escape or outside click.
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        closePopover();
      }
    };
    const onMouseDown = (e: MouseEvent) => {
      if (popoverRef.current && !popoverRef.current.contains(e.target as Node)) {
        closePopover();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("mousedown", onMouseDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("mousedown", onMouseDown);
    };
  }, [open, closePopover]);

  const runTutorStream = useCallback(
    async (
      selectedText: string,
      followUpQuestion?: string,
      priorHistory?: TutorMessage[],
    ) => {
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      setStreaming(true);
      setError(null);

      // Append placeholder assistant message to stream chunks into.
      setMessages((prev) => [...prev, { role: "model", text: "" }]);

      const deepDive =
        module.detailedExplanation && module.detailedExplanation.length > 0
          ? module.detailedExplanation.join("\n\n")
          : module.extraContent.explanation;

      const workedExample = module.workedExample
        ? `${module.workedExample.title}: ${module.workedExample.scenario} -> ${module.workedExample.result}`
        : undefined;

      try {
        const res = await fetch("/api/ask-selection", {
          method: "POST",
          headers: buildGeminiHeaders(),
          signal: controller.signal,
          body: JSON.stringify({
            selectedText: selectedText.slice(0, 1450),
            followUpQuestion: followUpQuestion?.slice(0, 480),
            history: priorHistory
              ?.slice(-4)
              .filter((t) => t.text.trim().length > 0)
              .map((t) => ({ role: t.role, text: t.text.slice(0, 3800) })),
            moduleContext: {
              lessonTitle: lessonTitle.slice(0, 280),
              moduleTitle: module.title.slice(0, 280),
              coreSummary: module.coreContent.summary.slice(0, 2800),
              coreKeyPoints: module.coreContent.keyPoints
                .slice(0, 12)
                .map((p) => p.slice(0, 1400)),
              deepDive: deepDive.slice(0, 5500),
              workedExample: workedExample?.slice(0, 2400),
            },
          }),
        });

        if (!res.ok || !res.body) {
          let errMsg = "Could not explain this selection right now.";
          let isRateLimit = res.status === 429;
          try {
            const data = (await res.json()) as { error?: string; hint?: string; code?: string };
            if (data.code === "DEMO_RATE_LIMITED") isRateLimit = true;
            if (data.error) {
              errMsg = data.hint ? `${data.error} ${data.hint}` : data.error;
            }
          } catch {
            // ignore json parse error
          }
          const failure = new Error(errMsg) as Error & { isRateLimit?: boolean };
          failure.isRateLimit = isRateLimit;
          throw failure;
        }

        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let accumulated = "";

        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          if (controller.signal.aborted) break;
          accumulated += decoder.decode(value, { stream: true });
          const snapshot = accumulated;
          setMessages((prev) => {
            if (prev.length === 0) return prev;
            const next = [...prev];
            next[next.length - 1] = { role: "model", text: snapshot };
            return next;
          });
        }
        accumulated += decoder.decode();
        if (accumulated) {
          setMessages((prev) => {
            if (prev.length === 0) return prev;
            const next = [...prev];
            next[next.length - 1] = { role: "model", text: accumulated };
            return next;
          });
        }
      } catch (err) {
        if (controller.signal.aborted) return;
        const isRateLimit = Boolean(
          err && typeof err === "object" && "isRateLimit" in err && (err as { isRateLimit?: boolean }).isRateLimit,
        );
        setError({
          message: err instanceof Error ? err.message : "Something went wrong.",
          isRateLimit,
        });
        // Remove empty placeholder assistant message on error.
        setMessages((prev) =>
          prev.length > 0 && prev[prev.length - 1].role === "model" && !prev[prev.length - 1].text
            ? prev.slice(0, -1)
            : prev,
        );
      } finally {
        if (abortRef.current === controller) {
          abortRef.current = null;
          setStreaming(false);
        }
      }
    },
    [lessonTitle, module],
  );

  const handleOpenTutor = () => {
    if (!anchor) return;
    setOpen(true);
    setMessages([]);
    setFollowUpCount(0);
    setFollowUpInput("");
    void runTutorStream(anchor.text);
  };

  const handleFollowUpSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const q = followUpInput.trim();
    if (!q || !anchor || streaming || followUpCount >= MAX_FOLLOW_UPS) return;

    const historySnapshot = [...messages];
    setMessages((prev) => [...prev, { role: "user", text: q }]);
    setFollowUpInput("");
    setFollowUpCount((c) => c + 1);
    void runTutorStream(anchor.text, q, historySnapshot);
  };

  // Compute safe desktop popover position near selection anchor.
  const desktopPopoverStyle = (): React.CSSProperties => {
    if (!anchor || typeof window === "undefined") return {};
    const cardW = Math.min(window.innerWidth * 0.92, 440);
    const left = Math.max(16, Math.min(anchor.x - cardW / 2, window.innerWidth - cardW - 16));
    const spaceBelow = window.innerHeight - anchor.bottom;
    const placeBelow = spaceBelow >= 300 || anchor.top < 260;
    if (placeBelow) {
      return {
        left,
        top: Math.min(Math.max(68, anchor.bottom + 10), window.innerHeight - 260),
      };
    }
    return {
      left,
      bottom: Math.max(20, window.innerHeight - anchor.top + 10),
    };
  };

  return (
    <>
      {/* Floating Pill above Text Selection */}
      <AnimatePresence>
        {anchor && !open && (
          <motion.button
            type="button"
            data-lectra-tutor-popover="true"
            initial={{ opacity: 0, y: 6, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 4, scale: 0.95 }}
            transition={{ duration: 0.14 }}
            onMouseDown={(e) => e.preventDefault()}
            onClick={handleOpenTutor}
            style={{
              left: anchor.x,
              top: Math.max(64, anchor.top - 44),
              transform: "translateX(-50%)",
              borderColor: "var(--accent-border-strong)",
              boxShadow: "0 8px 24px -6px rgba(26, 26, 25, 0.22)",
            }}
            className="lectra-card lectra-no-print fixed z-50 inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-3.5 py-1.5 text-xs font-semibold text-[var(--text-primary)] transition hover:scale-[1.02] print:hidden"
          >
            <Sparkles size={13} style={{ color: "var(--accent)" }} />
            <span>อธิบายตรงนี้</span>
            <span className="text-[var(--text-muted)]">· Ask Lectra</span>
          </motion.button>
        )}
      </AnimatePresence>

      {/* Anchored Popover (Desktop) / Bottom Sheet (Mobile) */}
      <AnimatePresence>
        {anchor && open && (
          <motion.div
            ref={popoverRef}
            role="dialog"
            aria-label="Lectra micro-tutor explanation"
            data-lectra-tutor-popover="true"
            initial={{ opacity: 0, y: 10, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.98 }}
            transition={{ duration: 0.18, ease: "easeOut" }}
            style={
              typeof window !== "undefined" && window.innerWidth >= 640
                ? {
                    ...desktopPopoverStyle(),
                    boxShadow: "0 16px 40px -10px rgba(26, 26, 25, 0.24)",
                  }
                : { boxShadow: "0 -8px 32px -6px rgba(26, 26, 25, 0.25)" }
            }
            className="lectra-card lectra-no-print fixed inset-x-3 bottom-3 z-50 flex max-h-[75vh] flex-col overflow-hidden rounded-2xl border border-[var(--border-card)] print:hidden sm:inset-auto sm:max-h-[min(70vh,520px)] sm:w-[min(92vw,440px)]"
          >
            {/* Top Header */}
            <div className="flex items-center justify-between border-b border-[var(--border-divider)] px-4 py-3">
              <div className="flex items-center gap-2">
                <span
                  className="flex h-6 w-6 items-center justify-center rounded-lg border"
                  style={{
                    borderColor: "var(--accent-border)",
                    backgroundColor: "var(--accent-soft)",
                    color: "var(--accent)",
                  }}
                >
                  <Sparkles size={13} />
                </span>
                <span className="text-sm font-semibold text-[var(--text-primary)]">
                  Lectra Micro-Tutor
                </span>
                {streaming && (
                  <Loader2
                    size={13}
                    className="animate-spin"
                    style={{ color: "var(--accent)" }}
                  />
                )}
              </div>

              <button
                type="button"
                onClick={closePopover}
                aria-label="Close micro-tutor"
                className="rounded-lg p-1 text-[var(--text-muted)] transition hover:bg-[var(--bg-control-hover)] hover:text-[var(--text-primary)]"
              >
                <X size={15} />
              </button>
            </div>

            {/* Quoted Selection Excerpt */}
            <div className="border-b border-[var(--border-divider)] bg-[var(--bg-card-subtle)] px-4 py-2.5">
              <div
                className="line-clamp-2 border-l-2 pl-2.5 text-xs italic leading-relaxed text-[var(--text-secondary)]"
                style={{ borderColor: "var(--accent)" }}
              >
                “{anchor.text}”
              </div>
            </div>

            {/* Scrollable Streamed Conversation */}
            <div
              ref={scrollBodyRef}
              style={{ ["--lectra-font-size" as string]: "15.5px" }}
              className="flex-1 space-y-3 overflow-y-auto px-4 py-3.5"
            >
              {messages.map((msg, idx) =>
                msg.role === "user" ? (
                  <div key={idx} className="flex justify-end">
                    <div
                      className="max-w-[85%] rounded-2xl border px-3.5 py-2 text-xs font-medium leading-relaxed"
                      style={{
                        borderColor: "var(--accent-border)",
                        backgroundColor: "var(--accent-soft)",
                        color: "var(--accent-ink)",
                      }}
                    >
                      {msg.text}
                    </div>
                  </div>
                ) : (
                  <div key={idx} className="text-[var(--text-primary)]">
                    {msg.text ? (
                      <RichText text={msg.text} className="space-y-2.5" />
                    ) : (
                      <div className="flex items-center gap-2 py-2 text-xs text-[var(--text-muted)]">
                        <Loader2 size={13} className="animate-spin" />
                        กำลังอธิบายให้เข้าใจง่ายๆ…
                      </div>
                    )}
                  </div>
                ),
              )}

              {error && (
                <div
                  className="flex items-start gap-2 rounded-xl border p-3 text-xs leading-relaxed"
                  style={
                    error.isRateLimit
                      ? {
                          borderColor: "var(--warning-border)",
                          backgroundColor: "var(--warning-soft)",
                          color: "var(--warning-ink)",
                        }
                      : {
                          borderColor: "var(--danger-border)",
                          backgroundColor: "var(--danger-soft)",
                          color: "var(--danger-ink)",
                        }
                  }
                >
                  <AlertCircle size={14} className="mt-0.5 shrink-0" />
                  <span>{error.message}</span>
                </div>
              )}
            </div>

            {/* Follow-up Input Footer (up to 2 quick follow-ups) */}
            <div className="border-t border-[var(--border-divider)] bg-[var(--bg-card-subtle)] px-3.5 py-2.5">
              {followUpCount < MAX_FOLLOW_UPS ? (
                <form onSubmit={handleFollowUpSubmit} className="flex items-center gap-2">
                  <input
                    type="text"
                    value={followUpInput}
                    onChange={(e) => setFollowUpInput(e.target.value)}
                    disabled={streaming}
                    placeholder="ถามต่อสั้นๆ… / Ask a follow-up…"
                    className="min-w-0 flex-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-1.5 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none transition focus:border-[var(--accent)] disabled:opacity-50"
                  />
                  <button
                    type="submit"
                    disabled={streaming || !followUpInput.trim()}
                    aria-label="Send follow-up question"
                    className="lectra-btn-primary inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl transition disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <Send size={13} />
                  </button>
                </form>
              ) : (
                <p className="text-center text-[11px] text-[var(--text-muted)]">
                  Highlight another passage anytime to start a fresh micro-explanation.
                </p>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
