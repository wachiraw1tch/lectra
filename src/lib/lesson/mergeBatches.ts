import type {
  BatchInfo,
  LearningMode,
  LessonModule,
  LessonPlan,
  QuizQuestion,
} from "@/types/lesson";

export const FIRST_BATCH_SIZE = 3;
export const BATCH_SIZE = 6;
export const DEEP_MASTERY_BATCH_SIZE = 6;
export const TAIL_MERGE_MAX_LEFTOVER = 2;

export function getBatchSizeForMode(mode: LearningMode): number {
  return mode === "deep_mastery" ? DEEP_MASTERY_BATCH_SIZE : BATCH_SIZE;
}

export interface IndexedLessonBatch {
  batchIndex: number; // 1-based batch index
  lesson: LessonPlan;
}

/**
 * Splits [startPage..endPage] into sequential batches:
 * - Batch 1 uses `firstBatchSize` (default 3 slides) for fast time-to-first-lesson.
 * - Remaining batches use `batchSize` (default 6 slides) in the background.
 * - Tail Merge: if the final leftover batch has 1–2 slides, merge it into the preceding
 *   batch instead of firing a separate API call.
 */
export function createPageBatches(
  startPage: number,
  endPage: number,
  batchSize = BATCH_SIZE,
  firstBatchSize = FIRST_BATCH_SIZE,
): BatchInfo[] {
  const ranges: { pageStart: number; pageEnd: number }[] = [];
  if (startPage <= endPage) {
    const firstEnd = Math.min(startPage + firstBatchSize - 1, endPage);
    ranges.push({ pageStart: startPage, pageEnd: firstEnd });
    for (let p = firstEnd + 1; p <= endPage; p += batchSize) {
      ranges.push({ pageStart: p, pageEnd: Math.min(p + batchSize - 1, endPage) });
    }
    if (ranges.length >= 2) {
      const last = ranges[ranges.length - 1];
      const leftoverCount = last.pageEnd - last.pageStart + 1;
      if (leftoverCount <= TAIL_MERGE_MAX_LEFTOVER) {
        ranges[ranges.length - 2].pageEnd = last.pageEnd;
        ranges.pop();
      }
    }
  }
  const totalBatches = ranges.length;
  return ranges.map((r, i) => ({
    batchIndex: i + 1,
    totalBatches,
    pageStart: r.pageStart,
    pageEnd: r.pageEnd,
  }));
}

/**
 * Merges indexed batch LessonPlans in ascending `batchIndex` order into one unified LessonPlan:
 * - Preserves Batch 1's lessonTitle and combines overviews cleanly.
 * - Uses deterministic batch-index prefixes (`b1-m1`, `b2-m1`, `b3-m1`) so out-of-order
 *   background batch completions never change previously assigned module/quiz IDs.
 * - Rewrites every `quiz.moduleId` to point to the exact remapped module ID.
 * - Preserves accurate original `sourceSlides` numbers across all batches.
 */
export function mergeIndexedLessonBatches(
  entries: IndexedLessonBatch[],
  stableLessonId?: string,
): LessonPlan {
  if (entries.length === 0) {
    throw new Error("Cannot merge an empty list of lesson batches.");
  }

  const sorted = [...entries].sort((a, b) => a.batchIndex - b.batchIndex);
  const first = sorted[0].lesson;
  const mergedModules: LessonModule[] = [];
  const mergedQuizzes: QuizQuestion[] = [];
  let primaryOverview = first.overview.trim();

  for (const { batchIndex, lesson: batch } of sorted) {
    const prefix = `b${batchIndex}-`;
    if (!primaryOverview && batch.overview.trim()) {
      primaryOverview = batch.overview.trim();
    }

    const moduleIdMap = new Map<string, string>();
    const usedModuleIds = new Set<string>();
    const batchModules: LessonModule[] = [];

    batch.modules.forEach((mod, modIdx) => {
      let remappedId = `${prefix}${mod.id || `m${modIdx + 1}`}`;
      if (usedModuleIds.has(remappedId)) {
        remappedId = `${remappedId}-${modIdx + 1}`;
      }
      usedModuleIds.add(remappedId);
      if (!moduleIdMap.has(mod.id)) {
        moduleIdMap.set(mod.id, remappedId);
      }

      const uniqueSortedSlides = Array.from(
        new Set(mod.sourceSlides.filter((n) => Number.isInteger(n) && n > 0)),
      ).sort((a, b) => a - b);

      const remappedMod: LessonModule = {
        ...mod,
        id: remappedId,
        sourceSlides: uniqueSortedSlides,
      };
      batchModules.push(remappedMod);
      mergedModules.push(remappedMod);
    });

    const fallbackModuleId = batchModules[0]?.id ?? mergedModules[0]?.id;
    if (!fallbackModuleId) continue;

    const usedQuizIds = new Set<string>();
    batch.quizzes.forEach((quiz, quizIdx) => {
      let remappedQuizId = `${prefix}${quiz.id || `q${quizIdx + 1}`}`;
      if (usedQuizIds.has(remappedQuizId)) {
        remappedQuizId = `${remappedQuizId}-${quizIdx + 1}`;
      }
      usedQuizIds.add(remappedQuizId);

      const remappedModuleId = moduleIdMap.get(quiz.moduleId) ?? fallbackModuleId;
      mergedQuizzes.push({
        ...quiz,
        id: remappedQuizId,
        moduleId: remappedModuleId,
      });
    });
  }

  return {
    id: stableLessonId ?? `lesson-${Date.now()}`,
    lessonTitle: first.lessonTitle,
    overview: primaryOverview,
    detectedLanguage: first.detectedLanguage,
    mode: first.mode,
    modules: mergedModules,
    quizzes: mergedQuizzes,
  };
}

/** Convenience wrapper for sequential batch arrays (1..N). */
export function mergeLessonBatches(batches: LessonPlan[], stableLessonId?: string): LessonPlan {
  return mergeIndexedLessonBatches(
    batches.map((lesson, i) => ({ batchIndex: i + 1, lesson })),
    stableLessonId,
  );
}
