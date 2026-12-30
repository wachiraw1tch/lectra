import { describe, expect, it } from "vitest";
import type {
  CompareMatrixVisualSpec,
  InteractiveDiagramVisualSpec,
  LessonModule,
  LessonPlan,
  MultipleChoiceQuestion,
  SequenceOrderQuestion,
  StepFlowVisualSpec,
  VisualSpec,
} from "@/types/lesson";
import { validateAndHealLesson } from "@/lib/validation/lessonValidator";
import { SAMPLE_LESSON } from "@/data/sampleLesson";

function makeModule(visual: VisualSpec, overrides?: Partial<LessonModule>): LessonModule {
  return {
    id: "m1",
    title: "Process Synchronization",
    sourceSlides: [1, 2],
    estimatedMinutes: 5,
    coreContent: {
      summary: "สรุปแนวคิดเรื่อง Mutual Exclusion และ Critical Section",
      keyPoints: ["Mutual Exclusion", "Progress", "Bounded Waiting"],
    },
    extraContent: {
      gapIdentified: "ทำไม counter++ จึงไม่เป็น Atomic",
      explanation: "ระดับคำสั่งเครื่องแยกเป็น LOAD, ADD, STORE",
    },
    visual,
    ...overrides,
  };
}

function makeLesson(
  modules: LessonModule[],
  quizzes: LessonPlan["quizzes"] = [],
): LessonPlan {
  return {
    id: "test-lesson",
    lessonTitle: "OS Sync Test",
    overview: "Test overview",
    detectedLanguage: "th",
    mode: "deep_mastery",
    modules,
    quizzes,
  };
}

describe("validateAndHealLesson", () => {
  describe("StepFlow auto-healing", () => {
    it("remaps case/label node references, drops broken & self-loop targets, strips unknown icons, and fills blank step labels", () => {
      const brokenStepFlow: StepFlowVisualSpec = {
        type: "step_flow",
        title: "TCP Handshake",
        subtitle: "Packet flow",
        nodes: [
          { id: "client", label: "Web Client", role: "Browser", icon: "laptop" },
          { id: "server", label: "Origin Server", role: "Host", icon: "not-a-real-icon" },
        ],
        steps: [
          {
            stepNumber: 1,
            activeNodeId: "CLIENT", // case mismatch -> should remap to "client"
            targetNodeId: "Origin Server", // label reference -> should remap to "server"
            packetLabel: "SYN",
            title: "Send SYN",
            description: "Client initiates connection",
          },
          {
            stepNumber: 2,
            activeNodeId: "ghost-node", // missing node -> should fallback to validNodes[0].id ("client")
            targetNodeId: "dangling-target", // nonexistent target -> should drop
            title: "", // blank -> should synthesize
            description: "", // blank -> should synthesize
          },
          {
            stepNumber: 3,
            activeNodeId: "server",
            targetNodeId: "server", // self-loop -> should drop targetNodeId
            title: "Process locally",
            description: "Server computes response",
          },
        ],
      };

      const { lesson, healedIssuesCount } = validateAndHealLesson(
        makeLesson([makeModule(brokenStepFlow)]),
      );
      const visual = lesson.modules[0].visual;

      expect(healedIssuesCount).toBeGreaterThan(0);
      expect(visual?.type).toBe("step_flow");
      if (!visual || visual.type !== "step_flow") return;

      // Valid icon kept, unknown icon stripped
      expect(visual.nodes[0].icon).toBe("laptop");
      expect(visual.nodes[1].icon).toBeUndefined();

      // Step 1 remapped cleanly by case & label
      expect(visual.steps[0].activeNodeId).toBe("client");
      expect(visual.steps[0].targetNodeId).toBe("server");

      // Step 2 broken activeNodeId -> fallback first node; broken target dropped; title/desc filled
      expect(visual.steps[1].activeNodeId).toBe("client");
      expect(visual.steps[1].targetNodeId).toBeUndefined();
      expect(visual.steps[1].title.length).toBeGreaterThan(0);
      expect(visual.steps[1].description.length).toBeGreaterThan(0);

      // Step 3 self-loop target dropped
      expect(visual.steps[2].activeNodeId).toBe("server");
      expect(visual.steps[2].targetNodeId).toBeUndefined();

      // Idempotent on second pass
      const secondPass = validateAndHealLesson(lesson);
      expect(secondPass.healedIssuesCount).toBe(0);
    });

    it("falls back gracefully to text_summary when fewer than 2 valid nodes remain", () => {
      const tinyStepFlow: StepFlowVisualSpec = {
        type: "step_flow",
        title: "Broken Flow",
        subtitle: "Only one real node",
        nodes: [
          { id: "only", label: "CPU", role: "Core", icon: "cpu" },
          { id: "   ", label: "   ", role: "" }, // empty node -> dropped
        ],
        steps: [
          {
            stepNumber: 1,
            activeNodeId: "only",
            title: "Run",
            description: "Executes instruction",
          },
        ],
      };

      const { lesson, healedIssuesCount } = validateAndHealLesson(
        makeLesson([makeModule(tinyStepFlow)]),
      );
      const visual = lesson.modules[0].visual;

      expect(healedIssuesCount).toBeGreaterThanOrEqual(2);
      expect(visual?.type).toBe("text_summary");
      if (!visual || visual.type !== "text_summary") return;

      expect(visual.summary).toContain("Mutual Exclusion");
      expect(visual.highlights).toEqual(["Mutual Exclusion", "Progress", "Bounded Waiting"]);
    });
  });

  describe("InteractiveDiagram dangling edge healing", () => {
    it("drops dangling/self-loop/duplicate connectsTo edges and remaps label references", () => {
      const brokenDiagram: InteractiveDiagramVisualSpec = {
        type: "interactive_diagram",
        title: "Memory Hierarchy",
        subtitle: "Layered access",
        nodes: [
          {
            id: "cpu",
            label: "CPU Core",
            layer: "top",
            summary: "Executes instructions",
            detail: "Reads from cache first",
            connectsTo: [
              { targetId: "L1 Cache", relationLabel: "fetch" }, // label match -> "l1"
              { targetId: "l1", relationLabel: "duplicate" }, // duplicate edge -> drop
              { targetId: "cpu", relationLabel: "self" }, // self-loop -> drop
              { targetId: "missing-node", relationLabel: "broken" }, // dangling -> drop
            ],
          },
          {
            id: "l1",
            label: "L1 Cache",
            layer: "bottom",
            summary: "Fast SRAM",
            detail: "Low-latency cache",
            connectsTo: [{ targetId: "CPU", relationLabel: "" }], // case match + empty label -> "connects"
          },
        ],
      };

      const { lesson, healedIssuesCount } = validateAndHealLesson(
        makeLesson([makeModule(brokenDiagram)]),
      );
      const visual = lesson.modules[0].visual;

      expect(healedIssuesCount).toBeGreaterThan(0);
      expect(visual?.type).toBe("interactive_diagram");
      if (!visual || visual.type !== "interactive_diagram") return;

      expect(visual.nodes[0].connectsTo).toEqual([{ targetId: "l1", relationLabel: "fetch" }]);
      expect(visual.nodes[1].connectsTo).toEqual([
        { targetId: "cpu", relationLabel: "connects" },
      ]);
    });
  });

  describe("CompareMatrix row/column normalization", () => {
    it("trims empty rows, fills missing single-column cells, deduplicates labels, and defaults column names", () => {
      const brokenCompare: CompareMatrixVisualSpec = {
        type: "compare_matrix",
        title: "Spinlock vs Mutex",
        subtitle: "Trade-offs",
        leftItem: { name: "   ", tagline: "Busy wait", accent: "amber" },
        rightItem: { name: "Mutex", tagline: "Sleep wait", accent: "indigo" },
        dimensions: [
          {
            id: "empty-row",
            label: "Ignored Empty Row",
            leftValue: "  ",
            rightValue: "",
            tradeoffNote: "",
          },
          {
            id: "d1",
            label: "CPU Usage",
            leftValue: "High (100% spin)",
            rightValue: "", // missing right column -> filled with "—"
            tradeoffNote: "Spinning burns cycles",
            winner: "right",
          },
          {
            id: "d1-dup",
            label: "cpu usage", // duplicate label -> dropped
            leftValue: "Dup",
            rightValue: "Dup",
            tradeoffNote: "",
          },
        ],
      };

      const { lesson, healedIssuesCount } = validateAndHealLesson(
        makeLesson([makeModule(brokenCompare)]),
      );
      const visual = lesson.modules[0].visual;

      expect(healedIssuesCount).toBeGreaterThan(0);
      expect(visual?.type).toBe("compare_matrix");
      if (!visual || visual.type !== "compare_matrix") return;

      expect(visual.leftItem.name).toBe("Option A");
      expect(visual.rightItem.name).toBe("Mutex");
      expect(visual.dimensions).toHaveLength(1);
      expect(visual.dimensions[0].label).toBe("CPU Usage");
      expect(visual.dimensions[0].leftValue).toBe("High (100% spin)");
      expect(visual.dimensions[0].rightValue).toBe("—");
    });
  });

  describe("Quiz validation & auto-heal", () => {
    it("cleans duplicate MCQ options, resolves numeric/letter correct indices, drops out-of-range MCQs, and repairs sequence order", () => {
      const validWithDupes: MultipleChoiceQuestion = {
        id: "q-dup",
        moduleId: "nonexistent-module", // should remap to m1
        type: "multiple_choice",
        prompt: "Which primitive prevents busy waiting?",
        options: [
          { id: "o1", text: "Blocking Semaphore", explanation: "" },
          { id: "o2", text: "blocking semaphore", explanation: "Duplicate carrying correct id" },
          { id: "o3", text: "Spinlock", explanation: "Spins in a loop" },
        ],
        correctOptionId: "o2", // duplicate id should transfer to surviving deduped option
      };

      const numericIndexMcq: MultipleChoiceQuestion = {
        id: "q-num",
        moduleId: "m1",
        type: "multiple_choice",
        prompt: "Pick option at index 1",
        options: [
          { id: "a", text: "First", explanation: "Wrong" },
          { id: "b", text: "Second", explanation: "Right" },
        ],
        correctOptionId: "1", // 0-based numeric index -> resolves to "b"
      };

      const outOfRangeMcq: MultipleChoiceQuestion = {
        id: "q-bad",
        moduleId: "m1",
        type: "multiple_choice",
        prompt: "Broken answer index",
        options: [
          { id: "a", text: "Option A", explanation: "A" },
          { id: "b", text: "Option B", explanation: "B" },
        ],
        correctOptionId: "99", // out of [0, options.length - 1] -> filtered out
      };

      const brokenSequence: SequenceOrderQuestion = {
        id: "q-seq",
        moduleId: "m1",
        type: "sequence_order",
        prompt: "Order the steps",
        items: [
          { id: "s1", label: "LOAD" },
          { id: "s2", label: "LOAD" }, // duplicate label -> dropped
          { id: "s3", label: "ADD" },
          { id: "s4", label: "STORE" },
        ],
        correctOrder: ["s1", "s999", "s1"], // dangling s999 + dup s1 + missing s3, s4
        explanation: "Load, add, then store",
      };

      const fallbackMod = makeModule({
        type: "text_summary",
        title: "Summary",
        subtitle: "",
        summary: "Summary",
        highlights: [],
      });

      const { lesson, healedIssuesCount } = validateAndHealLesson(
        makeLesson([fallbackMod], [validWithDupes, numericIndexMcq, outOfRangeMcq, brokenSequence]),
      );

      expect(healedIssuesCount).toBeGreaterThan(0);
      // outOfRangeMcq filtered out; 3 valid quizzes remain
      expect(lesson.quizzes.map((q) => q.id)).toEqual(["q-dup", "q-num", "q-seq"]);

      const qDup = lesson.quizzes[0] as MultipleChoiceQuestion;
      expect(qDup.moduleId).toBe("m1");
      expect(qDup.options).toHaveLength(2);
      expect(qDup.correctOptionId).toBe("o2");
      expect(qDup.options.every((o) => o.explanation.length > 0)).toBe(true);

      const qNum = lesson.quizzes[1] as MultipleChoiceQuestion;
      expect(qNum.correctOptionId).toBe("b");

      const qSeq = lesson.quizzes[2] as SequenceOrderQuestion;
      expect(qSeq.items.map((i) => i.id)).toEqual(["s1", "s3", "s4"]);
      expect(qSeq.correctOrder).toEqual(["s1", "s3", "s4"]);
    });

    it("passes the built-in 0ms SAMPLE_LESSON with zero healed issues", () => {
      const { healedIssuesCount } = validateAndHealLesson(SAMPLE_LESSON);
      expect(healedIssuesCount).toBe(0);
    });
  });
});
