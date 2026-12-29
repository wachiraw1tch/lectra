"use client";

import { BookOpen } from "lucide-react";
import type {
  BackgroundBatchStatus,
  QuizAnswerState,
  StoredWorkspaceState,
} from "@/types/lesson";
import { Sidebar } from "@/components/layout/Sidebar";
import { ModuleStage } from "./ModuleStage";
import { QuizWorkspace } from "@/components/quiz/QuizWorkspace";
import { RichText } from "@/components/ui/RichText";

export function StudyWorkspace({
  state,
  backgroundStatus,
  onChange,
  onCancelBackground,
  onRetryFailedBatches,
  onDismissBackgroundError,
}: {
  state: StoredWorkspaceState;
  backgroundStatus?: BackgroundBatchStatus | null;
  onChange: (updater: (s: StoredWorkspaceState) => StoredWorkspaceState) => void;
  onCancelBackground?: () => void;
  onRetryFailedBatches?: () => void;
  onDismissBackgroundError?: () => void;
}) {
  const { lesson, view, activeModuleIndex, completedModuleIds, quizAnswers, quizFinished } = state;
  const currentModule = lesson.modules[activeModuleIndex] ?? lesson.modules[0];
  const hasQuiz = lesson.quizzes.length > 0;
  const isUpdating = Boolean(backgroundStatus && !backgroundStatus.error);
  const answeredCount = lesson.quizzes.filter((q) => quizAnswers[q.id]).length;
  const quizScore =
    hasQuiz && (quizFinished || answeredCount > 0)
      ? {
          correct: lesson.quizzes.filter((q) => quizAnswers[q.id]?.correct).length,
          total: lesson.quizzes.length,
        }
      : null;

  const scrollTop = () => window.scrollTo({ top: 0, behavior: "smooth" });

  const complete = () => {
    onChange((s) => {
      const done = s.completedModuleIds.includes(currentModule.id)
        ? s.completedModuleIds
        : [...s.completedModuleIds, currentModule.id];
      const last = s.activeModuleIndex >= s.lesson.modules.length - 1;
      if (last && !isUpdating && s.lesson.quizzes.length > 0) {
        return { ...s, completedModuleIds: done, view: "quiz" };
      }
      return {
        ...s,
        completedModuleIds: done,
        activeModuleIndex: last ? s.activeModuleIndex : s.activeModuleIndex + 1,
      };
    });
    if (!isUpdating || activeModuleIndex < lesson.modules.length - 1) {
      scrollTop();
    }
  };

  return (
    <div className="flex w-full flex-col md:flex-row">
      <Sidebar
        lesson={lesson}
        view={view}
        activeIndex={activeModuleIndex}
        completed={completedModuleIds}
        quizScore={quizScore}
        backgroundStatus={backgroundStatus}
        onSelectModule={(i) => {
          onChange((s) => ({ ...s, view: "study", activeModuleIndex: i }));
          scrollTop();
        }}
        onSelectQuiz={() => {
          if (isUpdating) return;
          onChange((s) => ({ ...s, view: "quiz" }));
          scrollTop();
        }}
        onCancelBackground={onCancelBackground}
        onRetryFailedBatches={onRetryFailedBatches}
        onDismissBackgroundError={onDismissBackgroundError}
      />
      <main className="min-w-0 flex-1 py-6 md:py-9">
        <div className="w-full max-w-none px-6 lg:px-10 xl:px-12">
          {view === "study" ? (
            <>
              {activeModuleIndex === 0 && lesson.overview && (
                <div className="lectra-card relative mb-7 w-full overflow-hidden rounded-2xl border border-[var(--border-card)] p-5 pl-6 lg:p-6 lg:pl-7">
                  <span
                    aria-hidden
                    className="absolute bottom-0 left-0 top-0 w-1"
                    style={{ background: "var(--accent)" }}
                  />
                  <div
                    className="study-badge mb-2 inline-flex items-center gap-1.5 font-semibold uppercase tracking-[0.12em]"
                    style={{ color: "var(--accent-ink)" }}
                  >
                    <BookOpen size={14} style={{ color: "var(--accent)" }} />
                    ภาพรวมบทเรียน / Lesson Overview
                  </div>
                  <RichText text={lesson.overview} />
                </div>
              )}
              <ModuleStage
                module={currentModule}
                index={activeModuleIndex}
                total={lesson.modules.length}
                hasQuiz={hasQuiz}
                isUpdating={isUpdating}
                onPrev={() => {
                  onChange((s) => ({
                    ...s,
                    activeModuleIndex: Math.max(0, s.activeModuleIndex - 1),
                  }));
                  scrollTop();
                }}
                onComplete={complete}
              />
            </>
          ) : (
            <QuizWorkspace
              lesson={lesson}
              answers={quizAnswers}
              finished={quizFinished}
              onAnswer={(id: string, a: QuizAnswerState) =>
                onChange((s) => ({ ...s, quizAnswers: { ...s.quizAnswers, [id]: a } }))
              }
              onFinish={() => {
                onChange((s) => ({ ...s, quizFinished: true }));
                scrollTop();
              }}
              onRetake={() => onChange((s) => ({ ...s, quizAnswers: {}, quizFinished: false }))}
              onReviewModule={(i) => {
                onChange((s) => ({ ...s, view: "study", activeModuleIndex: i }));
                scrollTop();
              }}
              onBackToModules={() => onChange((s) => ({ ...s, view: "study" }))}
            />
          )}
        </div>
      </main>
    </div>
  );
}
