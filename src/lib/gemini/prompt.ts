import type {
  BatchInfo,
  BatchPreviousContext,
  LanguagePreference,
  LearningMode,
} from "@/types/lesson";

export interface OutlinePromptContext {
  globalTitle?: string;
  courseOutline?: string;
  topicFocus?: string;
  allBatchTopics?: string[];
}

function resolveLanguageRule(
  lang: LanguagePreference,
  previousContext?: BatchPreviousContext,
): { systemRule: string; userReminder: string } {
  if (lang === "th_en") {
    return {
      systemRule: `CRITICAL LANGUAGE RULE (STRICTLY MANDATORY FOR EVERY FIELD ON EVERY BATCH):
- Write ALL prose explanations in clear, natural Thai (ภาษาไทย), while keeping English technical terms, acronyms, CLI commands, code identifiers, and formulas in English (e.g., "CPU Scheduling", "Context Switch", \`htop\`, \`nice\`, "PCB").
- Even if the lecture slides are written entirely in English, you MUST explain everything in Thai.
- This applies to EVERY SINGLE FIELD in the JSON: lessonTitle, overview, module title, coreContent.summary, coreContent.keyPoints[], extraContent.gapIdentified, extraContent.explanation, extraContent.analogy, detailedExplanation[], workedExample (title, scenario, steps[], result), commonPitfalls[] (mistake, explanation), sideQuest (triggerLabel, title, explanation, takeaway), visual (title, subtitle, layerLabels, node role, step title/description, compareMatrix values/tradeoffNote, interactiveDiagram summary/detail), and quizzes (prompt, options, explanations).
- NEVER revert to English-only sentences on later batches.`,
      userReminder:
        "MANDATORY LANGUAGE: Write ALL explanations, overview, coreContent (summary & keyPoints), extraContent (gapIdentified, explanation, analogy), detailedExplanation, workedExample (title, scenario, steps, result), commonPitfalls (mistake, explanation), sideQuest, visual descriptions, and quizzes in clear natural Thai (ภาษาไทย) with English technical terms — NEVER revert to English sentences.",
    };
  }

  const locked = previousContext?.detectedLanguage?.trim();
  if (locked && locked.toLowerCase() !== "unknown") {
    return {
      systemRule: `CRITICAL LANGUAGE RULE (STRICTLY MANDATORY FOR EVERY FIELD ON EVERY BATCH):
- Batch 1 established the lesson language as "${locked}".
- You MUST keep ALL prose in "${locked}" across EVERY field (overview, module titles, coreContent, extraContent, gapIdentified, analogy, detailedExplanation, workedExample, commonPitfalls, sideQuest, visual descriptions, and quizzes) so the entire merged lesson has one consistent language. Keep technical terms in English when appropriate.`,
      userReminder: `MANDATORY LANGUAGE: Match Batch 1's language ("${locked}") across EVERY field (including coreContent, detailedExplanation, workedExample, and commonPitfalls) in your JSON response.`,
    };
  }

  return {
    systemRule: `LANGUAGE RULE:
- Match the primary language of the slides consistently across EVERY field (lessonTitle, overview, coreContent, extraContent, gapIdentified, analogy, detailedExplanation, workedExample, commonPitfalls, sideQuest, visual descriptions, and quizzes).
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
  outlineContext?: OutlinePromptContext,
): string {
  const isMultiBatch = Boolean(batchInfo && batchInfo.totalBatches > 1);
  const batchSlideCount = batchInfo ? batchInfo.pageEnd - batchInfo.pageStart + 1 : 0;
  const isFastStartBatch = Boolean(
    isMultiBatch && batchInfo?.batchIndex === 1 && batchSlideCount <= 4,
  );
  const targetModuleRange = isFastStartBatch ? "1–2" : "2–3";

  const modeText =
    mode === "exam_focus"
      ? `DEPTH MODE: Exam Focus (Fast & High-Yield).
- Keep coreContent and extraContent crisp, concise, and exam-oriented. Fill only essential conceptual gaps needed to answer exam questions.
- **GAP-TO-DEEP-DIVE COHERENCE (STRICT):** State a specific conceptual gap/question the slide skipped in extraContent.gapIdentified. The VERY FIRST PARAGRAPH of extraContent.explanation (and detailedExplanation[0] if included) MUST directly and thoroughly answer that exact gap/question WITHOUT repeating definitions or examples already covered in coreContent.
- detailedExplanation, workedExample, and commonPitfalls are OPTIONAL in exam_focus: omit them unless a single quick worked calculation or major exam trap is essential, and keep them very brief if included.
- Only add a sideQuest for genuinely difficult prerequisites.
- Output **${targetModuleRange} focused modules** for this batch (2–3 focused modules for a ~6-slide batch so distinct concepts stay clear and aren't over-compressed; fold title/agenda slides into the first substantive module).`
      : `DEPTH MODE: Deep Mastery (Thorough University-Tutor Mode).
- Act like a patient, expert university lecturer teaching directly to a student who has NOT seen the slides.
- **CORE CONTENT ("จากสไลด์ / Core") — FULL SLIDE TEACHING (NO META-SUMMARIES!):**
  - STRICTLY FORBIDDEN: Never write shallow Table-of-Contents or meta-summary bullets such as "แนะนำหลักการ...", "เรียนรู้กลุ่มอัลกอริทึม...", "สไลด์นี้กล่าวถึง...", "อธิบายเรื่อง...", or "ครอบคลุมหัวข้อ...".
  - Instead, directly TEACH every concrete fact, definition, formula, condition, threshold, CLI command/tool (e.g., \`htop\`, \`nice\`, \`renice\`, flags, options), table value, and mechanism that appears on the slides!
  - coreContent.summary: Write 2–3 clear sentences teaching the core concept directly (not describing what the slide is about).
  - coreContent.keyPoints: Provide **4–6 rich teaching points** per module. Format EVERY point strictly as **\`**หัวข้อ/คีย์เวิร์ด:** คำอธิบายแบบละเอียด 2–3 ประโยค\`** (in the target language), unpacking exact rules, thresholds, commands, and mechanisms from the slides so the Core card matches the visual depth of Deep Dive without duplicating Deep Dive's analogies/behind-the-scenes focus.
- **DEEP DIVE, WORKED EXAMPLE & COMMON PITFALLS — ALL STRICTLY REQUIRED FOR EVERY MODULE:**
  1. **GAP-TO-DEEP-DIVE COHERENCE (CRITICAL!):**
     - extraContent.gapIdentified: Identify ONE specific conceptual question, missing logical link, or unstated *why/how* mechanism that the slide skipped over.
     - detailedExplanation (REQUIRED, 2–4 well-structured teaching paragraphs): **Paragraph 1 (\`detailedExplanation[0]\`) MUST directly, explicitly, and thoroughly answer the exact question/gap stated in \`extraContent.gapIdentified\`!** Do NOT drift to an unrelated subtopic, and **STRICTLY DO NOT repeat definitions, bullet points, CLI flags, or examples already taught in \`coreContent\`** (assume the student just read Core on the left and wants the missing mechanism promised by \`gapIdentified\`). Use subsequent paragraphs (\`detailedExplanation[1..3]\`) to expand on causal mechanisms, system trade-offs, and mental models. Also keep \`extraContent.explanation\` aligned with Paragraph 1 plus a vivid real-world \`extraContent.analogy\`.
  2. workedExample (REQUIRED): Provide a concrete, step-by-step walkthrough (tracing an algorithm/protocol, calculating Gantt charts & waiting/turnaround times, solving a formula, or stepping through real commands/code).
     - **CRITICAL ACCURACY RULE FOR workedExample:** Compute and double-check EVERY arithmetic step, time interval, formula, and state trace completely *before* writing each step. NEVER write mid-sentence self-corrections, second-guessing, or thinking-out-loud (for example, NEVER write "(หรือถ้ามอง... สรุป...)", "ขอแก้เป็น...", or "จริงๆ แล้วต้องเป็น..."). Every step in steps[] must read like a clean, verified textbook solution (3–6 steps) leading unambiguously to result.
  3. commonPitfalls (REQUIRED — DO NOT SKIP! At least 1–2 items for EVERY single module, up to 3): Identify frequent exam traps, edge cases, or misconceptions students make on this exact module, with crystal-clear corrections.
- Also include a helpful sideQuest for foundational prerequisites whenever a concept builds on prior knowledge.
- **MODULE GRANULARITY (2–3 FOCUSED MODULES PER ~6-SLIDE BATCH):** Output **${targetModuleRange} focused, well-structured modules** for this batch so granular concepts, algorithms, commands, and mechanisms aren't over-compressed into one overly broad module (typically 2–3 focused modules for a 4–7 slide batch, or 1–2 for a 2–4 slide fast-start batch; fold pure cover/agenda/divider slides into the adjacent substantive module). Keep every module crisp, concrete, and free of repetitive filler.`;

  const { systemRule } = resolveLanguageRule(lang, previousContext);

  const effectiveTopicFocus = outlineContext?.topicFocus ?? batchInfo?.topicFocus;
  const globalOutlineGuidance =
    outlineContext?.courseOutline || effectiveTopicFocus || outlineContext?.globalTitle
      ? `\nGLOBAL COURSE OUTLINE & SEMANTIC BATCH FOCUS:
${outlineContext?.globalTitle ? `- Global Deck Title: "${outlineContext.globalTitle}"${!previousContext ? " (use or refine this as lessonTitle for deck-wide consistency)." : "."}` : ""}
${outlineContext?.courseOutline ? `- Full Deck Outline (keep terminology, notation, variable names, and narrative arc strictly consistent with this): ${outlineContext.courseOutline}` : ""}
${effectiveTopicFocus ? `- THIS BATCH'S TOPIC FOCUS: ${effectiveTopicFocus}` : ""}
${
  outlineContext?.allBatchTopics && outlineContext.allBatchTopics.length > 1
    ? `- Sibling Batches Map (stay focused on YOUR batch's slides/topic and avoid duplicating topics assigned to other batches):\n${outlineContext.allBatchTopics.map((t) => `  * ${t}`).join("\n")}`
    : ""
}`
      : "";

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

  return `You are Lectra, an expert AI tutor. You receive lecture slides (in order) using Smart Vision Routing: visual/diagram slides include both extracted text and a rendered slide image, while pure text/code slides provide their full extracted text without an image. Turn them into an interactive micro-lesson plan.

METHOD - Anchored Expansion & Gap Analysis:
1. Read the full extracted text on every slide for exact headings, definitions, commands, code, numbers, and bullets; for slides with an attached image, also inspect the image visually for diagrams, charts, trees, tables, layouts, and mathematical formulas.
2. Organize this batch into **${targetModuleRange} focused modules** (2–3 focused modules for a ~6-slide batch so granular concepts aren't over-compressed; fold pure cover/agenda slides into the adjacent substantive module). Anchor each module to all real slide page numbers it covers in sourceSlides.
3. Clearly separate slide-anchored content from added teaching:
   - coreContent ("จากสไลด์ / Core"): Unpack and teach what is actually on the slides thoroughly.
   - extraContent ("สอนเสริม / Deep Dive") + detailedExplanation + workedExample + commonPitfalls: Fill missing prerequisites, explain why things work under the hood, walk through concrete examples, and warn about exam traps. The VERY FIRST paragraph of Deep Dive (detailedExplanation[0] in deep_mastery, or extraContent.explanation in exam_focus) MUST directly and thoroughly answer the exact question/gap stated in extraContent.gapIdentified without repeating definitions or examples already covered in coreContent. Never present your additions as if they were literally printed on the slides.
4. For hard concepts add a sideQuest: a short foundational mini-explanation with triggerLabel like "ยังไม่เก็ต? ปูพื้นฐานเรื่อง ... ตรงนี้".
5. For each module choose the visual template that fits best and fill ONLY the matching payload field:
   - step_flow (stepFlow): a process/pipeline/protocol. Every step.activeNodeId and targetNodeId must be a node id. Use packetLabel for what moves. Use crisp, distinct node labels (e.g., "CPU", "I/O", "Process P0", "Process P1", "Dispatcher"). For EVERY node, pick the most visually intuitive \`icon\` key from the schema enum (e.g., "cpu" for CPU/Execution, "hard-drive" for I/O Wait/Disk, "memory-stick" for RAM/Cache, "list-ordered" for Ready Queue/Buffer, "arrow-left-right" for Dispatcher/Context Switch, "terminal" for Process/Thread, "laptop" for Client/Browser, "router" for Router/Network, "server" for Server, "database" for Database, "lock" for Auth/Security, "brain" for AI Model).
   - compare_matrix (compareMatrix): two things compared across 3-6 dimensions, or before/after.
   - interactive_diagram (interactiveDiagram): a layered system/concept map. Assign each node to layer top/middle/bottom; connectsTo must reference valid node ids with short, crisp relationLabels (1–3 words). Optionally provide domain-accurate layerLabels (top/middle/bottom) ONLY if the tiers represent distinct named layers: each label MUST be a short 2–4 word noun phrase (strictly under 30 characters, e.g., "Aging Layer", "Ready Queue", "CPU Core"). STRICTLY FORBIDDEN inside layerLabels: sentences, explanations, colons (:), parentheses (), dashes, or descriptions — omit layerLabels if unsure.
   Mix templates across modules when appropriate.
6. Create ${quizCount} quizzes tied to modules via moduleId. They must test conceptual understanding, not rote memorization. Include both:
   - multiple_choice: 3-4 options, exactly one correct (correctOptionId); EVERY option has an explanation of why it is right or wrong.
   - sequence_order: 3-6 items with ids, correctOrder listing item ids in the right order, an explanation; prompt like "เรียงลำดับการทำงานให้ถูกต้อง".
   Leave unused quiz fields out.

FORMATTING RULES:
- In summary, keyPoints, explanation, detailedExplanation, workedExample, commonPitfalls, analogy, and sideQuest text you may use Markdown: **bold**, \`inline code\`, and "- " bullet lists.
- In coreContent.keyPoints[], detailedExplanation[], workedExample.steps[], and commonPitfalls[], write clean item text WITHOUT leading bullet markers (no "-", "•", or "*" prefix) and WITHOUT leading "Step 1:" numbering in workedExample.steps[] (the UI renders Step 1, Step 2 badges automatically).
- Do NOT wrap variables or formulas in raw LaTeX dollar signs ($P_1$, $$...$$) or LaTeX backslash commands (\\rightarrow, \\times). Write clean readable plain or Unicode notation instead (e.g., P₀, P₁, P0, P1, →, ×, ≤, ≥) or wrap code/identifiers in backticks.

${modeText}

${systemRule}${globalOutlineGuidance}${batchGuidance}

Output ONLY JSON matching the provided schema. Module ids must be unique within this response (m1, m2, ...).`;
}

export function buildUserPrompt(
  pages: number[],
  lang: LanguagePreference,
  batchInfo?: BatchInfo,
  previousContext?: BatchPreviousContext,
  outlineContext?: OutlinePromptContext,
): string {
  const batchPrefix =
    batchInfo && batchInfo.totalBatches > 1
      ? `Batch ${batchInfo.batchIndex} of ${batchInfo.totalBatches} (slides ${batchInfo.pageStart}–${batchInfo.pageEnd}). `
      : "";
  const topicNote =
    outlineContext?.topicFocus || batchInfo?.topicFocus
      ? `Topic focus for this batch: ${outlineContext?.topicFocus ?? batchInfo?.topicFocus}.\n`
      : "";
  const { userReminder } = resolveLanguageRule(lang, previousContext);
  return `${batchPrefix}These are lecture slides for exact original page numbers: ${pages.join(", ")} (in that order). Generate the lesson plan and preserve these exact page numbers in sourceSlides.\n${topicNote}${userReminder}`;
}
