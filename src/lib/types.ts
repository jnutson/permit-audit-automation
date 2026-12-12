import { z } from "zod";

// ---------- Citations ----------

export const DocId = z.enum(["IS", "APP_A", "APP_G1", "APP_G2"]);
export type DocId = z.infer<typeof DocId>;

/** Evidence from a project document: doc + page + a verbatim quote. */
export const Citation = z.object({
  doc: DocId,
  page: z.number().int(),
  quote: z.string(),
});
export type Citation = z.infer<typeof Citation>;

/** Reference to a researched source (S1, S2, ...) with a verbatim quote from it. */
export const RegCitation = z.object({
  sourceId: z.string(),
  quote: z.string(),
});
export type RegCitation = z.infer<typeof RegCitation>;

export type VerifiedCitation = Citation & {
  /** exact = quote found on cited page; corrected = found on another page; unverified = not found */
  verification: "exact" | "corrected" | "unverified";
};
export type VerifiedRegCitation = RegCitation & {
  verification: "exact" | "unverified" | "unknown_source";
  url?: string;
};

// ---------- Project profile ----------

export const Profile = z.object({
  projectName: z.string(),
  caseNumber: z.string(),
  entitlements: z.array(z.string()),
  location: z.string(),
  acres: z.number().nullable(),
  units: z.number().nullable(),
  leadAgency: z.string(),
  applicant: z.string(),
  hearingDate: z.string().nullable(),
  activities: z.array(z.string()),
  environmentalTopics: z.array(z.string()),
  facts: z.array(z.object({ label: z.string(), value: z.string(), citation: Citation })),
});
export type Profile = z.infer<typeof Profile>;

// ---------- Audit ----------

export const CHECKS = [
  "document_consistency",
  "regulatory_alignment",
  "environmental_evidence",
  "agency_coordination",
] as const;

export const Finding = z.object({
  id: z.string(),
  check: z.enum(CHECKS),
  priority: z.enum(["high", "medium", "low"]),
  confidence: z.enum(["high", "medium", "low"]),
  title: z.string(),
  description: z.string(),
  evidence: z.array(Citation),
  regulatory: z.array(RegCitation),
  recommendation: z.string(),
});
export type Finding = z.infer<typeof Finding>;

export const PARTIES = [
  "City Planning",
  "City Public Works",
  "City Fire",
  "Tribal consultation (AB 52)",
  "CDFW",
  "Santa Ana Regional Water Board",
] as const;
export type Party = (typeof PARTIES)[number];

export const COORD_STATUS = ["required", "conditional", "potentially_required", "unverified"] as const;

export const CoordinationRow = z.object({
  party: z.enum(PARTIES),
  status: z.enum(COORD_STATUS),
  reason: z.string(),
  evidence: z.array(Citation),
  authority: z.array(RegCitation),
  nextAction: z.string(),
});
export type CoordinationRow = z.infer<typeof CoordinationRow>;

// ---------- Tribal consultation review pathway (demo screen 4) ----------

export const TRIBAL_QUESTIONS = [
  { id: "tcr_in_is", text: "What does the Initial Study say about tribal cultural resources?" },
  { id: "ab52_evidence", text: "Is there evidence of AB 52 consultation?" },
  { id: "status_documented", text: "Is the consultation status documented?" },
  { id: "mitigation_followup", text: "Are mitigation measures or follow-up actions identified?" },
  { id: "verify_with_lead_agency", text: "Does the reviewer need to verify anything with the lead agency?" },
] as const;

export const TribalAnswer = z.object({
  id: z.enum(["tcr_in_is", "ab52_evidence", "status_documented", "mitigation_followup", "verify_with_lead_agency"]),
  answer: z.string(),
  state: z.enum(["documented", "partial", "not_documented", "inconsistent"]),
  evidence: z.array(Citation),
  authority: z.array(RegCitation),
});

export const TribalTask = z.object({
  triggeringRequirement: z.string(),
  supportingEvidence: z.array(Citation),
  authority: z.array(RegCitation),
  responsibleParty: z.string(),
  currentStatus: z.string(),
  recommendedNextAction: z.string(),
});

export const TribalReview = z.object({
  answers: z.array(TribalAnswer),
  task: TribalTask,
});
export type TribalReview = z.infer<typeof TribalReview>;

export const AuditResult = z.object({
  findings: z.array(Finding),
  coordination: z.array(CoordinationRow),
  tribalReview: TribalReview,
  limitations: z.array(z.string()),
});
export type AuditResult = z.infer<typeof AuditResult>;

// ---------- Comments and outreach ----------

export const CommentsResult = z.object({
  comments: z.array(
    z.object({
      findingId: z.string(),
      draftText: z.string(),
    }),
  ),
  internalTasks: z.array(
    z.object({
      title: z.string(),
      detail: z.string(),
      party: z.enum(PARTIES),
    }),
  ),
  outreach: z.array(
    z.object({
      party: z.enum(PARTIES),
      subject: z.string(),
      body: z.string(),
    }),
  ),
});
export type CommentsResult = z.infer<typeof CommentsResult>;

// ---------- Stored run ----------

export type SourceKind = "statute" | "regulation" | "municipal_code" | "agency_guidance";

export type ResearchSource = {
  id: string;
  kind: SourceKind;
  topic: string;
  url: string;
  domain: string;
  agency: string;
  title: string;
  retrievedAt: string;
  publishedDate?: string;
  excerpt: string;
  origin: "tavily" | "fallback";
};

export type Contact = {
  party: Party;
  email: string | null;
  sourceUrl: string | null;
  /** True when the address came from the cached official list rather than this run's live search. */
  cached?: boolean;
};

export type StoredFinding = Omit<Finding, "evidence" | "regulatory"> & {
  evidence: VerifiedCitation[];
  regulatory: VerifiedRegCitation[];
};
export type StoredCoordination = Omit<CoordinationRow, "evidence" | "authority"> & {
  evidence: VerifiedCitation[];
  authority: VerifiedRegCitation[];
};

export type StoredTribalAnswer = {
  id: (typeof TRIBAL_QUESTIONS)[number]["id"];
  question: string;
  answer: string;
  state: "documented" | "partial" | "not_documented" | "inconsistent";
  evidence: VerifiedCitation[];
  authority: VerifiedRegCitation[];
};

export type StoredTribalReview = {
  answers: StoredTribalAnswer[];
  task: {
    triggeringRequirement: string;
    supportingEvidence: VerifiedCitation[];
    authority: VerifiedRegCitation[];
    responsibleParty: string;
    currentStatus: string;
    recommendedNextAction: string;
  };
};

export type StoredComment = {
  id: string;
  number: number;
  findingId: string;
  draftText: string;
  editedText?: string;
  reviewerStatus: "pending" | "accepted" | "dismissed";
};

export type InternalTask = { id: string; title: string; detail: string; party: Party };

export type OutreachItem = {
  id: string;
  party: Party;
  from: string;
  /** Intended recipient (from an official contact page) or null if none was found. */
  to: string | null;
  contactSource: string | null;
  contactCached?: boolean;
  subject: string;
  body: string;
  /** "sent" means recorded in the demo outbox; no email is actually delivered. */
  status: "draft" | "sent";
  sentAt?: string;
};

export type StageId = "extract" | "profile" | "research" | "audit" | "comments";

export type Stage = {
  id: StageId;
  label: string;
  status: "pending" | "running" | "done" | "error";
  detail?: string;
  startedAt?: string;
  endedAt?: string;
};

export type RunLog = { t: string; stage: StageId | "run"; message: string };

export type Run = {
  id: string;
  projectId: string;
  version: number;
  status: "running" | "complete" | "error";
  createdAt: string;
  model: string;
  stages: Stage[];
  log: RunLog[];
  pageCounts?: Record<string, number>;
  profile?: Profile;
  research?: ResearchSource[];
  contacts?: Contact[];
  findings?: StoredFinding[];
  coordination?: StoredCoordination[];
  tribalReview?: StoredTribalReview;
  limitations?: string[];
  comments?: StoredComment[];
  internalTasks?: InternalTask[];
  outreach?: OutreachItem[];
  usage?: { inputTokens: number; outputTokens: number; cacheReadTokens: number; calls: number };
  error?: string;
};
