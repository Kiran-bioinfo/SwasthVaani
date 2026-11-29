import test from "node:test";
import assert from "node:assert/strict";
import {
  buildPostSendAmendment,
  canEditCarePlan,
  canSendCarePlan,
  isFactActive,
  isValidInboxStatus,
  isValidInboxTransition,
} from "../src/lib/invariants.ts";

test("canSendCarePlan requires an existing, patient-confirmed care plan", () => {
  assert.equal(canSendCarePlan(null), false);
  assert.equal(canSendCarePlan(undefined), false);
  assert.equal(canSendCarePlan({ confirmed_by_patient: false }), false);
  assert.equal(canSendCarePlan({ confirmed_by_patient: null }), false);
  assert.equal(canSendCarePlan({ confirmed_by_patient: true }), true);
});

test("canEditCarePlan blocks edits once a visit is sent or closed", () => {
  assert.equal(canEditCarePlan("draft"), true);
  assert.equal(canEditCarePlan("recording"), true);
  assert.equal(canEditCarePlan("review"), true);
  assert.equal(canEditCarePlan("awaiting_confirm"), true);
  assert.equal(canEditCarePlan("sent"), false);
  assert.equal(canEditCarePlan("closed"), false);
  assert.equal(canEditCarePlan(null), false);
  assert.equal(canEditCarePlan(undefined), false);
});

test("isFactActive and buildPostSendAmendment preserve active replacement row (amended_at === null)", () => {
  assert.equal(isFactActive({ amended_at: null }), true);
  assert.equal(isFactActive({ amended_at: "2026-11-28T10:00:00Z" }), false);

  const original = {
    id: "11111111-1111-1111-1111-111111111111",
    visit_id: "22222222-2222-2222-2222-222222222222",
    utterance_id: "33333333-3333-3333-3333-333333333333",
    label: "duration",
    source: "patient",
    is_red_flag: false,
    amended_at: null,
  };

  const amendment = buildPostSendAmendment(original, "  four days  ", "44444444-4444-4444-4444-444444444444");
  assert.equal(amendment.replacement.amended_of, original.id);
  assert.equal(amendment.replacement.amended_at, null);
  assert.equal(isFactActive(amendment.replacement), true);
  assert.equal(amendment.replacement.value, "four days");
  assert.equal(amendment.originalUpdate.amendment_reason, "edited after send");

  assert.throws(
    () => buildPostSendAmendment({ ...original, amended_at: "2026-11-28T10:00:00Z" }, "five days", "doc"),
    /superseded/,
  );
  assert.throws(
    () => buildPostSendAmendment({ ...original, is_red_flag: true }, "edited", "doc"),
    /Red flag/,
  );
  assert.throws(
    () => buildPostSendAmendment(original, "   ", "doc"),
    /empty/,
  );
});

test("inbox status validation and transitions enforce valid states", () => {
  assert.equal(isValidInboxStatus("seen"), true);
  assert.equal(isValidInboxStatus("called"), true);
  assert.equal(isValidInboxStatus("closed"), true);
  assert.equal(isValidInboxStatus("new"), false);
  assert.equal(isValidInboxStatus("deleted"), false);

  assert.equal(isValidInboxTransition("new", "seen"), true);
  assert.equal(isValidInboxTransition("new", "called"), true);
  assert.equal(isValidInboxTransition("seen", "called"), true);
  assert.equal(isValidInboxTransition("seen", "seen"), false);
  assert.equal(isValidInboxTransition("called", "seen"), false);
  assert.equal(isValidInboxTransition("called", "closed"), true);
  assert.equal(isValidInboxTransition("closed", "seen"), false);
});
