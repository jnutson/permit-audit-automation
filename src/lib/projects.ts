import path from "node:path";
import { DOC_LABELS } from "./labels";
import type { DocId } from "./types";

export type ProjectDoc = {
  id: string;
  title: string;
  /** Filename under data/<projectId>/ ; null = not in our document set */
  file: string | null;
  role: "primary" | "appendix";
  docId?: DocId;
};

export type Project = {
  id: string;
  name: string;
  caseNumber: string;
  location: string;
  documents: ProjectDoc[];
};

export const MIKASA: Project = {
  id: "mikasa",
  name: "Mikasa Luxury Villas Residential Development",
  caseNumber: "PR-2021-001114",
  location: "4618 Jones Ave and 4663/4705 Hedrick Ave, Riverside, CA",
  documents: [
    {
      id: "IS",
      docId: "IS",
      title: "Initial Study / Mitigated Negative Declaration",
      file: "CEQA.pdf",
      role: "primary",
    },
    {
      id: "APP_A",
      docId: "APP_A",
      title: "Appendix A: Air Quality and GHG Technical Report",
      file: "Appendix-A-AQ-GHG-Report.pdf",
      role: "appendix",
    },
    {
      id: "APP_G1",
      docId: "APP_G1",
      title: "Appendix G Part 1: Tribal Consultation (AB 52 notice)",
      file: "Appendix-G-Tribal-Consultation_Part1.pdf",
      role: "appendix",
    },
    {
      id: "APP_G2",
      docId: "APP_G2",
      title: "Appendix G Part 2: Tribal Consultation (responses, SB 18 notice)",
      file: "Appendix-G-Tribal-Consultation_Part2.pdf",
      role: "appendix",
    },
    { id: "APP_B", title: "Appendix B: Biological Resources Assessment", file: null, role: "appendix" },
    { id: "APP_C", title: "Appendix C: Cultural Resources Technical Report", file: null, role: "appendix" },
    { id: "APP_D", title: "Appendix D: Project WQMP", file: null, role: "appendix" },
    { id: "APP_E", title: "Appendix E: Noise and Vibration Report", file: null, role: "appendix" },
    { id: "APP_F", title: "Appendix F: Traffic Analysis", file: null, role: "appendix" },
  ],
};

export const PROJECTS: Record<string, Project> = { [MIKASA.id]: MIKASA };

export function getProject(id: string): Project | undefined {
  return PROJECTS[id];
}

export const DATA_DIR = path.join(process.cwd(), "data");
export const projectDir = (projectId: string) => path.join(DATA_DIR, projectId);
export const runsDir = () => path.join(DATA_DIR, "runs");

export const DOC_TITLES: Record<DocId, string> = DOC_LABELS;

/**
 * Pages whose body is marked confidential by the author. The model sees only the first `keepChars`
 * characters (confidentiality line, date, addressee, subject) so the record's existence is visible
 * but its confidential content is never sent anywhere.
 */
export const REDACTIONS: Array<{ doc: DocId; page: number; keepChars: number; reason: string }> = [
  {
    doc: "APP_G2",
    page: 8,
    keepChars: 700,
    reason: "Soboba letter states its contents are confidential and may not be shared with any other entity",
  },
];
