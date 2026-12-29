export type LectraTheme = "paper" | "midnight";

export const DEFAULT_LECTRA_THEME: LectraTheme = "paper";

export const LECTRA_THEME_STORAGE_KEY = "lectra_theme_v1";

export function loadLectraTheme(): LectraTheme {
  if (typeof window === "undefined") return DEFAULT_LECTRA_THEME;
  try {
    const raw = window.localStorage.getItem(LECTRA_THEME_STORAGE_KEY);
    if (raw === "paper" || raw === "midnight") return raw;
  } catch {
    // ignore storage errors
  }
  return DEFAULT_LECTRA_THEME;
}

export function saveLectraTheme(theme: LectraTheme): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(LECTRA_THEME_STORAGE_KEY, theme);
  } catch {
    // ignore storage errors
  }
}
