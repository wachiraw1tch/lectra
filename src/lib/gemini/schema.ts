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
        { gapIdentified: S(), explanation: S(), analogy: S() },
        ["gapIdentified", "explanation"],
      ),
      detailedExplanation: arr(
        S("Teaching paragraph explaining the why and how step-by-step (2-4 paragraphs in deep_mastery)"),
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

function normalizeVisual(v: Rec | undefined): VisualSpec | null {
  if (!v) return null;
  const title = s(v.title, "Visual");
  const subtitle = s(v.subtitle);

  if (v.type === "step_flow") {
    const sf = (v.stepFlow ?? {}) as Rec;
    const nodes = a(sf.nodes).map((n, i) => ({
      id: s(n.id, `n${i}`),
      label: s(n.label, `Node ${i + 1}`),
      role: s(n.role),
      icon: s(n.icon) || undefined,
    }));
    const ids = new Set(nodes.map((n) => n.id));
    const steps = a(sf.steps)
      .filter((st) => ids.has(s(st.activeNodeId)))
      .map((st, i) => ({
        stepNumber: i + 1,
        activeNodeId: s(st.activeNodeId),
        targetNodeId: ids.has(s(st.targetNodeId)) ? s(st.targetNodeId) : undefined,
        packetLabel: s(st.packetLabel) || undefined,
        title: s(st.title, `Step ${i + 1}`),
        description: s(st.description),
      }));
    if (nodes.length < 1 || steps.length < 1) return null;
    return { type: "step_flow", title, subtitle, nodes, steps };
  }

  if (v.type === "compare_matrix") {
    const cm = (v.compareMatrix ?? {}) as Rec;
    const l = (cm.leftItem ?? {}) as Rec;
    const r = (cm.rightItem ?? {}) as Rec;
    const dimensions = a(cm.dimensions).map((d, i) => ({
      id: s(d.id, `d${i}`),
      label: s(d.label, `Dimension ${i + 1}`),
      leftValue: s(d.leftValue),
      rightValue: s(d.rightValue),
      tradeoffNote: s(d.tradeoffNote),
      winner: (["left", "right", "tie"] as const).find((w) => w === d.winner),
    }));
    if (dimensions.length < 1) return null;
    return {
      type: "compare_matrix",
      title,
      subtitle,
      leftItem: { name: s(l.name, "A"), tagline: s(l.tagline), accent: pickAccent(l.accent, "indigo") },
      rightItem: { name: s(r.name, "B"), tagline: s(r.tagline), accent: pickAccent(r.accent, "amber") },
      dimensions,
    };
  }

  if (v.type === "interactive_diagram") {
    const dg = (v.interactiveDiagram ?? {}) as Rec;
    const raw = a(dg.nodes);
    const ids = new Set(raw.map((n, i) => s(n.id, `n${i}`)));
    const nodes = raw.map((n, i) => ({
      id: s(n.id, `n${i}`),
      label: s(n.label, `Node ${i + 1}`),
      layer: (["top", "middle", "bottom"] as const).find((l) => l === n.layer) ?? "middle",
      summary: s(n.summary),
      detail: s(n.detail),
      connectsTo: a(n.connectsTo)
        .filter((c) => ids.has(s(c.targetId)) && s(c.targetId) !== s(n.id))
        .map((c) => ({ targetId: s(c.targetId), relationLabel: s(c.relationLabel) })),
    }));
    if (nodes.length < 1) return null;
    const sanitizeLayerLabel = (val: unknown): string => {
      const raw = s(val).trim();
      if (!raw || raw.length > 60) return "";
      const cut = raw.split(/[:\n]|--|\s-\s/)[0].replace(/\([^)]*\)/g, "").trim();
      if (!cut) return "";
      return cut.length > 36 ? `${cut.slice(0, 35).trimEnd()}…` : cut;
    };
    const rawLabels = dg.layerLabels as Rec | undefined;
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
    return { type: "interactive_diagram", title, subtitle, ...(layerLabels ? { layerLabels } : {}), nodes };
  }
  return null;
}

function normalizeQuiz(q: Rec, moduleIds: Set<string>, fallbackModule: string, i: number): QuizQuestion | null {
  const moduleId = moduleIds.has(s(q.moduleId)) ? s(q.moduleId) : fallbackModule;
  const id = s(q.id, `q${i + 1}`);
  const prompt = s(q.prompt);
  if (!prompt) return null;

  if (q.type === "multiple_choice") {
    const options = a(q.options).map((o, k) => ({ id: s(o.id, `o${k}`), text: s(o.text), explanation: s(o.explanation) }));
    const correctOptionId = s(q.correctOptionId);
    if (options.length < 2 || !options.some((o) => o.id === correctOptionId)) return null;
    return { id, moduleId, type: "multiple_choice", prompt, options, correctOptionId };
  }
  if (q.type === "sequence_order") {
    const items = a(q.items).map((it, k) => ({ id: s(it.id, `i${k}`), label: s(it.label) }));
    const ids = items.map((it) => it.id);
    const order = (Array.isArray(q.correctOrder) ? (q.correctOrder as unknown[]).map(String) : []).filter((x) => ids.includes(x));
    if (items.length < 2 || order.length !== items.length || new Set(order).size !== items.length) return null;
    return { id, moduleId, type: "sequence_order", prompt, items, correctOrder: order, explanation: s(q.explanation) };
  }
  return null;
}

export function normalizeGeminiLesson(rawJson: unknown, mode: LearningMode): LessonPlan {
  const parsed = rawSchema.parse(rawJson);
  const modules: LessonModule[] = [];

  parsed.modules.forEach((m: Rec, i: number) => {
    const visual = normalizeVisual(m.visual as Rec | undefined);
    if (!visual) return;
    const core = (m.coreContent ?? {}) as Rec;
    const extra = (m.extraContent ?? {}) as Rec;
    const sq = m.sideQuest as Rec | undefined;
    const we = m.workedExample as Rec | undefined;
    const slides = (Array.isArray(m.sourceSlides) ? m.sourceSlides : []).filter((x): x is number => typeof x === "number");

    const detailedExplanation = (Array.isArray(m.detailedExplanation) ? m.detailedExplanation : [])
      .map((p) => (typeof p === "string" ? p.trim() : ""))
      .filter(Boolean);

    const workedSteps = we && Array.isArray(we.steps)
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
      visual,
    });
  });

  if (modules.length === 0) {
    throw new Error("The AI response did not contain any usable modules.");
  }
  const moduleIds = new Set(modules.map((m) => m.id));
  const quizzes = parsed.quizzes
    .map((q: Rec, i: number) => normalizeQuiz(q, moduleIds, modules[0].id, i))
    .filter((q: QuizQuestion | null): q is QuizQuestion => q !== null);

  return {
    id: `lesson-${Date.now()}`,
    lessonTitle: parsed.lessonTitle || "Untitled Lesson",
    overview: parsed.overview,
    detectedLanguage: parsed.detectedLanguage || "unknown",
    mode,
    modules,
    quizzes,
  };
}
