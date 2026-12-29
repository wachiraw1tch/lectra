// Browser-only. pdfjs-dist is imported dynamically so it never runs during SSR.

export interface RenderedSlide {
  page: number;
  base64: string;
  mimeType: "image/jpeg";
  extractedText?: string;
}

const MAX_WIDTH = 1024;
const JPEG_QUALITY = 0.7;
const MAX_TEXT_PER_SLIDE = 3000;

async function loadPdfjs() {
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";
  return pdfjs;
}

export async function getPdfPageCount(file: File): Promise<number> {
  const pdfjs = await loadPdfjs();
  const data = new Uint8Array(await file.arrayBuffer());
  const task = pdfjs.getDocument({ data });
  const pdf = await task.promise;
  const n = pdf.numPages;
  await task.destroy();
  return n;
}

async function extractSlideText(
  page: Awaited<ReturnType<Awaited<ReturnType<Awaited<ReturnType<typeof loadPdfjs>>["getDocument"]>["promise"]>["getPage"]>>,
): Promise<string | undefined> {
  try {
    const content = await page.getTextContent();
    const chunks: string[] = [];
    for (const item of content.items) {
      if (!("str" in item) || typeof item.str !== "string") continue;
      const text = item.str;
      if (text) chunks.push(text);
      if ("hasEOL" in item && item.hasEOL) {
        chunks.push("\n");
      } else if (text && !text.endsWith(" ")) {
        chunks.push(" ");
      }
    }
    const cleaned = chunks
      .join("")
      .replace(/[ \t]+\n/g, "\n")
      .replace(/\n{3,}/g, "\n\n")
      .replace(/[ \t]{2,}/g, " ")
      .trim();
    if (!cleaned) return undefined;
    return cleaned.length > MAX_TEXT_PER_SLIDE
      ? `${cleaned.slice(0, MAX_TEXT_PER_SLIDE)}…`
      : cleaned;
  } catch {
    return undefined;
  }
}

export async function renderPdfRangeToImages(
  file: File,
  startPage: number,
  endPage: number,
  onProgress?: (current: number, total: number) => void,
  signal?: AbortSignal,
): Promise<RenderedSlide[]> {
  if (signal?.aborted) {
    throw new DOMException("Aborted", "AbortError");
  }
  const pdfjs = await loadPdfjs();
  const data = new Uint8Array(await file.arrayBuffer());
  if (signal?.aborted) {
    throw new DOMException("Aborted", "AbortError");
  }

  const task = pdfjs.getDocument({ data });
  const pdf = await task.promise;
  const out: RenderedSlide[] = [];
  const total = endPage - startPage + 1;

  try {
    for (let p = startPage; p <= endPage; p++) {
      if (signal?.aborted) {
        throw new DOMException("Aborted", "AbortError");
      }
      onProgress?.(p - startPage + 1, total);
      const page = await pdf.getPage(p);
      const base = page.getViewport({ scale: 1 });
      const scale = Math.min(MAX_WIDTH / base.width, 2);
      const viewport = page.getViewport({ scale });
      const canvas = document.createElement("canvas");
      canvas.width = Math.floor(viewport.width);
      canvas.height = Math.floor(viewport.height);
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("Canvas 2D context unavailable in this browser.");
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      const [, extractedText] = await Promise.all([
        page.render({ canvasContext: ctx, canvas, viewport }).promise,
        extractSlideText(page),
      ]);

      const dataUrl = canvas.toDataURL("image/jpeg", JPEG_QUALITY);
      out.push({
        page: p,
        base64: dataUrl.replace(/^data:image\/jpeg;base64,/, ""),
        mimeType: "image/jpeg",
        extractedText,
      });
      page.cleanup();
    }
  } finally {
    await task.destroy();
  }
  return out;
}
