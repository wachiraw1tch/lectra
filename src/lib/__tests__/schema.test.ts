import { describe, expect, it } from "vitest";
import {
  normalizeGeminiLesson,
  normalizeGeminiLessonWithStats,
} from "@/lib/gemini/schema";
import { validateAndHealLesson } from "@/lib/validation/lessonValidator";

describe("normalizeGeminiLesson / schema.ts", () => {
  it("preserves the entire module text content when visual is missing or malformed instead of dropping the module", () => {
    const rawFromLlm = {
      lessonTitle: "Operating Systems: Deadlocks",
      overview: "ภาพรวมเรื่อง Deadlock และการป้องกัน",
      detectedLanguage: "th",
      modules: [
        {
          id: "m1",
          title: "4 Coffman Conditions",
          sourceSlides: [1, 2, 3],
          estimatedMinutes: 7,
          coreContent: {
            summary: "Deadlock เกิดเมื่อครบ 4 เงื่อนไขพร้อมกัน",
            keyPoints: ["Mutual Exclusion", "Hold and Wait", "No Preemption", "Circular Wait"],
          },
          extraContent: {
            gapIdentified: "ทำไมตัดแค่ 1 เงื่อนไขถึงกัน Deadlock ได้?",
            explanation: "เพราะทั้ง 4 เงื่อนไขเป็น Necessary Conditions ที่ต้องเกิดพร้อมกัน",
            analogy: "เหมือนไฟต้องการเชื้อเพลิง ความร้อน และออกซิเจนพร้อมกัน",
          },
          detailedExplanation: [
            "ถ้าทำลาย Circular Wait ได้ วงจรการรอจะไม่ปิดสมบูรณ์",
            "ในทางปฏิบัติ OS นิยมกำหนดลำดับเลขล็อก (Lock Ordering)",
          ],
          workedExample: {
            title: "Lock Ordering",
            scenario: "Thread A และ B ต้องการ Lock 1 และ Lock 2",
            steps: ["บังคับให้ทุกเธรดขอ Lock 1 ก่อน Lock 2 เสมอ"],
            result: "ไม่เกิด Circular Wait",
          },
          commonPitfalls: [
            {
              mistake: "คิดว่าต้องแก้ครบทั้ง 4 เงื่อนไข",
              explanation: "ตัดให้ขาดเพียงข้อเดียวก็ป้องกัน Deadlock ได้แล้ว",
            },
          ],
          sideQuest: {
            triggerLabel: "ยังไม่เก็ต? ปูพื้นฐานตรงนี้",
            title: "Resource Allocation Graph",
            explanation: "กราฟแสดงการถือครองและการรอทรัพยากร",
            takeaway: "ถ้าไม่มี Cycle = ไม่มี Deadlock",
          },
          // Intentionally malformed visual (unknown type)
          visual: { type: "hallucinated_3d_chart", title: "Broken Chart" },
        },
        {
          id: "m2",
          title: "Banker's Algorithm",
          sourceSlides: [4, 5],
          estimatedMinutes: 8,
          coreContent: {
            summary: "ตรวจสอบ Safe State ก่อนอนุมัติทรัพยากร",
            keyPoints: ["Need = Max - Allocation"],
          },
          extraContent: {
            gapIdentified: "Unsafe State แปลว่า Deadlock แล้วใช่ไหม?",
            explanation: "ยังไม่ใช่ แต่มีความเสี่ยงจะเกิด Deadlock ในอนาคต",
          },
          // Malformed step_flow missing its stepFlow sub-object
          visual: { type: "step_flow", title: "Empty StepFlow", stepFlow: null },
        },
        {
          id: "m3",
          title: "Deadlock Recovery",
          sourceSlides: [6],
          estimatedMinutes: 4,
          coreContent: { summary: "ยุติโปรเซสหรือ Rollback", keyPoints: ["Process Termination"] },
          extraContent: { gapIdentified: "Gap", explanation: "Explanation" },
          // Non-object visual
          visual: "not-a-valid-visual-object",
        },
      ],
      quizzes: [
        {
          id: "q1",
          moduleId: "m1",
          type: "multiple_choice",
          prompt: "ข้อใดไม่ใช่ Coffman condition?",
          options: [
            { id: "a", text: "Preemption Allowed", explanation: "ถูกต้อง! เงื่อนไขคือ No Preemption" },
            { id: "b", text: "Circular Wait", explanation: "ผิด ข้อนี้เป็น Coffman condition" },
          ],
          correctOptionId: 0, // numeric value normalized to string "0"
        },
      ],
    };

    const { lesson, healedCount } = normalizeGeminiLessonWithStats(rawFromLlm, "deep_mastery");

    // ALL 3 modules MUST be preserved (zero silent drops!)
    expect(lesson.modules).toHaveLength(3);
    expect(healedCount).toBe(3);

    // Module 1 text fields are completely intact, while broken visual is cleanly omitted
    const m1 = lesson.modules[0];
    expect(m1.title).toBe("4 Coffman Conditions");
    expect(m1.coreContent.keyPoints).toHaveLength(4);
    expect(m1.detailedExplanation).toHaveLength(2);
    expect(m1.workedExample?.result).toBe("ไม่เกิด Circular Wait");
    expect(m1.commonPitfalls).toHaveLength(1);
    expect(m1.sideQuest?.title).toBe("Resource Allocation Graph");
    expect(m1.visual).toBeUndefined();

    // Modules 2 & 3 also preserved with visual omitted
    expect(lesson.modules[1].title).toBe("Banker's Algorithm");
    expect(lesson.modules[1].visual).toBeUndefined();
    expect(lesson.modules[2].title).toBe("Deadlock Recovery");
    expect(lesson.modules[2].visual).toBeUndefined();

    // Running validateAndHealLesson afterward keeps modules intact & is idempotent (resolves numeric "0" -> "a")
    const validated = validateAndHealLesson(lesson);
    expect(validated.lesson.modules).toHaveLength(3);
    expect(validated.lesson.modules[0].visual).toBeUndefined();
    expect(
      validated.lesson.quizzes[0].type === "multiple_choice" &&
        validated.lesson.quizzes[0].correctOptionId,
    ).toBe("a");
    expect(validateAndHealLesson(validated.lesson).healedIssuesCount).toBe(0);
  });

  it("sanitizes runaway interactive_diagram layerLabels and filters unknown quiz types", () => {
    const rawFromLlm = {
      lessonTitle: "Memory Management",
      overview: "Paging and Virtual Memory",
      modules: [
        {
          id: "m1",
          title: "Paging",
          sourceSlides: [1],
          coreContent: { summary: "Virtual to Physical", keyPoints: ["TLB"] },
          extraContent: { gapIdentified: "Gap", explanation: "Exp" },
          visual: {
            type: "interactive_diagram",
            title: "Address Translation",
            subtitle: "TLB + Page Table",
            interactiveDiagram: {
              layerLabels: {
                top: "CPU Layer: this colon explanation should be stripped (extra)",
                middle: "A".repeat(75), // > 60 chars runaway degeneration -> dropped
                bottom: "Physical RAM Tier",
              },
              nodes: [
                {
                  id: "cpu",
                  label: "CPU",
                  layer: "top",
                  summary: "Generates VA",
                  detail: "Sends virtual address",
                  connectsTo: [{ targetId: "ram", relationLabel: "translate" }],
                },
                {
                  id: "ram",
                  label: "Physical RAM",
                  layer: "bottom",
                  summary: "Stores frames",
                  detail: "Physical frames",
                  connectsTo: [],
                },
              ],
            },
          },
        },
      ],
      quizzes: [
        {
          id: "q-unknown",
          moduleId: "m1",
          type: "essay_prompt", // unsupported type -> filtered & counted
          prompt: "Write an essay",
        },
      ],
    };

    const { lesson, healedCount } = normalizeGeminiLessonWithStats(rawFromLlm, "exam_focus");
    const vis = lesson.modules[0].visual;

    expect(vis?.type).toBe("interactive_diagram");
    if (vis?.type === "interactive_diagram") {
      expect(vis.layerLabels).toEqual({
        top: "CPU Layer",
        bottom: "Physical RAM Tier",
      });
    }
    expect(lesson.quizzes).toHaveLength(0);
    expect(healedCount).toBe(1);
  });

  it("throws only when zero usable module objects exist", () => {
    expect(() =>
      normalizeGeminiLesson(
        { lessonTitle: "Empty", overview: "", modules: [null, "bad-entry"], quizzes: [] },
        "exam_focus",
      ),
    ).toThrow(/usable modules/i);
  });
});
