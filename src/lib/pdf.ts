import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { extractText, getDocumentProxy } from "unpdf";
import { REDACTIONS, projectDir, type Project } from "./projects";
import type { DocId } from "./types";

/** Per-page text for each loaded document. pages[0] is page 1. */
export type PagesByDoc = Partial<Record<DocId, string[]>>;

export async function extractPdfPages(file: string): Promise<string[]> {
  const buf = await readFile(file);
  const pdf = await getDocumentProxy(new Uint8Array(buf));
  const { text } = await extractText(pdf, { mergePages: false });
  return text;
}

/** Load page text for a project, using data/<id>/pages.json as a cache. */
export async function loadPages(project: Project, opts: { refresh?: boolean } = {}): Promise<PagesByDoc> {
  const dir = projectDir(project.id);
  const cache = path.join(dir, "pages.json");
  if (!opts.refresh && existsSync(cache)) {
    return JSON.parse(await readFile(cache, "utf8")) as PagesByDoc;
  }

  const pages: PagesByDoc = {};
  for (const doc of project.documents) {
    if (!doc.file || !doc.docId) continue;
    const file = path.join(dir, doc.file);
    if (!existsSync(file)) {
      throw new Error(`Missing ${doc.file}. Run "npm run ingest" to copy the PDFs into data/${project.id}/.`);
    }
    pages[doc.docId] = await extractPdfPages(file);
  }
  for (const r of REDACTIONS) {
    const ps = pages[r.doc];
    const text = ps?.[r.page - 1];
    if (ps && text) {
      ps[r.page - 1] = `${text.slice(0, r.keepChars)}\n[REDACTED BY TOOL: remainder of this page withheld. ${r.reason}.]`;
    }
  }
  await mkdir(dir, { recursive: true });
  await writeFile(cache, JSON.stringify(pages));
  return pages;
}

/** Render documents as page-tagged text for the model. */
export function renderDocuments(pages: PagesByDoc, titles: Record<string, string>): string {
  return (Object.entries(pages) as [DocId, string[]][])
    .map(([doc, ps]) => {
      const body = ps.map((t, i) => `<page n="${i + 1}">\n${t.trim()}\n</page>`).join("\n");
      return `<document id="${doc}" title="${titles[doc] ?? doc}" pages="${ps.length}">\n${body}\n</document>`;
    })
    .join("\n\n");
}
