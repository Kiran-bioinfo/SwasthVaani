export const INBOX_ACTION_STATUSES = ["seen", "called", "closed"] as const;
export type InboxActionStatus = (typeof INBOX_ACTION_STATUSES)[number];

export function canSendCarePlan(
  plan: { confirmed_by_patient?: boolean | null } | null | undefined,
): boolean {
  return Boolean(plan && plan.confirmed_by_patient === true);
}

export function canEditCarePlan(visitStatus: string | null | undefined): boolean {
  return Boolean(visitStatus) && visitStatus !== "sent" && visitStatus !== "closed";
}

export function isFactActive(fact: { amended_at?: string | Date | null }): boolean {
  return fact.amended_at == null;
}

export function buildPostSendAmendment(
  originalFact: {
    id: string;
    visit_id: string;
    utterance_id: string | null;
    label: string;
    source: string;
    is_red_flag?: boolean;
    amended_at?: string | Date | null;
  },
  nextValue: string,
  actorId: string,
) {
  if (originalFact.amended_at != null) {
    throw new Error("Cannot amend an already superseded fact");
  }
  if (originalFact.is_red_flag) {
    throw new Error("Red flag facts cannot be amended");
  }
  const trimmed = nextValue.trim();
  if (!trimmed) {
    throw new Error("Amended value cannot be empty");
  }
  return {
    replacement: {
      visit_id: originalFact.visit_id,
      utterance_id: originalFact.utterance_id,
      label: originalFact.label,
      value: trimmed,
      source: originalFact.source,
      doctor_edited: true,
      amended_of: originalFact.id,
      amended_at: null,
    },
    originalUpdate: {
      amended_by: actorId,
      amendment_reason: "edited after send",
    },
  };
}

export function isValidInboxStatus(status: string): status is InboxActionStatus {
  return (INBOX_ACTION_STATUSES as readonly string[]).includes(status);
}

export function isValidInboxTransition(fromStatus: string, toStatus: string): boolean {
  if (!isValidInboxStatus(toStatus)) return false;
  if (fromStatus === "closed") return false;
  if (toStatus === "seen") return fromStatus === "new";
  if (toStatus === "called") return fromStatus === "seen" || fromStatus === "new";
  return true;
}
