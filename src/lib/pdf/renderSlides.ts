// Browser-only. pdfjs-dist is imported dynamically so it never runs during SSR.
import type { SlideOutlineInput, SlideVisionTelemetry } from "@/types/lesson";

export interface RenderedSlide {
  page: number;
  hasVisuals: boolean;
  imageBase64?: string;
  mimeType?: "image/jpeg";
  extractedText?: string;
}

export interface PreScannedSlide {
  page: number;
  hasVisuals: boolean;
  needsVision: boolean;
  extractedText?: string;
  snippet: string;
}

export interface DeckPreScanResult {
  pages: Map<number, PreScannedSlide>;
  summaries: SlideOutlineInput[];
  totalPages: number;
  telemetry: SlideVisionTelemetry;
}

export interface PreparedBatchSlides {
  slides: RenderedSlide[];
  telemetry: SlideVisionTelemetry;
}

const MAX_WIDTH = 1024;
const JPEG_QUALITY = 0.7;
const MAX_TEXT_PER_SLIDE = 3000;
const OUTLINE_SNIPPET_CHARS = 250;
const MIN_TEXT_ONLY_CHARS = 80;
const VECTOR_OPS_VISUAL_THRESHOLD = 28;
const PATH_SEGMENTS_VISUAL_THRESHOLD = 45;

async function loadPdfjs() {
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";
  return pdfjs;
}

type PdfjsModule = Awaited<ReturnType<typeof loadPdfjs>>;
type PdfDocumentProxy = Awaited<ReturnType<PdfjsModule["getDocument"]>["promise"]>;
type PdfPageProxy = Awaited<ReturnType<PdfDocumentProxy["getPage"]>>;

export async function getPdfPageCount(file: File): Promise<number> {
  const pdfjs = await loadPdfjs();
  const data = new Uint8Array(await file.arrayBuffer());
  const task = pdfjs.getDocument({ data });
  const pdf = await task.promise;
  const n = pdf.numPages;
  await task.destroy();
  return n;
}

async function extractSlideText(page: PdfPageProxy): Promise<string | undefined> {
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

/**
 * Inspects a PDF page's drawing operator list (`page.getOperatorList()`) to detect
 * raster images, XObjects, or dense vector graphics (diagrams, trees, charts, tables).
 * Defaults to `true` on unexpected errors so visual slides are never dropped.
 */
async function detectPageHasVisuals(
  page: PdfPageProxy,
  OPS: PdfjsModule["OPS"],
): Promise<boolean> {
  try {
    const opList = await page.getOperatorList();
    const imageOps = new Set<number>([
      OPS.paintImageXObject,
      OPS.paintInlineImageXObject,
      OPS.paintInlineImageXObjectGroup,
      OPS.paintImageXObjectRepeat,
      OPS.paintImageMaskXObject,
      OPS.paintImageMaskXObjectGroup,
      OPS.paintImageMaskXObjectRepeat,
      OPS.beginInlineImage,
      OPS.paintXObject,
    ]);
    const vectorOps = new Set<number>([
      OPS.constructPath,
      OPS.stroke,
      OPS.closeStroke,
      OPS.fill,
      OPS.eoFill,
      OPS.fillStroke,
      OPS.eoFillStroke,
      OPS.closeFillStroke,
      OPS.closeEOFillStroke,
      OPS.shadingFill,
      OPS.rawFillPath,
    ]);

    let vectorDrawCount = 0;
    let pathSegmentCount = 0;
    const { fnArray, argsArray } = opList;

    for (let i = 0; i < fnArray.length; i++) {
      const fn = fnArray[i];
      if (imageOps.has(fn)) {
        return true;
      }
      if (vectorOps.has(fn)) {
        vectorDrawCount += 1;
        if (fn === OPS.constructPath && Array.isArray(argsArray?.[i]?.[0])) {
          pathSegmentCount += (argsArray[i][0] as unknown[]).length;
        }
        if (
          vectorDrawCount >= VECTOR_OPS_VISUAL_THRESHOLD ||
          pathSegmentCount >= PATH_SEGMENTS_VISUAL_THRESHOLD
        ) {
          return true;
        }
      }
    }
    return false;
  } catch {
    return true;
  }
}

function buildOutlineSnippet(extractedText?: string): string {
  if (!extractedText) return "";
  return extractedText.replace(/\s+/g, " ").trim().slice(0, OUTLINE_SNIPPET_CHARS);
}

/**
 * Fast text + visual-operator pre-scan across [startPage..endPage] WITHOUT rendering
 * any canvas pixels (~3-8ms/page). Produces compact summaries for Pass 0 (`/api/plan-outline`)
 * and caches Smart Vision classification + extracted text for every subsequent batch.
 */
export async function preScanPdfDeck(
  file: File,
  startPage: number,
  endPage: number,
  onProgress?: (current: number, total: number) => void,
  signal?: AbortSignal,
): Promise<DeckPreScanResult> {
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
  const pages = new Map<number, PreScannedSlide>();
  const summaries: SlideOutlineInput[] = [];
  const total = Math.max(endPage - startPage + 1, 0);
  let visionSlidesCount = 0;
  let textOnlySlidesCount = 0;

  try {
    for (let p = startPage; p <= endPage; p++) {
      if (signal?.aborted) {
        throw new DOMException("Aborted", "AbortError");
      }
      onProgress?.(p - startPage + 1, total);
      const page = await pdf.getPage(p);
      const [extractedText, hasVisuals] = await Promise.all([
        extractSlideText(page),
        detectPageHasVisuals(page, pdfjs.OPS),
      ]);
      const textLen = extractedText?.trim().length ?? 0;
      const needsVision = hasVisuals || textLen < MIN_TEXT_ONLY_CHARS;
      if (needsVision) {
        visionSlidesCount += 1;
      } else {
        textOnlySlidesCount += 1;
      }

      const snippet = buildOutlineSnippet(extractedText);
      pages.set(p, {
        page: p,
        hasVisuals,
        needsVision,
        extractedText,
        snippet,
      });
      summaries.push({
        page: p,
        snippet: snippet || "(visual / diagram slide)",
        hasVisuals: needsVision,
      });
      page.cleanup();
    }
  } finally {
    await task.destroy();
  }

  return {
    pages,
    summaries,
    totalPages: pdf.numPages,
    telemetry: { visionSlidesCount, textOnlySlidesCount },
  };
}

async function renderPageToJpegBase64(page: PdfPageProxy, signal?: AbortSignal): Promise<string> {
  if (signal?.aborted) {
    throw new DOMException("Aborted", "AbortError");
  }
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

  const renderTask = page.render({ canvasContext: ctx, canvas, viewport });
  const onAbort = () => {
    try {
      renderTask.cancel();
    } catch {
      // ignore cancellation race
    }
  };
  signal?.addEventListener("abort", onAbort, { once: true });
  try {
    await renderTask.promise;
  } catch (err) {
    if (signal?.aborted) {
      throw new DOMException("Aborted", "AbortError");
    }
    throw err;
  } finally {
    signal?.removeEventListener("abort", onAbort);
  }
  if (signal?.aborted) {
    throw new DOMException("Aborted", "AbortError");
  }
  const dataUrl = canvas.toDataURL("image/jpeg", JPEG_QUALITY);
  return dataUrl.replace(/^data:image\/jpeg;base64,/, "");
}

/**
 * Prepares slides for a batch using Smart Vision Routing:
 * - Only renders & attaches JPEG images (max-width 1024px, quality 0.7) when
 *   `hasVisuals === true` or extracted text is `< 80` chars.
 * - For pure text/code slides, skips canvas rasterization and returns `imageBase64: undefined`.
 * - If `preScannedPages` is supplied and all pages in range are text-only, resolves in 0ms
 *   without reopening the PDF.
 */
export async function prepareBatchSlides(
  file: File,
  startPage: number,
  endPage: number,
  onProgress?: (current: number, total: number) => void,
  signal?: AbortSignal,
  preScannedPages?: Map<number, PreScannedSlide>,
): Promise<PreparedBatchSlides> {
  if (signal?.aborted) {
    throw new DOMException("Aborted", "AbortError");
  }

  const total = Math.max(endPage - startPage + 1, 0);

  // Zero-cost fast path: if every slide in this batch was pre-scanned as text-only, skip pdfjs completely.
  if (preScannedPages) {
    let allPreScanned = true;
    let anyNeedsVision = false;
    for (let p = startPage; p <= endPage; p++) {
      const info = preScannedPages.get(p);
      if (!info) {
        allPreScanned = false;
        break;
      }
      if (info.needsVision) anyNeedsVision = true;
    }
    if (allPreScanned && !anyNeedsVision) {
      const slides: RenderedSlide[] = [];
      for (let p = startPage; p <= endPage; p++) {
        onProgress?.(p - startPage + 1, total);
        const info = preScannedPages.get(p)!;
        slides.push({
          page: p,
          hasVisuals: false,
          imageBase64: undefined,
          extractedText: info.extractedText,
        });
      }
      return {
        slides,
        telemetry: { visionSlidesCount: 0, textOnlySlidesCount: slides.length },
      };
    }
  }

  const pdfjs = await loadPdfjs();
  const data = new Uint8Array(await file.arrayBuffer());
  if (signal?.aborted) {
    throw new DOMException("Aborted", "AbortError");
  }

  const task = pdfjs.getDocument({ data });
  const pdf = await task.promise;
  const slides: RenderedSlide[] = [];
  let visionSlidesCount = 0;
  let textOnlySlidesCount = 0;

  try {
    for (let p = startPage; p <= endPage; p++) {
      if (signal?.aborted) {
        throw new DOMException("Aborted", "AbortError");
      }
      onProgress?.(p - startPage + 1, total);

      const cached = preScannedPages?.get(p);
      if (cached && !cached.needsVision) {
        textOnlySlidesCount += 1;
        slides.push({
          page: p,
          hasVisuals: false,
          imageBase64: undefined,
          extractedText: cached.extractedText,
        });
        continue;
      }

      const page = await pdf.getPage(p);
      const extractedText = cached ? cached.extractedText : await extractSlideText(page);
      const hasVisuals = cached
        ? cached.hasVisuals
        : await detectPageHasVisuals(page, pdfjs.OPS);
      const textLen = extractedText?.trim().length ?? 0;
      const needsVision = hasVisuals || textLen < MIN_TEXT_ONLY_CHARS;

      if (needsVision) {
        const imageBase64 = await renderPageToJpegBase64(page, signal);
        visionSlidesCount += 1;
        slides.push({
          page: p,
          hasVisuals,
          imageBase64,
          mimeType: "image/jpeg",
          extractedText,
        });
      } else {
        textOnlySlidesCount += 1;
        slides.push({
          page: p,
          hasVisuals: false,
          imageBase64: undefined,
          extractedText,
        });
      }
      page.cleanup();
    }
  } finally {
    await task.destroy();
  }

  return {
    slides,
    telemetry: { visionSlidesCount, textOnlySlidesCount },
  };
}

/** Backward-compatible convenience wrapper returning just the prepared slide array. */
export async function renderPdfRangeToImages(
  file: File,
  startPage: number,
  endPage: number,
  onProgress?: (current: number, total: number) => void,
  signal?: AbortSignal,
): Promise<RenderedSlide[]> {
  const { slides } = await prepareBatchSlides(file, startPage, endPage, onProgress, signal);
  return slides;
}
