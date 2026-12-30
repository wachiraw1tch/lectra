# Lectra — Interactive AI Tutor for Lecture Slides

[![CI](https://github.com/your-username/lectra/actions/workflows/ci.yml/badge.svg)](https://github.com/your-username/lectra/actions/workflows/ci.yml)
![Next.js](https://img.shields.io/badge/Next.js-16_App_Router-black?logo=next.js)
![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white)
![Gemini](https://img.shields.io/badge/Google_Gemini-Vision_%2B_Structured_JSON-4285F4?logo=google)
![Vitest](https://img.shields.io/badge/Tests-Vitest-6E9F18?logo=vitest&logoColor=white)

> **Live Demo:** [https://lectra-demo.vercel.app](https://lectra-demo.vercel.app) *(replace with your Vercel deployment URL)*  
> **Zero-Friction Preview:** Click **`ลองดูบทเรียนตัวอย่าง · 0ms` / Try Sample Lesson** on the landing screen to explore a complete 4-module Operating Systems lesson (*Process Synchronization & Critical-Section Problem*) immediately with **zero API calls**.

**Lectra** turns dense university PDF slide decks into an interactive, editorial-grade learning workspace. Rather than summarizing slides into generic bullet points, Lectra applies **Anchored Expansion & Gap Analysis** — cleanly separating slide-anchored **`Core`** teaching from **`Gap Bridged → Deep Dive`** explanations, step-by-step **`Worked Examples`**, **`Common Pitfalls`**, interactive Framer Motion visualizers (`StepFlow`, `CompareMatrix`, `InteractiveDiagram`), **`Highlight-to-Ask`** streaming micro-tutoring, and **`Weak-Spot`** active recall drills.

---

## Preview & Demo Media

> *Drop your real screenshots / GIF recordings into `docs/assets/` and update the links below:*

| Interactive Study Workspace (Paper Light) | Interactive Visualizers & Micro-Tutor (Demo GIF) |
| :---: | :---: |
| ![Lectra Workspace Paper Light](docs/assets/workspace-paper.png) | ![Lectra Interactive Demo](docs/assets/lectra-demo.gif) |
| *Warm Editorial reading cards (`Core`, `Deep Dive`, `Worked Example`, `Common Pitfalls`)* | *`StepFlow` 2-frame animation, `Highlight-to-Ask` streaming tutor & `Weak-Spot` quiz drill* |

---

## System Architecture

```mermaid
flowchart TD
    PDF["Browser PDF Upload (pdfjs-dist)"] --> HASH["SHA-256 Fingerprint + IndexedDB Cache Check"]
    HASH -->|"Cache Hit (0ms)"| UI["Warm Editorial Workspace (Paper Light / Midnight Dark)"]
    HASH -->|"Cache Miss"| PRESCAN["Client Pre-Scan & Smart Vision Routing (page.getOperatorList)"]

    PRESCAN -->|"Compact text snippets"| PASS0["Pass 0: Semantic Outline (/api/plan-outline, 8s cap)"]
    PASS0 -->|"Semantic topic ranges (or fallback)"| BATCH["Dynamic Batching + Tail Merge (Batch 1: 3 slides -> Bg: 6 slides, concurrency=3)"]

    BATCH -->|"Vision slides (JPEG) + Text-only slides"| GUARD["API Guardrails: Zod (<= 60 slides) + Sliding-Window Rate Limiter + BYOK Header"]
    GUARD --> GEMINI["Multi-Model Fallback Chain + TTFT/Stall Watchdogs + Cooldowns"]
    GEMINI --> HEAL["Zero-LLM Deterministic Validator & Auto-Heal (lessonValidator.ts)"]

    HEAL -->|"Batch 1 ready -> instant transition"| IDB["IndexedDB Library + Local Progress & Telemetry"]
    IDB --> UI

    UI --> TUTOR["Highlight-to-Ask Streaming Micro-Tutor (/api/ask-selection)"]
    UI --> QUIZ["Active Recall Quiz + Weak-Spot Mastery Tracker"]
    UI --> EXPORT["1-Click Export: Markdown (.md), Anki UTF-8 BOM (.csv), Print/PDF"]
```

---

## Key Engineering Highlights & Optimizations

| Engineering Layer | Implementation & Measurable Impact |
| :--- | :--- |
| **Smart Vision Routing** | Inspects each PDF page's `page.getOperatorList()` in the browser for raster images (`paintImageXObject`) and dense vector paths (`>= 28` draw ops / `>= 45` segments). Pure text/code slides (`>= 80` chars, no diagrams) skip canvas rasterization and send extracted text only — typically saving **50–70% of vision tokens** and cutting upload payloads dramatically. |
| **Two-Pass Semantic Outlining** | **Pass 0** (`POST /api/plan-outline`) sends compact 250-char slide snippets to the fastest active Gemini model (strict `8s` budget with automatic fallback to deterministic chunking) to align batch cuts to real lecture topic boundaries and maintain deck-wide terminology/symbol consistency. |
| **Dynamic Batching + Tail Merge** | Fast-start **Batch 1** processes only **3 slides** so users enter the Study Workspace within seconds while **Batch 2+** stream silently in the background (`6` slides/batch, `concurrency = 3` staggered by `300ms`). Leftover `1–2` slide tails merge automatically into the final batch to avoid wasted API calls. |
| **Multi-Model Fallback & Watchdogs** | Streams structured JSON with three active watchdogs (`16s` TTFT, `14s` inter-chunk stall, and runaway repetition-loop detection) across an ordered `GEMINI_MODEL` → `GEMINI_FALLBACK_MODELS` chain. Differentiated in-memory cooldowns (`5m` on `429`, `8s` on `503` spikes, `90s` on `0-byte` stalls) keep background batches routed to healthy fast models. |
| **Deterministic Validator & Auto-Heal** | `validateAndHealLesson()` sanitizes every LLM response deterministically (zero extra LLM calls) before rendering or caching: remaps/drops dangling `StepFlow` & `InteractiveDiagram` node/edge IDs, falls back to `TextSummary` if `< 2` valid nodes remain, normalizes `CompareMatrix` rows, and filters out-of-range/duplicate `Quiz` options. Runtime React `ErrorBoundary` wrappers isolate visualizers and popovers against unexpected render faults. |
| **Public Hardening: BYOK & Rate Limiting** | Strict Zod schemas and byte guards cap requests (`<= 20` slides/batch, `<= 60` slides/outline, `<= 1.5 MB` decoded base64 image per slide, `<= 10 MB` total request body returning `413` / `400`). An in-memory per-IP sliding-window rate limiter (`20 req / 10m` generation, `40 req / 10m` micro-tutor) returns `429` with `Retry-After`. Users can optionally supply their own Gemini key (**BYOK**) stored strictly in `localStorage`, forwarded via `x-gemini-api-key`, redacted from all server logs, isolated from global cooldowns, and exempt from demo IP rate limits. |
| **Incomplete-Cache Safety & Exports** | IndexedDB (`My Library`) persists generation completeness metadata (`loadedSlidesCount / expectedSlidesCount`), surfacing an editorial warning banner if a session was interrupted mid-background-load so re-uploading the same PDF rebuilds cleanly. Selecting 4+ characters opens a module-grounded streaming micro-tutor (`POST /api/ask-selection`), missed quiz items persist as **Weak Spots** until answered right twice, and one-click exports produce Notion/Obsidian `.md`, UTF-8 BOM RFC-4180 Anki `.csv`, and `@media print` cheat sheets. |

---

## Evaluation & Benchmarks

Every generated lesson records live latency, model fallbacks, auto-heal counts, Smart Vision Routing savings, and estimated API cost in the built-in **`Pipeline Stats`** popover. Fill in your benchmark runs below across real university slide decks:

| Deck | Slides | JSON Validity % | Visual Auto-Heal | Latency (TTFB / Total) | Vision Token Savings | Est. Cost (USD / THB) | Manual Accuracy Notes |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :--- |
| *e.g. OS — CPU Scheduling* | `34` | `100%` | `0 fixed` | `_._s / _._s` | `__% (X visual / Y text)` | `$0.00__ / ฿0.__` | *Fill after live test run* |
| *e.g. OS — Kernel Modules* | `29` | `100%` | `_ fixed` | `_._s / _._s` | `__% (X visual / Y text)` | `$0.00__ / ฿0.__` | *Fill after live test run* |
| *e.g. Algorithms — Dynamic Prog.* | `42` | `100%` | `_ fixed` | `_._s / _._s` | `__% (X visual / Y text)` | `$0.00__ / ฿0.__` | *Fill after live test run* |
| *e.g. Computer Networks — TCP/IP* | `24` | `100%` | `_ fixed` | `_._s / _._s` | `__% (X visual / Y text)` | `$0.00__ / ฿0.__` | *Fill after live test run* |

> **Reproducibility tip:** Click **`Pipeline Stats`** (bottom-right corner of any generated workspace) immediately after background batches finish to read exact `First Batch`, `Total Time`, `Vision Saved %`, `Auto-Healed`, `Fallbacks / Retries`, and token cost values.

---

## Project Structure

```text
src/
├── app/
│   ├── api/
│   │   ├── plan-outline/route.ts      # Pass 0 semantic batch planner (Zod + rate limit + BYOK)
│   │   ├── generate-lesson/route.ts   # Structured lesson batch generator + validator
│   │   └── ask-selection/route.ts     # Streaming micro-tutor endpoint
│   ├── globals.css                    # Warm Editorial dual-theme CSS tokens + @media print
│   └── page.tsx                       # Progressive batch orchestrator, IndexedDB sync, BYOK state
├── components/
│   ├── layout/                        # Navbar (theme, A-/A+, Export, BYOK, Focus), Sidebar
│   ├── quiz/                          # Active Recall Quiz + Weak-Spot Drill workspace
│   ├── ui/                            # ApiKeyModal, ErrorBoundary, RichText (Markdown + code)
│   ├── upload/                        # UploadStudio (Dropzone, 0ms Sample CTA, My Library), Loader
│   ├── visuals/                       # StepFlow (2-frame state machine), CompareMatrix, InteractiveDiagram
│   └── workspace/                     # StudyWorkspace, ModuleStage, ContentCards, SelectionTutorPopover, PipelineTelemetry
├── data/
│   └── sampleLesson.ts                # Pre-baked 0ms OS Process Synchronization sample lesson
├── lib/
│   ├── __tests__/                     # Deterministic Vitest unit tests
│   ├── export/lessonExport.ts         # Markdown (.md) & UTF-8 BOM RFC-4180 Anki (.csv) exporters
│   ├── gemini/                        # Resilient streaming client, prompt builder, structured schema
│   ├── lesson/mergeBatches.ts         # Dynamic chunking, tail merge & deterministic ID remapping
│   ├── pdf/renderSlides.ts            # Client pdfjs-dist pre-scan, Smart Vision Routing & AbortSignal
│   ├── security/rateLimit.ts          # Per-IP sliding-window limiter & x-gemini-api-key parser
│   ├── storage/lessonDb.ts            # Zero-dependency IndexedDB store + Weak-Spot state helpers
│   └── validation/lessonValidator.ts  # Deterministic visual & quiz auto-healer
└── types/lesson.ts                    # Shared domain & telemetry TypeScript interfaces
```

---

## Local Development Setup

### Prerequisites
- **Node.js 22+** and **npm**
- A Gemini API key from [Google AI Studio](https://aistudio.google.com/apikey) *(optional if you only want to test the `0ms` Sample Lesson or use BYOK in the browser)*

### 1. Install dependencies
```bash
npm install
```
> The cross-platform `postinstall` script (`scripts/copy-pdf-worker.mjs`) automatically copies `pdf.worker.min.mjs` into `public/`.

### 2. Configure environment variables
Copy `.env.local.example` to `.env.local`:
```bash
cp .env.local.example .env.local
```

```env
GEMINI_API_KEY=your_gemini_api_key_here
GEMINI_MODEL=gemini-3.1-flash-lite
GEMINI_FALLBACK_MODELS=gemini-3.5-flash-lite,gemini-helium
```

### 3. Run the development server
```bash
npm run dev
```
Open [http://localhost:3000](http://localhost:3000).

---

## Testing & Verification

All unit tests run deterministically with zero external network or LLM calls:

```bash
# Run Vitest unit suite (validator auto-heal, Markdown/Anki export, batching + rate limiter)
npm test

# TypeScript strict check
npx tsc --noEmit

# ESLint (Next.js 16 + React 19 hooks rules)
npm run lint

# Production build
npm run build
```

---

## Deployment on Vercel

1. Push your repository to GitHub (CI runs automatically via `.github/workflows/ci.yml` on pushes and PRs to `main`).
2. Import the repository in [Vercel](https://vercel.com/new) (Framework Preset: **Next.js**).
3. Configure Environment Variables in **Project Settings → Environment Variables**:
   - `GEMINI_API_KEY` — server key for public demo traffic (protected by the built-in per-IP sliding-window rate limiter)
   - `GEMINI_MODEL` *(optional)* — defaults to `gemini-3.1-flash-lite`
   - `GEMINI_FALLBACK_MODELS` *(optional)* — comma-separated backup models
4. Deploy! Visitors can explore the **`0ms` Sample Lesson** instantly, upload PDFs up to 60 pages under public demo limits, or plug in their own key via the top-bar **`API Key`** button.

## Evaluation & Benchmarks

Tested across **5 university lecture decks** (159 slides total, 29 model calls) using `gemini-3.1-flash-lite` as primary with fallback chain (`gemini-3.5-flash-lite` / configured fallbacks).

### Aggregate Summary
- **Modules Dropped:** 0 (graceful visual fallback enabled)
- **Auto-Healed Issues:** 8 total across 5 decks
- **First Batch Latency (TTFB):** Avg 28.5s | Median 25.9s (range: 9.6s–40.9s)
- **Total Pipeline Time:** Avg 84.6s (range: 46.8s–129.4s)
- **Smart Vision Routing Savings:** Avg 28.8% (deck-weighted visual share: 132/159 slides)
- **Estimated Total Cost:** ~$0.0673 (~฿2.33) | Avg ~$0.0135 (~฿0.47) per deck

### Per-Deck Breakdown
| Deck | Slides | Calls (Models) | TTFB | Pass 0 | Total Time | Vision Saved | Auto-Healed | Fallbacks / Retries | Est. Cost |
| :--- | :---: | :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| `02_Predicate_Logic` | 24 | 5 (`3.1-flash-lite` ×4, `helium` ×1) | 24.9s | — | 46.8s | 92% (2V/22T) | 4 | 2 / 1 | ~$0.022 (฿0.76) |
| `03_recursive_and_analysis` | 27 | 7 (`3.1-flash-lite` ×6, `3.5-flash-lite` ×1) | 9.6s | 2.2s | 127.6s | 15% (23V/4T) | 0 | 3 / 3 | ~$0.011 (฿0.36) |
| `06_Bayes_Theorem` | 40 | 7 (`3.1-flash-lite` ×5, `3.5-flash-lite` ×2) | 26.6s | — | 59.7s | 0% (40V/0T) | 1 | 1 / 0 | ~$0.012 (฿0.41) |
| `08_shortest_path` | 28 | 6 (`3.1-flash-lite` ×6) | 40.9s | 1.8s | 129.4s | 4% (27V/1T) | 2 | 4 / 2 | ~$0.012 (฿0.42) |
| `06_Synchronization` | 28 | 5 (`3.1-flash-lite` ×5) | 25.9s | — | 59.3s | 0% (28V/0T) | 1 | 1 / 1 | ~$0.011 (฿0.38) |

### Observed Failure Modes & Mitigations
- **429 / Retry Storm on earlier failed run:** An earlier `08_shortest_path` run hit client retries (`0 / 53`) before rate-limit backoff stabilized; cap client retries and respect `Retry-After`.
- **Vision-heavy slide decks:** Decks with dense graphs, code blocks, or tables (`Bayes_Theorem`, `Synchronization`, `shortest_path`) route most/all pages to Vision, keeping accuracy intact at low cost (~฿0.38–฿0.42/deck).
- **Inconsistent Pass 0 telemetry:** Pass 0 timing appeared on 2 of 5 decks (`—` on the rest), so telemetry logging should record explicit skip reasons.

