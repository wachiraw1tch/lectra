import { describe, expect, it } from "vitest";
import type { LessonModule, LessonPlan, QuizQuestion } from "@/types/lesson";
import {
  createPageBatches,
  mergeIndexedLessonBatches,
  mergeLessonBatches,
} from "@/lib/lesson/mergeBatches";

function makeBatchLesson(
  title: string,
  overview: string,
  modules: Partial<LessonModule>[],
  quizzes: Partial<QuizQuestion>[] = [],
): LessonPlan {
  const fullModules: LessonModule[] = modules.map((m, idx) => ({
    id: m.id ?? `m${idx + 1}`,
    title: m.title ?? `Module ${idx + 1}`,
    sourceSlides: m.sourceSlides ?? [idx + 1],
    estimatedMinutes: m.estimatedMinutes ?? 5,
    coreContent: m.coreContent ?? { summary: "Core summary", keyPoints: ["Point 1"] },
    extraContent: m.extraContent ?? { gapIdentified: "Gap", explanation: "Deep dive" },
    visual: m.visual,
  }));

  const fullQuizzes: QuizQuestion[] = quizzes.map((q, idx) => ({
    id: q.id ?? `q${idx + 1}`,
    moduleId: q.moduleId ?? fullModules[0]?.id ?? "m1",
    type: "multiple_choice",
    prompt: q.prompt ?? `Question ${idx + 1}`,
    options: [
      { id: "a", text: "A", explanation: "Right" },
      { id: "b", text: "B", explanation: "Wrong" },
    ],
    correctOptionId: "a",
  }));

  return {
    id: `raw-${title}`,
    lessonTitle: title,
    overview,
    detectedLanguage: "th",
    mode: "deep_mastery",
    modules: fullModules,
    quizzes: fullQuizzes,
  };
}

describe("mergeBatches", () => {
  it("merges out-of-order batches strictly in ascending batchIndex order while keeping Batch 1 metadata", () => {
    const b1 = makeBatchLesson("OS Scheduling", "Batch 1 overview", [
      { id: "m1", title: "Intro", sourceSlides: [1, 2, 3] },
    ]);
    const b2 = makeBatchLesson("Middle Title Ignored", "Middle overview", [
      { id: "m1", title: "FCFS & SJF", sourceSlides: [4, 5, 6] },
    ]);
    const b3 = makeBatchLesson("Final Title Ignored", "Final overview", [
      { id: "m1", title: "Round Robin", sourceSlides: [10, 11, 12] },
    ]);

    // Deliver batches out of order (3 -> 1 -> 2)
    const merged = mergeIndexedLessonBatches(
      [
        { batchIndex: 3, lesson: b3 },
        { batchIndex: 1, lesson: b1 },
        { batchIndex: 2, lesson: b2 },
      ],
      "stable-id-123",
    );

    expect(merged.id).toBe("stable-id-123");
    expect(merged.lessonTitle).toBe("OS Scheduling");
    expect(merged.overview).toBe("Batch 1 overview");
    expect(merged.modules.map((m) => ({ id: m.id, title: m.title, slides: m.sourceSlides }))).toEqual([
      { id: "b1-m1", title: "Intro", slides: [1, 2, 3] },
      { id: "b2-m1", title: "FCFS & SJF", slides: [4, 5, 6] },
      { id: "b3-m1", title: "Round Robin", slides: [10, 11, 12] },
    ]);
  });

  it("deduplicates and sorts sourceSlides, disambiguates duplicate IDs, and remaps quiz moduleIds", () => {
    const batch = makeBatchLesson(
      "Dedup Lesson",
      "Overview",
      [
        { id: "m1", title: "First", sourceSlides: [5, 3, 5, -1, 0, 4] },
        { id: "m1", title: "Duplicate ID Module", sourceSlides: [6, 6] },
      ],
      [
        { id: "q1", moduleId: "m1", prompt: "Valid ref" },
        { id: "q1", moduleId: "orphan-module", prompt: "Dup quiz id + orphan ref" },
      ],
    );

    const merged = mergeLessonBatches([batch], "dedup-id");

    expect(merged.modules.map((m) => m.id)).toEqual(["b1-m1", "b1-m1-2"]);
    expect(merged.modules[0].sourceSlides).toEqual([3, 4, 5]);
    expect(merged.modules[1].sourceSlides).toEqual([6]);

    expect(merged.quizzes.map((q) => ({ id: q.id, moduleId: q.moduleId }))).toEqual([
      { id: "b1-q1", moduleId: "b1-m1" },
      { id: "b1-q1-2", moduleId: "b1-m1" },
    ]);
  });

  it("handles partial batch failure cleanly and inserts recovered batches in exact slide order without shifting existing IDs", () => {
    const b1 = makeBatchLesson(
      "Kernel Modules",
      "Overview",
      [{ id: "m1", title: "Basics", sourceSlides: [1, 2, 3] }],
      [{ id: "q1", moduleId: "m1" }],
    );
    const b2 = makeBatchLesson(
      "Kernel Modules",
      "",
      [{ id: "m1", title: "insmod / rmmod", sourceSlides: [4, 5, 6] }],
      [{ id: "q1", moduleId: "m1" }],
    );
    const b3 = makeBatchLesson(
      "Kernel Modules",
      "",
      [{ id: "m1", title: "procfs", sourceSlides: [10, 11, 12] }],
      [{ id: "q1", moduleId: "m1" }],
    );

    // Partial state: Batch 2 failed, so only Batch 1 and Batch 3 loaded
    const partial = mergeIndexedLessonBatches(
      [
        { batchIndex: 1, lesson: b1 },
        { batchIndex: 3, lesson: b3 },
      ],
      "kernel-id",
    );
    expect(partial.modules.map((m) => m.id)).toEqual(["b1-m1", "b3-m1"]);
    expect(partial.quizzes.map((q) => q.moduleId)).toEqual(["b1-m1", "b3-m1"]);

    // Retry succeeds for Batch 2 -> inserted in middle, existing IDs ("b1-m1", "b3-m1") remain untouched
    const recovered = mergeIndexedLessonBatches(
      [
        { batchIndex: 1, lesson: b1 },
        { batchIndex: 3, lesson: b3 },
        { batchIndex: 2, lesson: b2 },
      ],
      "kernel-id",
    );
    expect(recovered.modules.map((m) => m.id)).toEqual(["b1-m1", "b2-m1", "b3-m1"]);
    expect(recovered.modules.map((m) => m.sourceSlides)).toEqual([
      [1, 2, 3],
      [4, 5, 6],
      [10, 11, 12],
    ]);
    expect(recovered.quizzes.map((q) => q.moduleId)).toEqual(["b1-m1", "b2-m1", "b3-m1"]);
  });

  it("throws when merging an empty batch list and enforces tail-merge boundaries", () => {
    expect(() => mergeIndexedLessonBatches([])).toThrow(/empty/i);

    // 1 leftover tail slide (10 slides: [1..3], [4..9] + [10] -> [4..10])
    expect(createPageBatches(1, 10, 6, 3).map((b) => [b.pageStart, b.pageEnd])).toEqual([
      [1, 3],
      [4, 10],
    ]);
    // 2 leftover tail slides (11 slides -> [4..11])
    expect(createPageBatches(1, 11, 6, 3).map((b) => [b.pageStart, b.pageEnd])).toEqual([
      [1, 3],
      [4, 11],
    ]);
    // 3 leftover slides (12 slides -> kept as separate Batch 3)
    expect(createPageBatches(1, 12, 6, 3).map((b) => [b.pageStart, b.pageEnd])).toEqual([
      [1, 3],
      [4, 9],
      [10, 12],
    ]);
  });
});
