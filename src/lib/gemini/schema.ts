import { Type } from "@google/genai";
import { z } from "zod";
import type {
  LearningMode,
  LessonModule,
  LessonPlan,
  QuizQuestion,
  VisualSpec,
} from "@/types/lesson";
import { NODE_ICON_KEYS } from "@/lib/visuals/nodeIcons";

const S = (description?: string) => ({ type: Type.STRING, description });
const arr = (items: object) => ({ type: Type.ARRAY, items });
const obj = (properties: Record<string, object>, required?: string[]) => ({
  type: Type.OBJECT,
  properties,
  ...(required && required.length > 0 ? { required } : {}),
});

const stepFlowSchema = obj(
  {
    nodes: arr(
      obj(
        {
          id: S(),
          label: S(),
          role: S(),
          icon: {
            type: Type.STRING,
            enum: [...NODE_ICON_KEYS],
            description: "Curated Lucide icon key best matching this node's concept",
          },
        },
        ["id", "label", "role"],
      ),
    ),
    steps: arr(
      obj(
        {
          stepNumber: { type: Type.INTEGER },
          activeNodeId: S("must match a node id"),
          targetNodeId: S("optional node id the packet travels to"),
          packetLabel: S("optional short packet label e.g. SYN"),
          title: S(),
          description: S(),
        },
        ["stepNumber", "activeNodeId", "title", "description"],
      ),
    ),
  },
  ["nodes", "steps"],
);

const accent = { type: Type.STRING, enum: ["indigo", "cyan", "emerald", "amber"] };
const compareItem = obj({ name: S(), tagline: S(), accent }, ["name", "tagline", "accent"]);
const compareMatrixSchema = obj(
  {
    leftItem: compareItem,
    rightItem: compareItem,
    dimensions: arr(
      obj(
        {
          id: S(),
          label: S(),
          leftValue: S(),
          rightValue: S(),
          tradeoffNote: S(),
          winner: { type: Type.STRING, enum: ["left", "right", "tie"] },
        },
        ["id", "label", "leftValue", "rightValue", "tradeoffNote"],
      ),
    ),
  },
  ["leftItem", "rightItem", "dimensions"],
);

const diagramSchema = obj(
  {
    layerLabels: obj(
      {
        top: S("Optional 2-4 word noun phrase ONLY, max 30 chars (e.g. 'Aging Layer', 'Ready Queue', 'CPU Core'). NO sentences, colons, parentheses, or descriptions."),
        middle: S("Optional 2-4 word noun phrase ONLY, max 30 chars. NO sentences, colons, parentheses, or descriptions."),
        bottom: S("Optional 2-4 word noun phrase ONLY, max 30 chars. NO sentences, colons, parentheses, or descriptions."),
      },
      [],
    ),
    nodes: arr(
      obj(
        {
          id: S(),
          label: S(),
          layer: { type: Type.STRING, enum: ["top", "middle", "bottom"] },
          summary: S(),
          detail: S(),
          connectsTo: arr(
            obj({ targetId: S(), relationLabel: S() }, ["targetId", "relationLabel"]),
          ),
        },
        ["id", "label", "layer", "summary", "detail", "connectsTo"],
      ),
    ),
  },
  ["nodes"],
);

function buildModuleSchema(mode: LearningMode) {
  const baseRequired = [
    "id",
    "title",
    "sourceSlides",
    "estimatedMinutes",
    "coreContent",
    "extraContent",
    "visual",
  ];
  const required =
    mode === "deep_mastery"
      ? [...baseRequired, "detailedExplanation", "workedExample", "commonPitfalls"]
      : baseRequired;

  return obj(
    {
      id: S("short unique id like m1"),
      title: S(),
      sourceSlides: arr({ type: Type.INTEGER }),
      estimatedMinutes: { type: Type.INTEGER },
      coreContent: obj(
        {
          summary: S(),
          keyPoints: arr(
            S("In deep_mastery: rich teaching point formatted '**Keyword:** 2-3 sentence explanation'"),
          ),
        },
        ["summary", "keyPoints"],
      ),
      extraContent: obj(
        {
          gapIdentified: S(
            "Specific conceptual question or missing logical link skipped by the slide; Paragraph 1 of Deep Dive must directly answer this exact gap",
          ),
          explanation: S(
            "Concise Deep Dive explanation that directly answers gapIdentified first without repeating coreContent definitions or examples",
          ),
          analogy: S(),
        },
        ["gapIdentified", "explanation"],
      ),
      detailedExplanation: arr(
        S(
          "Teaching paragraphs (2-4 in deep_mastery). Paragraph 1 MUST directly and thoroughly answer extraContent.gapIdentified without repeating definitions/examples from coreContent; later paragraphs deepen causal mechanisms and trade-offs.",
        ),
      ),
      workedExample: obj(
        {
          title: S("Title of the concrete walkthrough or worked calculation"),
          scenario: S("Concrete problem setup, inputs, or system state"),
          steps: arr(
            S("Single verified numbered step with exact numbers/formulas/states, no self-corrections, no leading bullet"),
          ),
          result: S("Final verified answer or key outcome of the walkthrough"),
        },
        ["title", "scenario", "steps", "result"],
      ),
      commonPitfalls: arr(
        obj(
          {
            mistake: S("Common misconception or exam trap students fall for"),
            explanation: S("Clear correction explaining why the misconception is wrong and what is right"),
          },
          ["mistake", "explanation"],
        ),
      ),
      sideQuest: obj(
        { triggerLabel: S(), title: S(), explanation: S(), takeaway: S() },
        ["triggerLabel", "title", "explanation", "takeaway"],
      ),
      visual: obj(
        {
          type: { type: Type.STRING, enum: ["step_flow", "compare_matrix", "interactive_diagram"] },
          title: S(),
          subtitle: S(),
          stepFlow: stepFlowSchema,
          compareMatrix: compareMatrixSchema,
          interactiveDiagram: diagramSchema,
        },
        ["type", "title", "subtitle"],
      ),
    },
    required,
  );
}

const quizSchema = obj(
  {
    id: S(),
    moduleId: S("id of the related module"),
    type: { type: Type.STRING, enum: ["multiple_choice", "sequence_order"] },
    prompt: S(),
    explanation: S("for sequence_order: why this order is correct"),
    options: arr(obj({ id: S(), text: S(), explanation: S("why right or wrong") }, ["id", "text", "explanation"])),
    correctOptionId: S(),
    items: arr(obj({ id: S(), label: S() }, ["id", "label"])),
    correctOrder: arr(S()),
  },
  ["id", "moduleId", "type", "prompt"],
);

export function getGeminiResponseSchema(mode: LearningMode) {
  return obj(
    {
      lessonTitle: S(),
      overview: S(),
      detectedLanguage: S(),
      modules: arr(buildModuleSchema(mode)),
      quizzes: arr(quizSchema),
    },
    ["lessonTitle", "overview", "modules", "quizzes"],
  );
}

export const geminiResponseSchema = getGeminiResponseSchema("exam_focus");

// ---------- Zod parsing + normalization ----------

const str = z.string().default("");
const rawSchema = z.object({
  lessonTitle: str,
  overview: str,
  detectedLanguage: str.optional(),
  modules: z.array(z.any()).default([]),
  quizzes: z.array(z.any()).default([]),
});

type Rec = Record<string, unknown>;
const s = (v: unknown, d = ""): string => (typeof v === "string" ? v : d);
const a = (v: unknown): Rec[] => (Array.isArray(v) ? (v as Rec[]).filter((x) => x && typeof x === "object") : []);
const accents = ["indigo", "cyan", "emerald", "amber"] as const;
const pickAccent = (v: unknown, fallback: (typeof accents)[number]) =>
  (accents as readonly string[]).includes(v as string) ? (v as (typeof accents)[number]) : fallback;

function normalizeVisual(rawVisual: unknown): VisualSpec | null {
  if (!rawVisual || typeof rawVisual !== "object" || Array.isArray(rawVisual)) return null;
  const v = rawVisual as Rec;
  const title = s(v.title, "Visual");
  const subtitle = s(v.subtitle);

  if (v.type === "step_flow") {
    if (!v.stepFlow || typeof v.stepFlow !== "object" || Array.isArray(v.stepFlow)) return null;
    const sf = v.stepFlow as Rec;
    const nodes = a(sf.nodes).map((n) => ({
      id: s(n.id),
      label: s(n.label),
      role: s(n.role),
      icon: s(n.icon) || undefined,
    }));
    const steps = a(sf.steps).map((st, i) => ({
      stepNumber: typeof st.stepNumber === "number" ? st.stepNumber : i + 1,
      activeNodeId: s(st.activeNodeId),
      targetNodeId: s(st.targetNodeId) || undefined,
      packetLabel: s(st.packetLabel) || undefined,
      title: s(st.title),
      description: s(st.description),
    }));
    if (nodes.length === 0 && steps.length === 0) return null;
    return { type: "step_flow", title, subtitle, nodes, steps };
  }

  if (v.type === "compare_matrix") {
    if (!v.compareMatrix || typeof v.compareMatrix !== "object" || Array.isArray(v.compareMatrix)) {
      return null;
    }
    const cm = v.compareMatrix as Rec;
    const l = (cm.leftItem && typeof cm.leftItem === "object" ? cm.leftItem : {}) as Rec;
    const r = (cm.rightItem && typeof cm.rightItem === "object" ? cm.rightItem : {}) as Rec;
    const dimensions = a(cm.dimensions).map((d, i) => ({
      id: s(d.id, `d${i}`),
      label: s(d.label),
      leftValue: s(d.leftValue),
      rightValue: s(d.rightValue),
      tradeoffNote: s(d.tradeoffNote),
      winner: (["left", "right", "tie"] as const).find((w) => w === d.winner),
    }));
    if (dimensions.length === 0) return null;
    return {
      type: "compare_matrix",
      title,
      subtitle,
      leftItem: { name: s(l.name), tagline: s(l.tagline), accent: pickAccent(l.accent, "indigo") },
      rightItem: { name: s(r.name), tagline: s(r.tagline), accent: pickAccent(r.accent, "amber") },
      dimensions,
    };
  }

  if (v.type === "interactive_diagram") {
    if (
      !v.interactiveDiagram ||
      typeof v.interactiveDiagram !== "object" ||
      Array.isArray(v.interactiveDiagram)
    ) {
      return null;
    }
    const dg = v.interactiveDiagram as Rec;
    const raw = a(dg.nodes);
    const nodes = raw.map((n) => ({
      id: s(n.id),
      label: s(n.label),
      layer: (["top", "middle", "bottom"] as const).find((l) => l === n.layer) ?? "middle",
      summary: s(n.summary),
      detail: s(n.detail),
      connectsTo: a(n.connectsTo).map((c) => ({
        targetId: s(c.targetId),
        relationLabel: s(c.relationLabel),
      })),
    }));
    if (nodes.length === 0) return null;
    const sanitizeLayerLabel = (val: unknown): string => {
      const raw = s(val).trim();
      if (!raw || raw.length > 60) return "";
      const cut = raw.split(/[:\n]|--|\s-\s/)[0].replace(/\([^)]*\)/g, "").trim();
      if (!cut) return "";
      return cut.length > 36 ? `${cut.slice(0, 35).trimEnd()}…` : cut;
    };
    const rawLabels =
      dg.layerLabels && typeof dg.layerLabels === "object"
        ? (dg.layerLabels as Rec)
        : undefined;
    const topLabel = rawLabels ? sanitizeLayerLabel(rawLabels.top) : "";
    const middleLabel = rawLabels ? sanitizeLayerLabel(rawLabels.middle) : "";
    const bottomLabel = rawLabels ? sanitizeLayerLabel(rawLabels.bottom) : "";
    const layerLabels =
      topLabel || middleLabel || bottomLabel
        ? {
            ...(topLabel ? { top: topLabel } : {}),
            ...(middleLabel ? { middle: middleLabel } : {}),
            ...(bottomLabel ? { bottom: bottomLabel } : {}),
          }
        : undefined;
    return {
      type: "interactive_diagram",
      title,
      subtitle,
      ...(layerLabels ? { layerLabels } : {}),
      nodes,
    };
  }
  return null;
}

function normalizeQuiz(q: Rec, moduleIds: Set<string>, fallbackModule: string, i: number): QuizQuestion | null {
  const rawModuleId = s(q.moduleId);
  const moduleId = rawModuleId && moduleIds.has(rawModuleId) ? rawModuleId : rawModuleId || fallbackModule;
  const id = s(q.id, `q${i + 1}`);
  const prompt = s(q.prompt);

  if (q.type === "multiple_choice") {
    const options = a(q.options).map((o, k) => ({
      id: s(o.id, `o${k + 1}`),
      text: s(o.text),
      explanation: s(o.explanation),
    }));
    const correctOptionId =
      typeof q.correctOptionId === "number"
        ? String(q.correctOptionId)
        : s(q.correctOptionId);
    return { id, moduleId, type: "multiple_choice", prompt, options, correctOptionId };
  }
  if (q.type === "sequence_order") {
    const items = a(q.items).map((it, k) => ({ id: s(it.id, `i${k + 1}`), label: s(it.label) }));
    const order = Array.isArray(q.correctOrder) ? (q.correctOrder as unknown[]).map(String) : [];
    return { id, moduleId, type: "sequence_order", prompt, items, correctOrder: order, explanation: s(q.explanation) };
  }
  return null;
}

export interface NormalizeLessonResult {
  lesson: LessonPlan;
  healedCount: number;
}

/**
 * Normalizes raw Gemini JSON into a LessonPlan while NEVER dropping a module whose
 * `visual` field is missing or malformed — preserves all text fields, omits the broken
 * `visual`, and increments `healedCount`.
 */
export function normalizeGeminiLessonWithStats(
  rawJson: unknown,
  mode: LearningMode,
): NormalizeLessonResult {
  const parsed = rawSchema.parse(rawJson);
  const modules: LessonModule[] = [];
  let healedCount = 0;

  parsed.modules.forEach((rawMod: unknown, i: number) => {
    if (!rawMod || typeof rawMod !== "object" || Array.isArray(rawMod)) {
      healedCount += 1;
      return;
    }
    const m = rawMod as Rec;
    const core = (m.coreContent && typeof m.coreContent === "object" ? m.coreContent : {}) as Rec;
    const extra = (
      m.extraContent && typeof m.extraContent === "object" ? m.extraContent : {}
    ) as Rec;

    // Preserve the entire module even when visual is malformed/missing; omit only `visual` and count it as healed.
    const normalizedVisual = normalizeVisual(m.visual);
    if (normalizedVisual === null) {
      healedCount += 1;
    }

    const sq = m.sideQuest && typeof m.sideQuest === "object" ? (m.sideQuest as Rec) : undefined;
    const we =
      m.workedExample && typeof m.workedExample === "object"
        ? (m.workedExample as Rec)
        : undefined;
    const slides = (Array.isArray(m.sourceSlides) ? m.sourceSlides : []).filter(
      (x): x is number => typeof x === "number",
    );

    const detailedExplanation = (
      Array.isArray(m.detailedExplanation) ? m.detailedExplanation : []
    )
      .map((p) => (typeof p === "string" ? p.trim() : ""))
      .filter(Boolean);

    const workedSteps =
      we && Array.isArray(we.steps)
        ? we.steps.map((st) => (typeof st === "string" ? st.trim() : "")).filter(Boolean)
        : [];
    const workedExample =
      we && (s(we.scenario).trim() || workedSteps.length > 0)
        ? {
            title: s(we.title, "Worked Example").trim(),
            scenario: s(we.scenario).trim(),
            steps: workedSteps,
            result: s(we.result).trim(),
          }
        : undefined;

    const commonPitfalls = a(m.commonPitfalls)
      .map((p) => ({ mistake: s(p.mistake).trim(), explanation: s(p.explanation).trim() }))
      .filter((p) => Boolean(p.mistake && p.explanation));

    modules.push({
      id: s(m.id, `m${i + 1}`),
      title: s(m.title, `Module ${i + 1}`),
      sourceSlides: slides,
      estimatedMinutes: typeof m.estimatedMinutes === "number" ? m.estimatedMinutes : 5,
      coreContent: {
        summary: s(core.summary),
        keyPoints: (Array.isArray(core.keyPoints) ? core.keyPoints : []).map(String),
      },
      extraContent: {
        gapIdentified: s(extra.gapIdentified),
        explanation: s(extra.explanation),
        analogy: s(extra.analogy) || undefined,
      },
      detailedExplanation: detailedExplanation.length > 0 ? detailedExplanation : undefined,
      workedExample,
      commonPitfalls: commonPitfalls.length > 0 ? commonPitfalls : undefined,
      sideQuest:
        sq && s(sq.explanation)
          ? {
              triggerLabel: s(sq.triggerLabel, "ยังไม่เก็ต? ปูพื้นฐานตรงนี้"),
              title: s(sq.title),
              explanation: s(sq.explanation),
              takeaway: s(sq.takeaway),
            }
          : undefined,
      ...(normalizedVisual ? { visual: normalizedVisual } : {}),
    });
  });

  if (modules.length === 0) {
    throw new Error("The AI response did not contain any usable modules.");
  }
  const moduleIds = new Set(modules.map((m) => m.id));
  const quizzes: QuizQuestion[] = [];
  parsed.quizzes.forEach((rawQuiz: unknown, i: number) => {
    if (!rawQuiz || typeof rawQuiz !== "object" || Array.isArray(rawQuiz)) {
      healedCount += 1;
      return;
    }
    const normalized = normalizeQuiz(rawQuiz as Rec, moduleIds, modules[0].id, i);
    if (normalized) {
      quizzes.push(normalized);
    } else {
      healedCount += 1;
    }
  });

  return {
    lesson: {
      id: `lesson-${Date.now()}`,
      lessonTitle: parsed.lessonTitle || "Untitled Lesson",
      overview: parsed.overview,
      detectedLanguage: parsed.detectedLanguage || "unknown",
      mode,
      modules,
      quizzes,
    },
    healedCount,
  };
}

export function normalizeGeminiLesson(rawJson: unknown, mode: LearningMode): LessonPlan {
  return normalizeGeminiLessonWithStats(rawJson, mode).lesson;
}
