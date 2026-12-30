import { describe, expect, it } from "vitest";
import type { LessonPlan } from "@/types/lesson";
import {
  buildAnkiCsv,
  buildLessonMarkdown,
  escapeCsvCell,
  slugifyFilename,
} from "@/lib/export/lessonExport";

/** Minimal RFC-4180 CSV parser to verify column integrity with embedded commas, quotes & newlines. */
function parseRfc4180Csv(input: string): string[][] {
  const withoutBom = input.startsWith("\uFEFF") ? input.slice(1) : input;
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;

  for (let i = 0; i < withoutBom.length; i++) {
    const ch = withoutBom[i];
    if (inQuotes) {
      if (ch === '"') {
        if (withoutBom[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(field);
      field = "";
    } else if (ch === "\r" && withoutBom[i + 1] === "\n") {
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
      i += 1;
    } else if (ch === "\n") {
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else {
      field += ch;
    }
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}

const SAMPLE_THAI_LESSON: LessonPlan = {
  id: "export-test-1",
  lessonTitle: "เจาะลึก TCP & Synchronization: พื้นฐานสู่ระบบจริง",
  overview: "สรุปแนวคิดเรื่อง **TCP Handshake**, Race Condition และ Semaphore",
  detectedLanguage: "th",
  mode: "deep_mastery",
  modules: [
    {
      id: "m1",
      title: "Race Condition & Atomic Operations",
      sourceSlides: [1, 2, 3],
      estimatedMinutes: 6,
      coreContent: {
        summary: "การทำงานพร้อมกันบนตัวแปรร่วมโดยไม่มีล็อกทำให้เกิด **Race Condition**",
        keyPoints: [
          "- **Mutual Exclusion:** เข้า Critical Section ได้ทีละ 1 โปรเซส",
          "• **Progress:** ไม่มีใครค้างเมื่อ Critical Section ว่าง",
        ],
      },
      extraContent: {
        gapIdentified: "ทำไม `counter++` บรรทัดเดียวถึงแตกเป็นหลายคำสั่งเครื่อง?",
        explanation: "CPU แยกเป็น LOAD, ADD, STORE",
        analogy: "เหมือนพนักงาน 2 คนแก้ยอดสต็อกบนกระดาษแผ่นเดียวกัน",
      },
      detailedExplanation: [
        "ย่อหน้าแรกตอบคำถามว่าทำไม `counter++` จึงแตกออกเป็น LOAD, ADD และ STORE",
        "ย่อหน้าสองอธิบายผลของ Context Switch กลางคัน",
      ],
      workedExample: {
        title: "ไล่ค่า counter = 5",
        scenario: "P₀ และ P₁ รัน `counter++` พร้อมกัน",
        steps: ["P₀ โหลดค่า 5 และบวกเป็น 6", "P₁ โหลดค่า 5, บวกเป็น 6 และเซฟลง RAM"],
        result: "ค่าสุดท้ายจบที่ 6 แทนที่จะเป็น 7 (Lost Update)",
      },
      commonPitfalls: [
        {
          mistake: 'คิดว่าคำสั่ง "counter++" เป็น Atomic, ไม่ต้องใส่ Lock',
          explanation: "ไม่จริง!\r\nในระดับ Assembly มันแยกเป็น 3 ขั้นตอนคือ LOAD, ADD, และ STORE",
        },
      ],
      sideQuest: {
        triggerLabel: "ปูพื้นฐานเรื่อง Register",
        title: "Register vs Shared RAM",
        explanation: "Register แยกต่อโปรเซสใน PCB แต่ Shared RAM ใช้ร่วมกัน",
        takeaway: "Register = กระดาษทดส่วนตัว",
      },
      visual: {
        type: "text_summary",
        title: "Summary",
        subtitle: "",
        summary: "Summary",
        highlights: [],
      },
    },
  ],
  quizzes: [
    {
      id: "q1",
      moduleId: "m1",
      type: "multiple_choice",
      prompt: 'คำสั่ง "counter++" ในภาษา C, C++, และ Java แตกเป็นขั้นตอนใด?',
      options: [
        {
          id: "a",
          text: "LOAD, ADD, STORE (3 ขั้นตอน)",
          explanation: 'ถูกต้อง! คำสั่ง "Read-Modify-Write"\nสามารถถูก Context Switch แทรกได้',
        },
        {
          id: "b",
          text: "ทำจบใน 1 CPU Cycle เสมอ",
          explanation: "ผิด ไม่เป็น Atomic",
        },
      ],
      correctOptionId: "a",
    },
    {
      id: "q2",
      moduleId: "m1",
      type: "sequence_order",
      prompt: "เรียงลำดับขั้นตอนของ Producer (Buffer ขนาด N)",
      items: [
        { id: "i1", label: "wait(empty)" },
        { id: "i2", label: "wait(mutex)" },
        { id: "i3", label: "signal(mutex)" },
      ],
      correctOrder: ["i1", "i2", "i3"],
      explanation: "ต้องจองช่องว่างก่อนถือล็อก, เพื่อกัน Deadlock",
    },
  ],
};

describe("lessonExport", () => {
  it("builds a complete Notion/Obsidian Markdown study sheet with all sections", () => {
    const md = buildLessonMarkdown(SAMPLE_THAI_LESSON);

    expect(md).toContain("# เจาะลึก TCP & Synchronization: พื้นฐานสู่ระบบจริง");
    expect(md).toContain("> **Mode:** Deep Mastery · **Modules:** 1 · **Quizzes:** 2");
    expect(md).toContain("## ภาพรวมบทเรียน / Overview");
    expect(md).toContain("## Module 1: Race Condition & Atomic Operations");
    expect(md).toContain("*Slides 1–3 · ~6 min*");
    expect(md).toContain("### จากสไลด์ / Core");
    // Strips leading "- " / "• " so Markdown never renders "- - "
    expect(md).toContain("- **Mutual Exclusion:** เข้า Critical Section ได้ทีละ 1 โปรเซส");
    expect(md).not.toContain("- - ");
    expect(md).toContain("### สอนเสริม / Deep Dive");
    expect(md).toContain("> **Gap bridged:** ทำไม `counter++` บรรทัดเดียวถึงแตกเป็นหลายคำสั่งเครื่อง?");
    expect(md).toContain("> **ภาพเปรียบเทียบ / Analogy:** เหมือนพนักงาน 2 คนแก้ยอดสต็อกบนกระดาษแผ่นเดียวกัน");
    expect(md).toContain("### ตัวอย่างพาทำทีละขั้น / Worked Example: ไล่ค่า counter = 5");
    expect(md).toContain("1. P₀ โหลดค่า 5 และบวกเป็น 6");
    expect(md).toContain("> **สรุปคำตอบ / Result:** ค่าสุดท้ายจบที่ 6 แทนที่จะเป็น 7 (Lost Update)");
    expect(md).toContain("### จุดที่คนชอบพลาด / Common Pitfalls");
    expect(md).toContain("### ปูพื้นฐานเพิ่มเติม / Prerequisite: Register vs Shared RAM");
    expect(md).toContain("## Active Recall Quiz (Q&A)");
    expect(md).toContain("<summary>เฉลย / Show Answer</summary>");
    expect(md).toContain("**Answer:** A. LOAD, ADD, STORE (3 ขั้นตอน)");
    expect(md).toContain("1. wait(empty)\n2. wait(mutex)\n3. signal(mutex)");
  });

  it("generates UTF-8 BOM Anki CSV with RFC-4180 escaping for Thai text, commas, quotes, and newlines", () => {
    expect(escapeCsvCell('คำสั่ง "counter++", ขั้นที่ 1\r\nขั้นที่ 2')).toBe(
      '"คำสั่ง ""counter++"", ขั้นที่ 1\nขั้นที่ 2"',
    );

    const csv = buildAnkiCsv(SAMPLE_THAI_LESSON);

    // Must begin with UTF-8 BOM (\uFEFF) and CRLF header
    expect(csv.charCodeAt(0)).toBe(0xfeff);
    expect(csv.startsWith("\uFEFFFront,Back,Tags\r\n")).toBe(true);
    expect(csv.endsWith("\r\n")).toBe(true);

    // Parse full CSV using RFC-4180 rules: 1 header + 1 MCQ + 1 Sequence + 1 Pitfall = 4 rows
    const rows = parseRfc4180Csv(csv);
    expect(rows).toHaveLength(4);
    expect(rows[0]).toEqual(["Front", "Back", "Tags"]);
    for (const r of rows) {
      expect(r).toHaveLength(3);
    }

    // Verify MCQ card preserved Thai text, commas, quotes & newlines losslessly
    const [, mcqRow, seqRow, pitfallRow] = rows;
    expect(mcqRow[0]).toContain('คำสั่ง "counter++" ในภาษา C, C++, และ Java');
    expect(mcqRow[1]).toContain('ถูกต้อง! คำสั่ง "Read-Modify-Write"\nสามารถถูก Context Switch แทรกได้');
    expect(mcqRow[2]).toContain("lectra quiz");

    // Verify Sequence card
    expect(seqRow[0]).toContain("เรียงลำดับขั้นตอนของ Producer");
    expect(seqRow[1]).toContain("1. wait(empty)\n2. wait(mutex)\n3. signal(mutex)");
    expect(seqRow[2]).toContain("sequence");

    // Verify Common Pitfall card preserved quotes, commas & normalized CRLF -> LF inside cell
    expect(pitfallRow[0]).toContain('คิดว่าคำสั่ง "counter++" เป็น Atomic, ไม่ต้องใส่ Lock');
    expect(pitfallRow[1]).toContain("ไม่จริง!\nในระดับ Assembly มันแยกเป็น 3 ขั้นตอนคือ LOAD, ADD, และ STORE");
    expect(pitfallRow[2]).toContain("lectra pitfall");
  });

  it("slugifies Thai and English lesson titles safely for filenames", () => {
    expect(slugifyFilename("OS: Process Sync (บทที่ 6) / Critical Section")).toBe(
      "OS-Process-Sync-บทที่-6-Critical-Section",
    );
    expect(slugifyFilename("!!!")).toBe("lectra-lesson");
  });
});
