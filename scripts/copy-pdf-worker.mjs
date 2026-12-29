// Cross-platform copy of the pdf.js worker into /public (no Unix `cp`).
import { copyFileSync, existsSync, mkdirSync } from "node:fs";
import { join, resolve } from "node:path";

const root = resolve(process.cwd());
const buildDir = join(root, "node_modules", "pdfjs-dist", "build");
const candidates = ["pdf.worker.min.mjs", "pdf.worker.mjs"];
const found = candidates.find((f) => existsSync(join(buildDir, f)));

if (!found) {
  console.warn("[lectra] pdfjs-dist worker not found; skipping copy.");
  process.exit(0);
}

mkdirSync(join(root, "public"), { recursive: true });
copyFileSync(join(buildDir, found), join(root, "public", "pdf.worker.min.mjs"));
console.log(`[lectra] Copied ${found} -> public/pdf.worker.min.mjs`);
