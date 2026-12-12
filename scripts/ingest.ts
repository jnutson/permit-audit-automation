// Phase 0: copy the Mikasa PDFs into data/mikasa/ and build the page cache and
// the offline statute fallback. Safe to re-run.
import { copyFile, mkdir, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { extractPdfPages, loadPages } from "../src/lib/pdf";
import { MIKASA, projectDir } from "../src/lib/projects";

const downloads = path.join(os.homedir(), "Downloads");
const dir = projectDir(MIKASA.id);
await mkdir(dir, { recursive: true });

for (const doc of MIKASA.documents) {
  if (!doc.file) continue;
  const dest = path.join(dir, doc.file);
  if (existsSync(dest)) continue;
  const src = path.join(downloads, doc.file);
  if (!existsSync(src)) throw new Error(`Missing ${doc.file} in ${dir} and ${downloads}`);
  await copyFile(src, dest);
  console.log(`copied ${doc.file}`);
}

const pages = await loadPages(MIKASA, { refresh: true });
for (const [doc, ps] of Object.entries(pages)) console.log(`${doc}: ${ps?.length} pages`);

// Sanity check: the AB 52 discrepancy text must be present.
const is = pages.IS ?? [];
const norm = (s: string) => s.replace(/\s+/g, " ");
console.log("IS p8 has '19 tribal contacts':", norm(is[7] ?? "").includes("19 tribal contacts"));
console.log("IS p25 has 'four tribal contacts':", norm(is[24] ?? "").includes("four tribal contacts"));
const g2 = pages.APP_G2 ?? [];
console.log("APP_G2 p8 redacted:", (g2[7] ?? "").includes("REDACTED BY TOOL"), "| Soboba body leaked:", /Tribal Traditional Use Areas/.test(g2[7] ?? ""));

// Offline fallback: key statute/guideline pages from the AEP compilation (unofficial copy).
const aepSrc = path.join(dir, "CEQA Statute Guidelines_2026.pdf");
const aepDl = path.join(downloads, "CEQA Statute Guidelines_2026.pdf");
if (!existsSync(aepSrc) && existsSync(aepDl)) await copyFile(aepDl, aepSrc);
if (existsSync(aepSrc)) {
  const aep = await extractPdfPages(aepSrc);
  const picks: Array<{ section: string; topic: string; pages: number[] }> = [
    { section: "PRC 21074 (tribal cultural resource)", topic: "ab52", pages: [69] },
    { section: "PRC 21080.3.1 (AB 52 notice and consultation)", topic: "ab52", pages: [76, 77] },
    { section: "PRC 21082.3 (TCR mitigation and confidentiality)", topic: "ab52", pages: [130, 131] },
    { section: "Guidelines 15063 (initial study)", topic: "ceqa", pages: [278, 279] },
    { section: "Guidelines 15064.5 (cultural resources)", topic: "ceqa", pages: [285] },
    { section: "Guidelines 15070-15072 (MND)", topic: "ceqa", pages: [290, 291] },
    { section: "Guidelines 15073-15074 (MND review and adoption)", topic: "ceqa", pages: [292, 293] },
  ];
  const fallback = picks.map((p) => ({
    section: p.section,
    topic: p.topic,
    pdfPages: p.pages,
    text: p.pages.map((n) => aep[n - 1] ?? "").join("\n").replace(/[ \t]+\n/g, "\n").trim(),
  }));
  await mkdir(path.join(process.cwd(), "data", "fallback"), { recursive: true });
  await writeFile(path.join(process.cwd(), "data", "fallback", "ceqa-sections.json"), JSON.stringify(fallback, null, 2));
  console.log(`fallback: ${fallback.length} sections, ${fallback.reduce((n, f) => n + f.text.length, 0)} chars`);
}
