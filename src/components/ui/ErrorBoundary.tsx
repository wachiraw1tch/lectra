"use client";

import { Component, type ErrorInfo, type ReactNode } from "react";
import { AlertTriangle, RotateCcw } from "lucide-react";

interface ErrorBoundaryProps {
  children: ReactNode;
  resetKey?: string | number;
  fallbackTitle?: string;
  fallbackDescription?: string;
  compact?: boolean;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

/**
 * Resilient editorial React Error Boundary that isolates malformed LLM visual specs
 * or popover rendering faults so the rest of the study workspace never white-screens.
 */
export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.warn("[Lectra ErrorBoundary] Caught render error:", error, info.componentStack);
  }

  componentDidUpdate(prevProps: ErrorBoundaryProps) {
    if (this.state.hasError && prevProps.resetKey !== this.props.resetKey) {
      this.setState({ hasError: false });
    }
  }

  handleReset = () => {
    this.setState({ hasError: false });
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    const {
      fallbackTitle = "This component encountered a display issue",
      fallbackDescription = "Your lesson content and progress are safe. Click Try again to reload this panel.",
      compact = false,
    } = this.props;

    if (compact) {
      return (
        <div
          role="alert"
          className="lectra-card lectra-no-print fixed bottom-5 left-5 z-40 flex items-center gap-3 rounded-2xl border px-4 py-2.5 text-xs print:hidden"
          style={{
            borderColor: "var(--warning-border)",
            backgroundColor: "var(--warning-soft)",
            color: "var(--warning-ink)",
          }}
        >
          <AlertTriangle size={14} className="shrink-0" style={{ color: "var(--warning)" }} />
          <span className="font-medium">{fallbackTitle}</span>
          <button
            type="button"
            onClick={this.handleReset}
            className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2.5 py-1 font-semibold text-[var(--text-primary)] transition hover:border-[var(--border-strong)]"
          >
            <RotateCcw size={12} />
            Retry
          </button>
        </div>
      );
    }

    return (
      <div
        role="alert"
        className="lectra-inset flex flex-col items-start justify-between gap-4 rounded-2xl border p-5 sm:flex-row sm:items-center"
        style={{
          borderColor: "var(--warning-border)",
          backgroundColor: "var(--warning-soft)",
        }}
      >
        <div className="flex items-start gap-3">
          <span
            className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border bg-[var(--bg-card)]"
            style={{
              borderColor: "var(--warning-border)",
              color: "var(--warning)",
            }}
          >
            <AlertTriangle size={17} />
          </span>
          <div>
            <h4 className="text-sm font-semibold" style={{ color: "var(--warning-ink)" }}>
              {fallbackTitle}
            </h4>
            <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
              {fallbackDescription}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={this.handleReset}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3.5 py-2 text-xs font-semibold text-[var(--text-primary)] transition hover:border-[var(--accent-border-strong)] hover:text-[var(--accent-ink)]"
          style={{ boxShadow: "var(--shadow-control)" }}
        >
          <RotateCcw size={13} />
          Try again
        </button>
      </div>
    );
  }
}
