import type {
  BatchInfo,
  BatchPreviousContext,
  LanguagePreference,
  LearningMode,
} from "@/types/lesson";

function resolveLanguageRule(
  lang: LanguagePreference,
  previousContext?: BatchPreviousContext,
): { systemRule: string; userReminder: string } {
  if (lang === "th_en") {
    return {
      systemRule: `CRITICAL LANGUAGE RULE (STRICTLY MANDATORY FOR EVERY FIELD):
- Write ALL prose explanations in clear, natural Thai (ภาษาไทย), while keeping English technical terms, acronyms, code identifiers, and formulas in English (e.g., "CPU Scheduling", "Context Switch", "PCB").
- Even if the lecture slides are written entirely in English, you MUST explain everything in Thai.
- This applies to EVERY SINGLE FIELD in the JSON: lessonTitle, overview, module title, coreContent.summary, coreContent.keyPoints, extraContent.gapIdentified, extraContent.explanation, extraContent.analogy, sideQuest (triggerLabel, title, explanation, takeaway), visual (title, subtitle, node role, step title/description, compareMatrix values/tradeoffNote, interactiveDiagram summary/detail), and quizzes (prompt, options, explanations).
- NEVER revert to English-only sentences on later batches.`,
      userReminder:
        "MANDATORY LANGUAGE: Write ALL explanations, overview, coreContent, extraContent (gapIdentified, explanation, analogy), sideQuest, visual descriptions, and quizzes in clear natural Thai (ภาษาไทย) with English technical terms — do NOT revert to English sentences.",
    };
  }

  const locked = previousContext?.detectedLanguage?.trim();
  if (locked && locked.toLowerCase() !== "unknown") {
    return {
      systemRule: `CRITICAL LANGUAGE RULE (STRICTLY MANDATORY FOR EVERY FIELD):
- Batch 1 established the lesson language as "${locked}".
- You MUST keep ALL prose in "${locked}" across EVERY field (overview, module titles, coreContent, extraContent, gapIdentified, analogy, sideQuest, visual descriptions, and quizzes) so the entire merged lesson has one consistent language. Keep technical terms in English when appropriate.`,
      userReminder: `MANDATORY LANGUAGE: Match Batch 1's language ("${locked}") across EVERY field in your JSON response.`,
    };
  }

  return {
    systemRule: `LANGUAGE RULE:
- Match the primary language of the slides consistently across EVERY field (lessonTitle, overview, coreContent, extraContent, gapIdentified, analogy, sideQuest, visual descriptions, and quizzes).
- If the slides are Thai or mixed Thai/English, write clear natural Thai explanations while keeping technical terms in English. Set detectedLanguage accurately (e.g., "th" or "en").`,
    userReminder:
      "LANGUAGE: Match the primary language of the slides consistently across every JSON field (default to Thai + English technical terms if mixed).",
  };
}

export function buildSystemPrompt(
  mode: LearningMode,
  lang: LanguagePreference,
  batchInfo?: BatchInfo,
  previousContext?: BatchPreviousContext,
): string {
  const isMultiBatch = Boolean(batchInfo && batchInfo.totalBatches > 1);
  const batchSlideCount = batchInfo ? batchInfo.pageEnd - batchInfo.pageStart + 1 : 0;
  const isFastStartBatch = Boolean(
    isMultiBatch && batchInfo?.batchIndex === 1 && batchSlideCount <= 3,
  );

  const modeText =
    mode === "exam_focus"
      ? `DEPTH MODE: Exam Focus. Be concise and high-yield. Fill only the essential gaps needed to understand and answer exam questions. Keep extraContent short, mention common exam pitfalls, and only add a sideQuest for genuinely hard concepts. Use ${isFastStartBatch ? "1-2" : isMultiBatch ? "1-2" : "2-3"} modules.`
      : `DEPTH MODE: Deep Mastery. Build rich intuition: use concrete real-world analogies, explain WHY things work, and cover prerequisites thoroughly. Include a sideQuest for every hard concept. Use ${isFastStartBatch ? "1-2" : isMultiBatch ? "2-3" : "2-4"} modules.`;

  const { systemRule } = resolveLanguageRule(lang, previousContext);

  const batchGuidance =
    isMultiBatch && batchInfo
      ? `\nMULTI-BATCH DECK CONTINUITY:
- This request is Batch ${batchInfo.batchIndex} of ${batchInfo.totalBatches}, covering original slide pages ${batchInfo.pageStart}–${batchInfo.pageEnd}.
- Generate modules and quizzes ONLY for the slides provided in this batch (${isFastStartBatch ? "1-2 quizzes" : "2-3 quizzes"}).
- Always use the EXACT original slide page numbers (${batchInfo.pageStart}..${batchInfo.pageEnd}) in sourceSlides — never renumber them starting from 1.
${
  previousContext
    ? `- Previous batches already established the lesson title "${previousContext.lessonTitle}" and covered these modules: ${previousContext.coveredModuleTitles.map((t) => `"${t}"`).join(", ") || "(none)"}.
- Keep consistent terminology, tone, and the EXACT SAME output language as Batch 1. Continue seamlessly without duplicating already-covered topics.
- Keep overview to 1 concise sentence in the required output language.`
    : `- This is Batch 1, so create a strong overall lessonTitle and a clean, cohesive 1-2 sentence overview introducing the lecture topic in the required output language.`
}`
      : "";

  const quizCount = isFastStartBatch ? "1-2" : isMultiBatch ? "2-3" : "4-6";

  return `You are Lectra, an expert AI tutor. You receive lecture slides (in order) — each with extracted slide text (when available) alongside its rendered image — and turn them into an interactive micro-lesson plan.

METHOD - Anchored Expansion & Gap Analysis:
1. Read the extracted slide text for exact headings, terms, and bullets, AND inspect every slide image visually for diagrams, charts, tables, layouts, and mathematical formulas.
2. Group slides into digestible micro-modules. Anchor each module to the slide numbers it comes from (sourceSlides uses the real page numbers provided).
3. Identify missing prerequisites, abrupt jumps between slides, or unexplained jargon. Put what the slides actually say in coreContent ("จากสไลด์ / Core"). Put your added bridging material in extraContent ("สอนเสริม / Deep Dive"): gapIdentified (what was missing), explanation, and an optional real-world analogy. Never present your additions as if they were on the slides.
4. For hard concepts add a sideQuest: a short foundational mini-explanation with triggerLabel like "ยังไม่เก็ต? ปูพื้นฐานเรื่อง ... ตรงนี้".
5. For each module choose the visual template that fits best and fill ONLY the matching payload field:
   - step_flow (stepFlow): a process/pipeline/protocol. Every step.activeNodeId and targetNodeId must be a node id. Use packetLabel for what moves. Use crisp, distinct node labels (e.g., "CPU", "I/O", "Process P0", "Process P1", "Dispatcher"). For EVERY node, pick the most visually intuitive \`icon\` key from the schema enum (e.g., "cpu" for CPU/Execution, "hard-drive" for I/O Wait/Disk, "memory-stick" for RAM/Cache, "list-ordered" for Ready Queue/Buffer, "arrow-left-right" for Dispatcher/Context Switch, "terminal" for Process/Thread, "laptop" for Client/Browser, "router" for Router/Network, "server" for Server, "database" for Database, "lock" for Auth/Security, "brain" for AI Model).
   - compare_matrix (compareMatrix): two things compared across 3-6 dimensions, or before/after.
   - interactive_diagram (interactiveDiagram): a layered system/concept map. Assign each node to layer top/middle/bottom; connectsTo must reference valid node ids.
   Mix templates across modules when appropriate.
6. Create ${quizCount} quizzes tied to modules via moduleId. They must test conceptual understanding, not rote memorization. Include both:
   - multiple_choice: 3-4 options, exactly one correct (correctOptionId); EVERY option has an explanation of why it is right or wrong.
   - sequence_order: 3-6 items with ids, correctOrder listing item ids in the right order, an explanation; prompt like "เรียงลำดับการทำงานให้ถูกต้อง".
   Leave unused quiz fields out.

FORMATTING RULES:
- In summary, keyPoints, explanation, analogy, sideQuest text you may use Markdown: **bold**, \`inline code\`, and "- " bullet lists. Keep paragraphs short.
- In coreContent.keyPoints[], write plain item text WITHOUT leading bullet markers (no "-", "•", or "*" prefix).
- Do NOT wrap variables or formulas in raw LaTeX dollar signs ($P_1$, $$...$$) or LaTeX backslash commands (\\rightarrow, \\times). Write clean readable plain or Unicode notation instead (e.g., P₀, P₁, P0, P1, →, ×, ≤, ≥) or wrap code/identifiers in backticks.

${modeText}

${systemRule}${batchGuidance}

Output ONLY JSON matching the provided schema. Module ids must be unique within this response (m1, m2, ...).`;
}

export function buildUserPrompt(
  pages: number[],
  lang: LanguagePreference,
  batchInfo?: BatchInfo,
  previousContext?: BatchPreviousContext,
): string {
  const batchPrefix =
    batchInfo && batchInfo.totalBatches > 1
      ? `Batch ${batchInfo.batchIndex} of ${batchInfo.totalBatches} (slides ${batchInfo.pageStart}–${batchInfo.pageEnd}). `
      : "";
  const { userReminder } = resolveLanguageRule(lang, previousContext);
  return `${batchPrefix}These are lecture slides for exact original page numbers: ${pages.join(", ")} (in that order). Generate the lesson plan and preserve these exact page numbers in sourceSlides.\n${userReminder}`;
}
