import { loadRun, saveRun } from "./store";
import type { OutreachItem, Party, Run } from "./types";

export const OUTREACH_FROM = "Planning Division, City of Riverside <planning-review@example.invalid>";

/** Parties the tool may draft and "send" outreach to. Tribes are never contacted; City Planning is the sender. */
const SENDABLE: Party[] = ["City Public Works", "City Fire", "CDFW", "Santa Ana Regional Water Board"];

/** Text that must never appear in outbound mail (tribal consultation details are confidential). */
const FORBIDDEN = /\b(tribe|tribal|tribes|pechanga|soboba|rincon|augustine|agua caliente|morongo|AB ?52|SB ?18|appendix g|NAHC)\b/i;

export function isSendable(party: Party): boolean {
  return SENDABLE.includes(party);
}

export function checkOutbound(item: Pick<OutreachItem, "party" | "subject" | "body">): string | null {
  if (!isSendable(item.party)) return `${item.party} is never contacted by this tool.`;
  if (FORBIDDEN.test(`${item.subject}\n${item.body}`)) {
    return "Message references tribal consultation, which must not be disclosed to outside agencies.";
  }
  return null;
}

/**
 * Demo send: records the message as sent in the run's outbox. No email is delivered anywhere.
 * The guardrails still run, so a draft that mentions tribal consultation cannot be "sent".
 */
export async function sendOutreach(runId: string, itemId: string): Promise<OutreachItem> {
  const run = await loadRun(runId);
  const item = run?.outreach?.find((o) => o.id === itemId);
  if (!run || !item) throw new Error("Outreach item not found");
  const blocked = checkOutbound(item);
  if (blocked) throw new Error(blocked);
  if (item.status !== "sent") {
    item.status = "sent";
    item.sentAt = new Date().toISOString();
    await saveRun(run);
  }
  return item;
}

export function buildOutreach(
  items: Array<{ party: Party; subject: string; body: string }>,
  contacts: Run["contacts"],
): { kept: OutreachItem[]; dropped: string[] } {
  const kept: OutreachItem[] = [];
  const dropped: string[] = [];
  for (const it of items) {
    const blocked = checkOutbound(it);
    if (blocked) {
      dropped.push(`${it.party}: ${blocked}`);
      continue;
    }
    const contact = contacts?.find((c) => c.party === it.party);
    kept.push({
      id: `OUT-${kept.length + 1}`,
      party: it.party,
      from: OUTREACH_FROM,
      to: contact?.email ?? null,
      contactSource: contact?.sourceUrl ?? null,
      contactCached: contact?.cached,
      subject: it.subject,
      body: it.body,
      status: "draft",
    });
  }
  return { kept, dropped };
}
