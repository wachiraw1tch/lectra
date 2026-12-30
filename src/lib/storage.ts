import type { StoredWorkspaceState } from "@/types/lesson";

const KEY = "lectra_workspace_v1";
const FONT_SIZE_KEY = "lectra_font_size_v2";
const ACTIVE_LIBRARY_ID_KEY = "lectra_active_library_id_v1";
const BYOK_STORAGE_KEY = "lectra_gemini_api_key_v1";

export const STUDY_FONT_SIZES = [18, 20, 22, 24, 26, 28, 30] as const;
export type StudyFontSize = (typeof STUDY_FONT_SIZES)[number];
export const DEFAULT_STUDY_FONT_SIZE: StudyFontSize = 24;

export function loadStoredWorkspace(): StoredWorkspaceState | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredWorkspaceState;
    if (!parsed?.lesson?.modules?.length) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function saveStoredWorkspace(state: StoredWorkspaceState): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    // storage full or unavailable: ignore
  }
}

export function clearStoredWorkspace(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(KEY);
  } catch {
    // ignore
  }
}

export function loadStudyFontSize(): StudyFontSize {
  if (typeof window === "undefined") return DEFAULT_STUDY_FONT_SIZE;
  try {
    const raw = window.localStorage.getItem(FONT_SIZE_KEY);
    const num = raw ? Number(raw) : NaN;
    if ((STUDY_FONT_SIZES as readonly number[]).includes(num)) {
      return num as StudyFontSize;
    }
    return DEFAULT_STUDY_FONT_SIZE;
  } catch {
    return DEFAULT_STUDY_FONT_SIZE;
  }
}

export function saveStudyFontSize(size: StudyFontSize): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(FONT_SIZE_KEY, String(size));
  } catch {
    // ignore
  }
}

export function loadActiveLibraryId(): string | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(ACTIVE_LIBRARY_ID_KEY);
    return raw && raw.trim() ? raw.trim() : null;
  } catch {
    return null;
  }
}

export function saveActiveLibraryId(id: string): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(ACTIVE_LIBRARY_ID_KEY, id);
  } catch {
    // ignore
  }
}

export function clearActiveLibraryId(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(ACTIVE_LIBRARY_ID_KEY);
  } catch {
    // ignore
  }
}

export function loadUserApiKey(): string {
  if (typeof window === "undefined") return "";
  try {
    return window.localStorage.getItem(BYOK_STORAGE_KEY)?.trim() ?? "";
  } catch {
    return "";
  }
}

export function saveUserApiKey(key: string): void {
  if (typeof window === "undefined") return;
  try {
    const trimmed = key.trim();
    if (!trimmed) {
      window.localStorage.removeItem(BYOK_STORAGE_KEY);
    } else {
      window.localStorage.setItem(BYOK_STORAGE_KEY, trimmed);
    }
  } catch {
    // ignore
  }
}

export function clearUserApiKey(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(BYOK_STORAGE_KEY);
  } catch {
    // ignore
  }
}

/** Builds JSON request headers and attaches the optional BYOK key header when present. */
export function buildGeminiHeaders(overrideKey?: string): Record<string, string> {
  const key = (overrideKey !== undefined ? overrideKey : loadUserApiKey()).trim();
  if (!key) {
    return { "Content-Type": "application/json" };
  }
  return {
    "Content-Type": "application/json",
    "x-gemini-api-key": key,
  };
}
