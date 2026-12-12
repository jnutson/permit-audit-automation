// Client-safe labels and helpers (no node: imports) shared by the UI and server.
import type { DocId, Party } from "./types";

export const DOC_LABELS: Record<DocId, string> = {
  IS: "Initial Study / MND",
  APP_A: "Appendix A (Air Quality/GHG)",
  APP_G1: "Appendix G Part 1 (Tribal Consultation)",
  APP_G2: "Appendix G Part 2 (Tribal Consultation)",
};

/** Link that opens the source PDF at a page (served by /api/pdf/[doc]). */
export const pdfHref = (doc: DocId, page: number) => `/api/pdf/${doc}#page=${page}`;

export const STATUS_LABELS: Record<string, string> = {
  required: "Required",
  conditional: "Conditional",
  potentially_required: "Potentially required",
  unverified: "Unverified",
};

export const KIND_LABELS: Record<string, string> = {
  statute: "Statute",
  regulation: "Regulation",
  municipal_code: "Municipal code",
  agency_guidance: "Agency guidance",
};

/** Tribal consultation is never contacted by the tool; it only produces an internal task. */
export const NO_OUTREACH_PARTIES: Party[] = ["Tribal consultation (AB 52)", "City Planning"];
