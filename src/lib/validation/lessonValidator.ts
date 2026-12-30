import type {
  Accent,
  CompareMatrixVisualSpec,
  InteractiveDiagramVisualSpec,
  LessonModule,
  LessonPlan,
  MultipleChoiceQuestion,
  QuizQuestion,
  SequenceOrderQuestion,
  StepFlowVisualSpec,
  TextSummaryVisualSpec,
  VisualSpec,
} from "@/types/lesson";
import { NODE_ICON_KEYS } from "@/lib/visuals/nodeIcons";

export interface LessonValidationResult {
  lesson: LessonPlan;
  healedIssuesCount: number;
}

const VALID_ICON_SET = new Set<string>(NODE_ICON_KEYS);
const VALID_ACCENTS = new Set<Accent>(["indigo", "cyan", "emerald", "amber"]);
const VALID_LAYERS = new Set<"top" | "middle" | "bottom">(["top", "middle", "bottom"]);
const VALID_WINNERS = new Set<"left" | "right" | "tie">(["left", "right", "tie"]);

function buildTextSummaryFallback(
  mod: LessonModule,
  title?: string,
  subtitle?: string,
): TextSummaryVisualSpec {
  const highlights = (mod.coreContent?.keyPoints ?? [])
    .map((p) => p.trim())
    .filter(Boolean)
    .slice(0, 4);
  return {
    type: "text_summary",
    title: (title || mod.title || "Concept Summary").trim(),
    subtitle: (subtitle || "สรุปแนวคิดสำคัญ / Key Concept Summary").trim(),
    summary: (
      mod.coreContent?.summary ||
      mod.extraContent?.explanation ||
      mod.title ||
      ""
    ).trim(),
    highlights,
  };
}

function resolveNodeId(
  rawId: string | undefined,
  idSet: Set<string>,
  lowerIdMap: Map<string, string>,
  lowerLabelMap: Map<string, string>,
): { id?: string; healed: boolean } {
  const trimmed = (rawId ?? "").trim();
  if (!trimmed) return { id: undefined, healed: false };
  if (idSet.has(trimmed)) return { id: trimmed, healed: false };

  const lower = trimmed.toLowerCase();
  const byCase = lowerIdMap.get(lower);
  if (byCase) return { id: byCase, healed: true };

  const byLabel = lowerLabelMap.get(lower);
  if (byLabel) return { id: byLabel, healed: true };

  return { id: undefined, healed: true };
}

function healStepFlow(
  spec: StepFlowVisualSpec,
  mod: LessonModule,
): { visual: VisualSpec; healed: number } {
  let healed = 0;
  const rawNodes = Array.isArray(spec.nodes) ? spec.nodes : [];
  const validNodes: StepFlowVisualSpec["nodes"] = [];
  const idSet = new Set<string>();
  const lowerIdMap = new Map<string, string>();
  const lowerLabelMap = new Map<string, string>();

  for (let i = 0; i < rawNodes.length; i++) {
    const raw = rawNodes[i];
    if (!raw || typeof raw !== "object") {
      healed += 1;
      continue;
    }
    let id = typeof raw.id === "string" ? raw.id.trim() : "";
    let label = typeof raw.label === "string" ? raw.label.trim() : "";
    const role = typeof raw.role === "string" ? raw.role.trim() : "";

    if (!id && !label) {
      healed += 1;
      continue;
    }
    if (!id) {
      id = `n${validNodes.length + 1}`;
      healed += 1;
    }
    if (!label) {
      label = id;
      healed += 1;
    }
    if (idSet.has(id)) {
      let suffix = 2;
      while (idSet.has(`${id}_${suffix}`)) suffix += 1;
      id = `${id}_${suffix}`;
      healed += 1;
    }

    let icon = typeof raw.icon === "string" ? raw.icon.trim().toLowerCase() : undefined;
    if (icon && !VALID_ICON_SET.has(icon)) {
      icon = undefined;
      healed += 1;
    }

    idSet.add(id);
    if (!lowerIdMap.has(id.toLowerCase())) lowerIdMap.set(id.toLowerCase(), id);
    if (!lowerLabelMap.has(label.toLowerCase())) lowerLabelMap.set(label.toLowerCase(), id);

    validNodes.push({
      id,
      label,
      role,
      ...(icon ? { icon } : {}),
    });
  }

  // Fallback gracefully to a clean text summary if < 2 valid nodes remain.
  if (validNodes.length < 2) {
    healed += 1;
    return {
      visual: buildTextSummaryFallback(mod, spec.title, spec.subtitle),
      healed,
    };
  }

  const labelById = new Map(validNodes.map((n) => [n.id, n.label]));
  const rawSteps = Array.isArray(spec.steps) ? spec.steps : [];
  const validSteps: StepFlowVisualSpec["steps"] = [];

  for (let i = 0; i < rawSteps.length; i++) {
    const raw = rawSteps[i];
    if (!raw || typeof raw !== "object") {
      healed += 1;
      continue;
    }

    const resolvedActive = resolveNodeId(raw.activeNodeId, idSet, lowerIdMap, lowerLabelMap);
    if (resolvedActive.healed) healed += 1;
    const activeNodeId = resolvedActive.id ?? validNodes[0].id;
    if (!resolvedActive.id && !resolvedActive.healed) {
      // activeNodeId was completely empty
      healed += 1;
    }

    let targetNodeId: string | undefined;
    if (typeof raw.targetNodeId === "string" && raw.targetNodeId.trim()) {
      const resolvedTarget = resolveNodeId(raw.targetNodeId, idSet, lowerIdMap, lowerLabelMap);
      if (resolvedTarget.healed) healed += 1;
      if (resolvedTarget.id && resolvedTarget.id !== activeNodeId) {
        targetNodeId = resolvedTarget.id;
      } else if (resolvedTarget.id === activeNodeId) {
        healed += 1;
      }
    }

    let title = typeof raw.title === "string" ? raw.title.trim() : "";
    let description = typeof raw.description === "string" ? raw.description.trim() : "";
    let packetLabel =
      typeof raw.packetLabel === "string" && raw.packetLabel.trim()
        ? raw.packetLabel.trim()
        : undefined;

    if (!title) {
      const fromName = labelById.get(activeNodeId) ?? activeNodeId;
      const toName = targetNodeId ? labelById.get(targetNodeId) : undefined;
      title = toName ? `${fromName} → ${toName}` : `Step ${validSteps.length + 1}: ${fromName}`;
      healed += 1;
    }
    if (!description) {
      description = title;
      healed += 1;
    }
    if (packetLabel && packetLabel.length > 36) {
      packetLabel = `${packetLabel.slice(0, 35).trimEnd()}…`;
      healed += 1;
    }

    const stepNumber = validSteps.length + 1;
    if (raw.stepNumber !== stepNumber) {
      // Quietly normalize numbering without inflating healedIssuesCount unless already invalid
      if (typeof raw.stepNumber !== "number" || raw.stepNumber < 1) healed += 1;
    }

    validSteps.push({
      stepNumber,
      activeNodeId,
      ...(targetNodeId ? { targetNodeId } : {}),
      ...(packetLabel ? { packetLabel } : {}),
      title,
      description,
    });
  }

  if (validSteps.length === 0) {
    healed += 1;
    return {
      visual: buildTextSummaryFallback(mod, spec.title, spec.subtitle),
      healed,
    };
  }

  return {
    visual: {
      type: "step_flow",
      title: (spec.title || mod.title || "Step Flow").trim(),
      subtitle: (spec.subtitle || "").trim(),
      nodes: validNodes,
      steps: validSteps,
    },
    healed,
  };
}

function healInteractiveDiagram(
  spec: InteractiveDiagramVisualSpec,
  mod: LessonModule,
): { visual: VisualSpec; healed: number } {
  let healed = 0;
  const rawNodes = Array.isArray(spec.nodes) ? spec.nodes : [];
  const prelimNodes: InteractiveDiagramVisualSpec["nodes"] = [];
  const idSet = new Set<string>();
  const lowerIdMap = new Map<string, string>();
  const lowerLabelMap = new Map<string, string>();

  for (let i = 0; i < rawNodes.length; i++) {
    const raw = rawNodes[i];
    if (!raw || typeof raw !== "object") {
      healed += 1;
      continue;
    }
    let id = typeof raw.id === "string" ? raw.id.trim() : "";
    let label = typeof raw.label === "string" ? raw.label.trim() : "";
    if (!id && !label) {
      healed += 1;
      continue;
    }
    if (!id) {
      id = `d${prelimNodes.length + 1}`;
      healed += 1;
    }
    if (!label) {
      label = id;
      healed += 1;
    }
    if (idSet.has(id)) {
      let suffix = 2;
      while (idSet.has(`${id}_${suffix}`)) suffix += 1;
      id = `${id}_${suffix}`;
      healed += 1;
    }
    const layer = VALID_LAYERS.has(raw.layer) ? raw.layer : "middle";
    if (!VALID_LAYERS.has(raw.layer)) healed += 1;

    const summary = typeof raw.summary === "string" ? raw.summary.trim() : "";
    const detail = typeof raw.detail === "string" ? raw.detail.trim() : summary || label;

    idSet.add(id);
    if (!lowerIdMap.has(id.toLowerCase())) lowerIdMap.set(id.toLowerCase(), id);
    if (!lowerLabelMap.has(label.toLowerCase())) lowerLabelMap.set(label.toLowerCase(), id);

    prelimNodes.push({
      id,
      label,
      layer,
      summary,
      detail,
      connectsTo: Array.isArray(raw.connectsTo) ? raw.connectsTo : [],
    });
  }

  if (prelimNodes.length < 2) {
    healed += 1;
    return {
      visual: buildTextSummaryFallback(mod, spec.title, spec.subtitle),
      healed,
    };
  }

  const validNodes = prelimNodes.map((node) => {
    const seenTargets = new Set<string>();
    const cleanEdges: { targetId: string; relationLabel: string }[] = [];

    for (const edge of node.connectsTo) {
      if (!edge || typeof edge !== "object") {
        healed += 1;
        continue;
      }
      const resolved = resolveNodeId(edge.targetId, idSet, lowerIdMap, lowerLabelMap);
      if (resolved.healed) healed += 1;
      if (!resolved.id || resolved.id === node.id || seenTargets.has(resolved.id)) {
        if (!resolved.healed) healed += 1;
        continue;
      }
      seenTargets.add(resolved.id);
      let relationLabel =
        typeof edge.relationLabel === "string" ? edge.relationLabel.trim() : "";
      if (!relationLabel) {
        relationLabel = "connects";
        healed += 1;
      }
      cleanEdges.push({ targetId: resolved.id, relationLabel });
    }

    return { ...node, connectsTo: cleanEdges };
  });

  return {
    visual: {
      type: "interactive_diagram",
      title: (spec.title || mod.title || "Interactive Diagram").trim(),
      subtitle: (spec.subtitle || "").trim(),
      ...(spec.layerLabels ? { layerLabels: spec.layerLabels } : {}),
      nodes: validNodes,
    },
    healed,
  };
}

function healCompareMatrix(
  spec: CompareMatrixVisualSpec,
  mod: LessonModule,
): { visual: VisualSpec; healed: number } {
  let healed = 0;

  let leftName = typeof spec.leftItem?.name === "string" ? spec.leftItem.name.trim() : "";
  let rightName = typeof spec.rightItem?.name === "string" ? spec.rightItem.name.trim() : "";
  if (!leftName) {
    leftName = "Option A";
    healed += 1;
  }
  if (!rightName) {
    rightName = "Option B";
    healed += 1;
  }
  const leftAccent: Accent = VALID_ACCENTS.has(spec.leftItem?.accent)
    ? spec.leftItem.accent
    : "indigo";
  const rightAccent: Accent = VALID_ACCENTS.has(spec.rightItem?.accent)
    ? spec.rightItem.accent
    : "amber";

  const rawDims = Array.isArray(spec.dimensions) ? spec.dimensions : [];
  const validDims: CompareMatrixVisualSpec["dimensions"] = [];
  const seenIds = new Set<string>();
  const seenLabels = new Set<string>();

  for (let i = 0; i < rawDims.length; i++) {
    const raw = rawDims[i];
    if (!raw || typeof raw !== "object") {
      healed += 1;
      continue;
    }
    let label = typeof raw.label === "string" ? raw.label.trim() : "";
    let leftValue = typeof raw.leftValue === "string" ? raw.leftValue.trim() : "";
    let rightValue = typeof raw.rightValue === "string" ? raw.rightValue.trim() : "";
    const tradeoffNote = typeof raw.tradeoffNote === "string" ? raw.tradeoffNote.trim() : "";

    // Trim completely empty rows.
    if (!leftValue && !rightValue) {
      healed += 1;
      continue;
    }
    if (!label) {
      label = `Aspect ${validDims.length + 1}`;
      healed += 1;
    }
    if (seenLabels.has(label.toLowerCase())) {
      healed += 1;
      continue;
    }
    seenLabels.add(label.toLowerCase());

    // Ensure every row has values matching both columns.
    if (!leftValue) {
      leftValue = "—";
      healed += 1;
    }
    if (!rightValue) {
      rightValue = "—";
      healed += 1;
    }

    let id = typeof raw.id === "string" && raw.id.trim() ? raw.id.trim() : `d${validDims.length + 1}`;
    if (seenIds.has(id)) {
      id = `${id}_${validDims.length + 1}`;
      healed += 1;
    }
    seenIds.add(id);

    const winner = raw.winner && VALID_WINNERS.has(raw.winner) ? raw.winner : undefined;

    validDims.push({
      id,
      label,
      leftValue,
      rightValue,
      tradeoffNote: tradeoffNote || `${leftName} vs ${rightName}`,
      ...(winner ? { winner } : {}),
    });
  }

  if (validDims.length === 0) {
    healed += 1;
    return {
      visual: buildTextSummaryFallback(mod, spec.title, spec.subtitle),
      healed,
    };
  }

  return {
    visual: {
      type: "compare_matrix",
      title: (spec.title || mod.title || "Comparison").trim(),
      subtitle: (spec.subtitle || "").trim(),
      leftItem: {
        name: leftName,
        tagline: (spec.leftItem?.tagline || "").trim(),
        accent: leftAccent,
      },
      rightItem: {
        name: rightName,
        tagline: (spec.rightItem?.tagline || "").trim(),
        accent: rightAccent,
      },
      dimensions: validDims,
    },
    healed,
  };
}

function healMultipleChoice(
  q: MultipleChoiceQuestion,
  moduleId: string,
): { quiz: MultipleChoiceQuestion | null; healed: number } {
  let healed = 0;
  const prompt = typeof q.prompt === "string" ? q.prompt.trim() : "";
  if (!prompt) return { quiz: null, healed: 1 };

  const rawOptions = Array.isArray(q.options) ? q.options : [];
  const rawCorrect = typeof q.correctOptionId === "string" ? q.correctOptionId.trim() : "";

  // Deduplicate options by normalized text & unique ID, preferring the option marked correct.
  const deduped: MultipleChoiceQuestion["options"] = [];
  const seenTextIdx = new Map<string, number>();
  const seenIds = new Set<string>();

  for (let i = 0; i < rawOptions.length; i++) {
    const raw = rawOptions[i];
    if (!raw || typeof raw !== "object") {
      healed += 1;
      continue;
    }
    const text = typeof raw.text === "string" ? raw.text.trim() : "";
    if (!text) {
      healed += 1;
      continue;
    }
    let id = typeof raw.id === "string" && raw.id.trim() ? raw.id.trim() : `o${i + 1}`;
    const explanation =
      typeof raw.explanation === "string" && raw.explanation.trim()
        ? raw.explanation.trim()
        : "";
    const normText = text.toLowerCase();

    const existingIdx = seenTextIdx.get(normText);
    if (existingIdx !== undefined) {
      // If this duplicate happens to be the declared correctOptionId, keep its id on the existing option.
      if (id === rawCorrect && deduped[existingIdx].id !== rawCorrect) {
        seenIds.delete(deduped[existingIdx].id);
        deduped[existingIdx].id = id;
        seenIds.add(id);
      }
      healed += 1;
      continue;
    }

    if (seenIds.has(id)) {
      let suffix = 2;
      while (seenIds.has(`${id}_${suffix}`)) suffix += 1;
      id = `${id}_${suffix}`;
      healed += 1;
    }

    seenIds.add(id);
    seenTextIdx.set(normText, deduped.length);
    deduped.push({ id, text, explanation });
  }

  if (deduped.length < 2) {
    return { quiz: null, healed: healed + 1 };
  }

  // Resolve correctOptionId strictly to a valid index in [0, deduped.length - 1].
  let correctIndex = deduped.findIndex((o) => o.id === rawCorrect);
  if (correctIndex < 0 && rawCorrect) {
    // 1. Case-insensitive ID match
    correctIndex = deduped.findIndex((o) => o.id.toLowerCase() === rawCorrect.toLowerCase());
    // 2. Numeric index ("0".."n-1")
    if (correctIndex < 0 && /^\d+$/.test(rawCorrect)) {
      const idx = Number(rawCorrect);
      if (idx >= 0 && idx < deduped.length) correctIndex = idx;
    }
    // 3. Letter index ("A".."Z")
    if (correctIndex < 0 && /^[A-Za-z]$/.test(rawCorrect)) {
      const idx = rawCorrect.toUpperCase().charCodeAt(0) - 65;
      if (idx >= 0 && idx < deduped.length) correctIndex = idx;
    }
    // 4. Exact option text match
    if (correctIndex < 0) {
      correctIndex = deduped.findIndex(
        (o) => o.text.toLowerCase() === rawCorrect.toLowerCase(),
      );
    }
    if (correctIndex >= 0) healed += 1;
  }

  if (correctIndex < 0 || correctIndex >= deduped.length) {
    return { quiz: null, healed: healed + 1 };
  }

  const resolvedCorrectId = deduped[correctIndex].id;
  const finalOptions = deduped.map((o) => {
    if (!o.explanation) {
      healed += 1;
      return {
        ...o,
        explanation:
          o.id === resolvedCorrectId
            ? "ตัวเลือกนี้ถูกต้องตามแนวคิดหลักของบทเรียน"
            : "ตัวเลือกนี้ยังไม่ตรงกับกลไกที่อธิบายไว้ในบทเรียน",
      };
    }
    return o;
  });

  return {
    quiz: {
      id: (q.id || "q").trim(),
      moduleId,
      type: "multiple_choice",
      prompt,
      options: finalOptions,
      correctOptionId: resolvedCorrectId,
    },
    healed,
  };
}

function healSequenceOrder(
  q: SequenceOrderQuestion,
  moduleId: string,
): { quiz: SequenceOrderQuestion | null; healed: number } {
  let healed = 0;
  const prompt = typeof q.prompt === "string" ? q.prompt.trim() : "";
  if (!prompt) return { quiz: null, healed: 1 };

  const rawItems = Array.isArray(q.items) ? q.items : [];
  const items: SequenceOrderQuestion["items"] = [];
  const seenIds = new Set<string>();
  const seenLabels = new Set<string>();

  for (let i = 0; i < rawItems.length; i++) {
    const raw = rawItems[i];
    if (!raw || typeof raw !== "object") {
      healed += 1;
      continue;
    }
    const label = typeof raw.label === "string" ? raw.label.trim() : "";
    if (!label) {
      healed += 1;
      continue;
    }
    if (seenLabels.has(label.toLowerCase())) {
      healed += 1;
      continue;
    }
    let id = typeof raw.id === "string" && raw.id.trim() ? raw.id.trim() : `i${i + 1}`;
    if (seenIds.has(id)) {
      let suffix = 2;
      while (seenIds.has(`${id}_${suffix}`)) suffix += 1;
      id = `${id}_${suffix}`;
      healed += 1;
    }
    seenIds.add(id);
    seenLabels.add(label.toLowerCase());
    items.push({ id, label });
  }

  if (items.length < 2) {
    return { quiz: null, healed: healed + 1 };
  }

  const validIds = new Set(items.map((it) => it.id));
  const rawOrder = Array.isArray(q.correctOrder) ? q.correctOrder.map((x) => String(x).trim()) : [];
  const cleanOrder: string[] = [];
  const usedInOrder = new Set<string>();

  for (const id of rawOrder) {
    if (validIds.has(id) && !usedInOrder.has(id)) {
      usedInOrder.add(id);
      cleanOrder.push(id);
    } else {
      healed += 1;
    }
  }
  for (const item of items) {
    if (!usedInOrder.has(item.id)) {
      usedInOrder.add(item.id);
      cleanOrder.push(item.id);
      healed += 1;
    }
  }

  return {
    quiz: {
      id: (q.id || "q").trim(),
      moduleId,
      type: "sequence_order",
      prompt,
      items,
      correctOrder: cleanOrder,
      explanation: typeof q.explanation === "string" ? q.explanation.trim() : "",
    },
    healed,
  };
}

/**
 * Fast, zero-LLM deterministic sanitizer & auto-healer for generated or merged LessonPlans.
 * Idempotent: running twice on the same payload yields `healedIssuesCount === 0` on the second run.
 */
export function validateAndHealLesson(lesson: LessonPlan): LessonValidationResult {
  let healedIssuesCount = 0;

  const healedModules: LessonModule[] = (lesson.modules ?? []).map((mod) => {
    const visual = mod.visual;
    // Already cleanly omitted (e.g., broken visual stripped by normalizeGeminiLesson) — keep module text intact.
    if (visual === undefined) {
      return mod;
    }
    if (!visual || typeof visual !== "object") {
      healedIssuesCount += 1;
      return { ...mod, visual: undefined };
    }

    if (visual.type === "step_flow") {
      const res = healStepFlow(visual, mod);
      healedIssuesCount += res.healed;
      return { ...mod, visual: res.visual };
    }
    if (visual.type === "interactive_diagram") {
      const res = healInteractiveDiagram(visual, mod);
      healedIssuesCount += res.healed;
      return { ...mod, visual: res.visual };
    }
    if (visual.type === "compare_matrix") {
      const res = healCompareMatrix(visual, mod);
      healedIssuesCount += res.healed;
      return { ...mod, visual: res.visual };
    }
    if (visual.type === "text_summary") {
      return mod;
    }

    healedIssuesCount += 1;
    return { ...mod, visual: undefined };
  });

  const validModuleIds = new Set(healedModules.map((m) => m.id));
  const fallbackModuleId = healedModules[0]?.id ?? "m1";

  const healedQuizzes: QuizQuestion[] = [];
  for (const rawQuiz of lesson.quizzes ?? []) {
    if (!rawQuiz || typeof rawQuiz !== "object") {
      healedIssuesCount += 1;
      continue;
    }
    let moduleId = rawQuiz.moduleId;
    if (!validModuleIds.has(moduleId)) {
      moduleId = fallbackModuleId;
      healedIssuesCount += 1;
    }

    if (rawQuiz.type === "multiple_choice") {
      const res = healMultipleChoice(rawQuiz, moduleId);
      healedIssuesCount += res.healed;
      if (res.quiz) healedQuizzes.push(res.quiz);
    } else if (rawQuiz.type === "sequence_order") {
      const res = healSequenceOrder(rawQuiz, moduleId);
      healedIssuesCount += res.healed;
      if (res.quiz) healedQuizzes.push(res.quiz);
    } else {
      healedIssuesCount += 1;
    }
  }

  return {
    lesson: {
      ...lesson,
      modules: healedModules,
      quizzes: healedQuizzes,
    },
    healedIssuesCount,
  };
}
