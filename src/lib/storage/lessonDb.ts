import type {
  LanguagePreference,
  LearningMode,
  LessonCompletenessMeta,
  LessonPipelineTelemetry,
  LessonPlan,
  QuestionQuizStats,
  QuizAnswerState,
} from "@/types/lesson";

export interface FailedBatchMeta {
  totalBatches: number;
  completedBatches: number;
  failedBatchIndices: number[];
  error?: string;
}

export interface LibraryLessonRecord {
  id: string; // SHA-256 hex digest of PDF ArrayBuffer + learning mode
  fileName: string;
  title: string;
  mode: LearningMode;
  languagePref?: LanguagePreference;
  pageCount: number;
  startPage?: number;
  endPage?: number;
  createdAt: number;
  lastOpenedAt: number;
  lesson: LessonPlan;
  failedBatchMeta?: FailedBatchMeta | null;
  completeness?: LessonCompletenessMeta;
  completedModuleIds: string[];
  activeModuleIndex?: number;
  quizAnswers?: Record<string, QuizAnswerState>;
  quizFinished?: boolean;
  quizStats?: Record<string, QuestionQuizStats>;
  telemetry?: LessonPipelineTelemetry;
}

/**
 * Resolves lesson completeness metadata from a saved IndexedDB record, falling back
 * gracefully for legacy partial records saved before `completeness` existed.
 */
export function resolveRecordCompleteness(
  record: Pick<
    LibraryLessonRecord,
    "completeness" | "failedBatchMeta" | "startPage" | "endPage" | "pageCount" | "lesson" | "telemetry"
  >,
): LessonCompletenessMeta | null {
  if (record.completeness) {
    return record.completeness;
  }

  const expectedSlidesCount =
    typeof record.startPage === "number" &&
    typeof record.endPage === "number" &&
    record.endPage >= record.startPage
      ? record.endPage - record.startPage + 1
      : Math.max(record.pageCount || 0, 0);

  const uniqueLoadedSlides = new Set<number>();
  for (const mod of record.lesson?.modules ?? []) {
    for (const p of mod.sourceSlides ?? []) {
      if (Number.isInteger(p) && p > 0) uniqueLoadedSlides.add(p);
    }
  }

  if (
    record.failedBatchMeta &&
    record.failedBatchMeta.completedBatches < record.failedBatchMeta.totalBatches
  ) {
    const loadedSlidesCount = Math.min(
      uniqueLoadedSlides.size,
      Math.max(expectedSlidesCount - 1, 0),
    );
    return {
      isComplete: false,
      expectedSlidesCount: Math.max(expectedSlidesCount, loadedSlidesCount + 1),
      loadedSlidesCount,
      completedBatches: record.failedBatchMeta.completedBatches,
      totalBatches: record.failedBatchMeta.totalBatches,
    };
  }

  const telCompleted = record.telemetry?.completedBatches;
  const telTotal = record.telemetry?.totalBatches;
  if (typeof telCompleted === "number" && typeof telTotal === "number" && telCompleted < telTotal) {
    const loadedSlidesCount = Math.min(
      uniqueLoadedSlides.size,
      Math.max(expectedSlidesCount - 1, 0),
    );
    return {
      isComplete: false,
      expectedSlidesCount: Math.max(expectedSlidesCount, loadedSlidesCount + 1),
      loadedSlidesCount,
      completedBatches: telCompleted,
      totalBatches: telTotal,
    };
  }

  return null;
}

/** Returns true when a cached IndexedDB lesson was interrupted before all batches finished. */
export function isIncompleteLibraryRecord(
  record: Pick<
    LibraryLessonRecord,
    "completeness" | "failedBatchMeta" | "startPage" | "endPage" | "pageCount" | "lesson" | "telemetry"
  >,
): boolean {
  const meta = resolveRecordCompleteness(record);
  return Boolean(meta && !meta.isComplete);
}

/** Returns true if a question is currently an active weak spot needing targeted review. */
export function isQuestionWeakSpot(
  stat: QuestionQuizStats | undefined,
  latestAnswer?: QuizAnswerState,
): boolean {
  if (stat) {
    return (
      stat.wrongCount > 0 &&
      !stat.mastered &&
      (stat.consecutiveCorrectSinceWrong ?? 0) < 2
    );
  }
  return Boolean(latestAnswer && !latestAnswer.correct);
}

/** Updates per-question attempt history; clears a weak spot after 2 consecutive correct answers. */
export function recordQuestionAttempt(
  prevMap: Record<string, QuestionQuizStats> | undefined,
  questionId: string,
  correct: boolean,
): Record<string, QuestionQuizStats> {
  const prev = prevMap?.[questionId];
  const attempts = (prev?.attempts ?? 0) + 1;

  if (!correct) {
    return {
      ...(prevMap ?? {}),
      [questionId]: {
        questionId,
        attempts,
        wrongCount: (prev?.wrongCount ?? 0) + 1,
        lastWrongAt: Date.now(),
        consecutiveCorrectSinceWrong: 0,
        mastered: false,
      },
    };
  }

  const wrongCount = prev?.wrongCount ?? 0;
  const lastWrongAt = prev?.lastWrongAt ?? null;
  const wasWeak = wrongCount > 0 && !prev?.mastered;
  const nextStreak = wasWeak
    ? (prev?.consecutiveCorrectSinceWrong ?? 0) + 1
    : (prev?.consecutiveCorrectSinceWrong ?? 0);
  const mastered = wasWeak ? nextStreak >= 2 : Boolean(prev?.mastered);

  return {
    ...(prevMap ?? {}),
    [questionId]: {
      questionId,
      attempts,
      wrongCount,
      lastWrongAt,
      consecutiveCorrectSinceWrong: nextStreak,
      mastered,
    },
  };
}

/** Manually marks a weak-spot question as mastered so it clears from the drill list immediately. */
export function markQuestionAsMastered(
  prevMap: Record<string, QuestionQuizStats> | undefined,
  questionId: string,
): Record<string, QuestionQuizStats> {
  const prev = prevMap?.[questionId];
  return {
    ...(prevMap ?? {}),
    [questionId]: {
      questionId,
      attempts: prev?.attempts ?? 1,
      wrongCount: prev?.wrongCount ?? 1,
      lastWrongAt: prev?.lastWrongAt ?? Date.now(),
      consecutiveCorrectSinceWrong: 2,
      mastered: true,
    },
  };
}

const DB_NAME = "lectra-library-v1";
const DB_VERSION = 1;
const STORE_NAME = "lessons";

let dbPromise: Promise<IDBDatabase | null> | null = null;

function openLessonDb(): Promise<IDBDatabase | null> {
  if (typeof window === "undefined" || typeof indexedDB === "undefined") {
    return Promise.resolve(null);
  }
  if (dbPromise) return dbPromise;

  dbPromise = new Promise<IDBDatabase | null>((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);

      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          const store = db.createObjectStore(STORE_NAME, { keyPath: "id" });
          store.createIndex("lastOpenedAt", "lastOpenedAt", { unique: false });
        }
      };

      req.onsuccess = () => {
        const db = req.result;
        db.onversionchange = () => {
          db.close();
          dbPromise = null;
        };
        db.onclose = () => {
          dbPromise = null;
        };
        resolve(db);
      };

      req.onerror = () => {
        dbPromise = null;
        resolve(null);
      };

      req.onblocked = () => {
        dbPromise = null;
        resolve(null);
      };
    } catch {
      dbPromise = null;
      resolve(null);
    }
  });

  return dbPromise;
}

function bytesToHex(bytes: Uint8Array): string {
  let out = "";
  for (let i = 0; i < bytes.length; i++) {
    out += bytes[i].toString(16).padStart(2, "0");
  }
  return out;
}

/** Deterministic fallback hash for non-secure contexts where crypto.subtle is unavailable. */
function fallbackHashHex(data: Uint8Array, extra: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  let h3 = 0x85ebca6b;
  let h4 = 0xc2b2ae35;
  for (let i = 0; i < data.length; i++) {
    const b = data[i];
    h1 = Math.imul(h1 ^ b, 0x01000193) >>> 0;
    h2 = Math.imul(h2 ^ ((b + i) & 0xff), 0x27d4eb2d) >>> 0;
    h3 = Math.imul(h3 ^ b, 0x165667b1) >>> 0;
    h4 = (Math.imul(h4, 31) + b + i) >>> 0;
  }
  for (let i = 0; i < extra.length; i++) {
    const c = extra.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 0x01000193) >>> 0;
    h2 = Math.imul(h2 ^ c, 0x27d4eb2d) >>> 0;
  }
  return [h1, h2, h3, h4].map((v) => v.toString(16).padStart(8, "0")).join("");
}

/**
 * Computes a stable fingerprint ID from the uploaded PDF bytes + learning mode
 * using Web Crypto SHA-256 (`crypto.subtle.digest`).
 */
export async function computePdfLessonId(file: File, mode: LearningMode): Promise<string> {
  const pdfBuf = await file.arrayBuffer();
  const pdfBytes = new Uint8Array(pdfBuf);
  const suffixBytes = new TextEncoder().encode(`|${mode}`);
  const combined = new Uint8Array(pdfBytes.byteLength + suffixBytes.byteLength);
  combined.set(pdfBytes, 0);
  combined.set(suffixBytes, pdfBytes.byteLength);

  if (typeof crypto !== "undefined" && crypto.subtle) {
    try {
      const digest = await crypto.subtle.digest("SHA-256", combined);
      return bytesToHex(new Uint8Array(digest));
    } catch {
      // Fall through to deterministic fallback if subtle digest fails
    }
  }

  return fallbackHashHex(combined, `${file.size}|${mode}`);
}

export async function getLibraryLesson(id: string): Promise<LibraryLessonRecord | null> {
  const db = await openLessonDb();
  if (!db) return null;

  return new Promise<LibraryLessonRecord | null>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, "readonly");
      const req = tx.objectStore(STORE_NAME).get(id);
      req.onsuccess = () => {
        const res = req.result as LibraryLessonRecord | undefined;
        resolve(res?.lesson?.modules?.length ? res : null);
      };
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function saveLibraryLesson(record: LibraryLessonRecord): Promise<void> {
  const db = await openLessonDb();
  if (!db) return;

  return new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
      tx.onabort = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function listLibraryLessons(): Promise<LibraryLessonRecord[]> {
  const db = await openLessonDb();
  if (!db) return [];

  return new Promise<LibraryLessonRecord[]>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, "readonly");
      const req = tx.objectStore(STORE_NAME).getAll();
      req.onsuccess = () => {
        const all = ((req.result as LibraryLessonRecord[] | undefined) ?? []).filter(
          (r) => Boolean(r?.id && r?.lesson?.modules?.length),
        );
        all.sort((a, b) => (b.lastOpenedAt ?? b.createdAt ?? 0) - (a.lastOpenedAt ?? a.createdAt ?? 0));
        resolve(all);
      };
      req.onerror = () => resolve([]);
    } catch {
      resolve([]);
    }
  });
}

export async function deleteLibraryLesson(id: string): Promise<void> {
  const db = await openLessonDb();
  if (!db) return;

  return new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
      tx.onabort = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function updateLibraryLesson(
  id: string,
  patch: Partial<Omit<LibraryLessonRecord, "id" | "createdAt">>,
): Promise<void> {
  const db = await openLessonDb();
  if (!db) return;

  return new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, "readwrite");
      const store = tx.objectStore(STORE_NAME);
      const getReq = store.get(id);
      getReq.onsuccess = () => {
        const existing = getReq.result as LibraryLessonRecord | undefined;
        if (!existing) return;
        store.put({ ...existing, ...patch });
      };
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
      tx.onabort = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function touchLibraryLessonOpened(id: string): Promise<void> {
  await updateLibraryLesson(id, { lastOpenedAt: Date.now() });
}
