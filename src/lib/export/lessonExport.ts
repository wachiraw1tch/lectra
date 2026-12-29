import type { LessonPlan } from "@/types/lesson";

function cleanText(raw: string): string {
  return raw.replace(/\r\n?/g, "\n").trim();
}

function stripLeadingBullet(text: string): string {
  return text.replace(/^\s*(?:[-•*–—]\s+)+/, "").trim();
}

export function slugifyFilename(title: string, fallback = "lectra-lesson"): string {
  const cleaned = title
    .normalize("NFC")
    .replace(/[^\p{L}\p{M}\p{N}\s_-]+/gu, "")
    .trim()
    .replace(/\s+/g, "-")
    .slice(0, 64);
  return cleaned || fallback;
}

function slugifyAnkiTag(text: string): string {
  const cleaned = text
    .normalize("NFC")
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 32);
  return cleaned || "module";
}

/** RFC-4180 compliant CSV cell escaping (handles Thai text, commas, quotes, and newlines). */
export function escapeCsvCell(value: string): string {
  const normalized = value.replace(/\r\n?/g, "\n");
  const escaped = normalized.replace(/"/g, '""');
  return `"${escaped}"`;
}

/**
 * Generates a cleanly formatted Notion / Obsidian Markdown study sheet covering all modules
 * (Core, Deep Dive, Worked Example, Common Pitfalls, Side-Quest) and Active Recall Quiz Q&A.
 */
export function buildLessonMarkdown(lesson: LessonPlan): string {
  const lines: string[] = [];
  const modeLabel = lesson.mode === "deep_mastery" ? "Deep Mastery" : "Exam Focus";

  lines.push(`# ${cleanText(lesson.lessonTitle)}`);
  lines.push("");
  lines.push(
    `> **Mode:** ${modeLabel} · **Modules:** ${lesson.modules.length} · **Quizzes:** ${lesson.quizzes.length} · **Exported from Lectra**`,
  );
  lines.push("");

  if (lesson.overview?.trim()) {
    lines.push("## ภาพรวมบทเรียน / Overview");
    lines.push("");
    lines.push(cleanText(lesson.overview));
    lines.push("");
  }

  lesson.modules.forEach((mod, idx) => {
    const slidesNote =
      mod.sourceSlides.length > 0
        ? mod.sourceSlides.length === 1
          ? `Slide ${mod.sourceSlides[0]}`
          : `Slides ${mod.sourceSlides[0]}–${mod.sourceSlides[mod.sourceSlides.length - 1]}`
        : "";
    lines.push(`---`);
    lines.push("");
    lines.push(`## Module ${idx + 1}: ${cleanText(mod.title)}`);
    if (slidesNote || mod.estimatedMinutes) {
      lines.push(
        `*${[slidesNote, mod.estimatedMinutes ? `~${mod.estimatedMinutes} min` : ""].filter(Boolean).join(" · ")}*`,
      );
    }
    lines.push("");

    // Core
    lines.push("### จากสไลด์ / Core");
    lines.push("");
    if (mod.coreContent.summary?.trim()) {
      lines.push(cleanText(mod.coreContent.summary));
      lines.push("");
    }
    for (const pt of mod.coreContent.keyPoints ?? []) {
      const cleaned = stripLeadingBullet(pt);
      if (cleaned) lines.push(`- ${cleaned}`);
    }
    lines.push("");

    // Deep Dive
    lines.push("### สอนเสริม / Deep Dive");
    lines.push("");
    if (mod.extraContent.gapIdentified?.trim()) {
      lines.push(`> **Gap bridged:** ${stripLeadingBullet(mod.extraContent.gapIdentified)}`);
      lines.push("");
    }
    const detailed = (mod.detailedExplanation ?? []).map(cleanText).filter(Boolean);
    if (detailed.length > 0) {
      for (const para of detailed) {
        lines.push(para);
        lines.push("");
      }
    } else if (mod.extraContent.explanation?.trim()) {
      lines.push(cleanText(mod.extraContent.explanation));
      lines.push("");
    }
    if (mod.extraContent.analogy?.trim()) {
      lines.push(`> **ภาพเปรียบเทียบ / Analogy:** ${stripLeadingBullet(mod.extraContent.analogy)}`);
      lines.push("");
    }

    // Worked Example
    if (mod.workedExample) {
      lines.push(
        `### ตัวอย่างพาทำทีละขั้น / Worked Example${
          mod.workedExample.title ? `: ${cleanText(mod.workedExample.title)}` : ""
        }`,
      );
      lines.push("");
      if (mod.workedExample.scenario?.trim()) {
        lines.push(`**โจทย์ / Scenario:** ${stripLeadingBullet(mod.workedExample.scenario)}`);
        lines.push("");
      }
      mod.workedExample.steps.forEach((st, stepIdx) => {
        const cleaned = stripLeadingBullet(st);
        if (cleaned) lines.push(`${stepIdx + 1}. ${cleaned}`);
      });
      lines.push("");
      if (mod.workedExample.result?.trim()) {
        lines.push(`> **สรุปคำตอบ / Result:** ${stripLeadingBullet(mod.workedExample.result)}`);
        lines.push("");
      }
    }

    // Common Pitfalls
    if (mod.commonPitfalls && mod.commonPitfalls.length > 0) {
      lines.push("### จุดที่คนชอบพลาด / Common Pitfalls");
      lines.push("");
      for (const pitfall of mod.commonPitfalls) {
        lines.push(`- **มักเข้าใจผิด:** ${stripLeadingBullet(pitfall.mistake)}`);
        lines.push(`  - **ที่ถูกต้อง:** ${stripLeadingBullet(pitfall.explanation)}`);
      }
      lines.push("");
    }

    // Side-Quest
    if (mod.sideQuest?.explanation?.trim()) {
      lines.push(
        `### ปูพื้นฐานเพิ่มเติม / Prerequisite${
          mod.sideQuest.title ? `: ${cleanText(mod.sideQuest.title)}` : ""
        }`,
      );
      lines.push("");
      lines.push(cleanText(mod.sideQuest.explanation));
      if (mod.sideQuest.takeaway?.trim()) {
        lines.push("");
        lines.push(`> **สรุปสั้นๆ:** ${cleanText(mod.sideQuest.takeaway)}`);
      }
      lines.push("");
    }
  });

  // Active Recall Quiz Q&A
  if (lesson.quizzes.length > 0) {
    lines.push("---");
    lines.push("");
    lines.push("## Active Recall Quiz (Q&A)");
    lines.push("");

    lesson.quizzes.forEach((q, idx) => {
      lines.push(`### Q${idx + 1}. ${cleanText(q.prompt)}`);
      lines.push("");

      if (q.type === "multiple_choice") {
        q.options.forEach((opt, optIdx) => {
          const letter = String.fromCharCode(65 + optIdx);
          lines.push(`- **${letter}.** ${cleanText(opt.text)}`);
        });
        lines.push("");
        const correctIdx = q.options.findIndex((o) => o.id === q.correctOptionId);
        const correctOpt = q.options[correctIdx];
        const correctLetter = correctIdx >= 0 ? String.fromCharCode(65 + correctIdx) : "";
        lines.push("<details>");
        lines.push("<summary>เฉลย / Show Answer</summary>");
        lines.push("");
        if (correctOpt) {
          lines.push(`**Answer:** ${correctLetter}. ${cleanText(correctOpt.text)}`);
          if (correctOpt.explanation) {
            lines.push("");
            lines.push(cleanText(correctOpt.explanation));
          }
        }
        lines.push("");
        lines.push("</details>");
        lines.push("");
      } else {
        lines.push("*เรียงลำดับให้ถูกต้อง:*");
        lines.push("");
        q.items.forEach((it) => {
          lines.push(`- ${cleanText(it.label)}`);
        });
        lines.push("");
        lines.push("<details>");
        lines.push("<summary>เฉลย / Show Answer</summary>");
        lines.push("");
        q.correctOrder.forEach((id, orderIdx) => {
          const item = q.items.find((it) => it.id === id);
          if (item) lines.push(`${orderIdx + 1}. ${cleanText(item.label)}`);
        });
        if (q.explanation?.trim()) {
          lines.push("");
          lines.push(cleanText(q.explanation));
        }
        lines.push("");
        lines.push("</details>");
        lines.push("");
      }
    });
  }

  return lines.join("\n").trimEnd() + "\n";
}

/**
 * Generates a UTF-8 BOM RFC-4180 CSV (`Front,Back,Tags`) for Anki import from
 * Active Recall Quiz questions and Common Pitfalls.
 */
export function buildAnkiCsv(lesson: LessonPlan): string {
  const rows: string[] = ["Front,Back,Tags"];
  const moduleById = new Map(lesson.modules.map((m) => [m.id, m]));
  const deckTag = slugifyAnkiTag(lesson.lessonTitle);

  for (const q of lesson.quizzes) {
    const mod = moduleById.get(q.moduleId);
    const modTag = mod ? slugifyAnkiTag(mod.title) : "general";

    if (q.type === "multiple_choice") {
      const optionsBlock = q.options
        .map((o, i) => `${String.fromCharCode(65 + i)}) ${cleanText(o.text)}`)
        .join("\n");
      const front = `${cleanText(q.prompt)}\n\n${optionsBlock}`;

      const correctIdx = q.options.findIndex((o) => o.id === q.correctOptionId);
      const correctOpt = q.options[correctIdx];
      const letter = correctIdx >= 0 ? String.fromCharCode(65 + correctIdx) : "";
      const backParts = [
        correctOpt ? `Answer: ${letter}) ${cleanText(correctOpt.text)}` : "",
        correctOpt?.explanation ? cleanText(correctOpt.explanation) : "",
      ].filter(Boolean);
      const back = backParts.join("\n\n");
      const tags = `lectra quiz ${deckTag} ${modTag}`;

      rows.push([escapeCsvCell(front), escapeCsvCell(back), escapeCsvCell(tags)].join(","));
    } else {
      const rotatedItems =
        q.items.length > 1 ? [...q.items.slice(1), q.items[0]] : q.items;
      const itemsBlock = rotatedItems.map((it) => `• ${cleanText(it.label)}`).join("\n");
      const front = `${cleanText(q.prompt)}\n\nItems to order:\n${itemsBlock}`;

      const orderedBlock = q.correctOrder
        .map((id, i) => {
          const item = q.items.find((it) => it.id === id);
          return item ? `${i + 1}. ${cleanText(item.label)}` : "";
        })
        .filter(Boolean)
        .join("\n");
      const back = [orderedBlock, q.explanation ? cleanText(q.explanation) : ""]
        .filter(Boolean)
        .join("\n\n");
      const tags = `lectra quiz sequence ${deckTag} ${modTag}`;

      rows.push([escapeCsvCell(front), escapeCsvCell(back), escapeCsvCell(tags)].join(","));
    }
  }

  for (const mod of lesson.modules) {
    if (!mod.commonPitfalls?.length) continue;
    const modTag = slugifyAnkiTag(mod.title);
    for (const pitfall of mod.commonPitfalls) {
      const front = `[จุดที่คนชอบพลาด / Common Pitfall]\n"${stripLeadingBullet(pitfall.mistake)}"\n\nความเข้าใจนี้ผิดตรงไหน และที่ถูกต้องคืออะไร?`;
      const back = `มักเข้าใจผิด: ${stripLeadingBullet(pitfall.mistake)}\n\nที่ถูกต้อง: ${stripLeadingBullet(pitfall.explanation)}`;
      const tags = `lectra pitfall ${deckTag} ${modTag}`;

      rows.push([escapeCsvCell(front), escapeCsvCell(back), escapeCsvCell(tags)].join(","));
    }
  }

  // Prepend UTF-8 BOM (\uFEFF) so Anki / Excel / Windows open Thai text cleanly without mojibake.
  return `\uFEFF${rows.join("\r\n")}\r\n`;
}

function triggerBlobDownload(filename: string, content: string, mimeType: string): void {
  if (typeof window === "undefined") return;
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function exportLessonAsMarkdown(lesson: LessonPlan): void {
  const md = buildLessonMarkdown(lesson);
  const filename = `${slugifyFilename(lesson.lessonTitle)}.md`;
  triggerBlobDownload(filename, md, "text/markdown;charset=utf-8");
}

export function exportLessonAsAnkiCsv(lesson: LessonPlan): void {
  const csv = buildAnkiCsv(lesson);
  const filename = `${slugifyFilename(lesson.lessonTitle)}-anki.csv`;
  triggerBlobDownload(filename, csv, "text/csv;charset=utf-8");
}
