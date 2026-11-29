import test from "node:test";
import assert from "node:assert/strict";
import { RULES, detectRedFlags, isNegated } from "../src/lib/redflags.ts";

test("RULES exposes the 6 canonical deterministic rules", () => {
  assert.deepEqual(
    RULES.map((r) => r.rule),
    ["chest_pain", "breathlessness", "fainting", "bleeding", "high_fever", "suicidal"],
  );
});

test("detectRedFlags matches positive English and Kannada triggers including ಸ್ವಯಂ ಹಾನಿ", () => {
  assert.deepEqual(
    detectRedFlags("ಎದೆ ನೋವು ಇದೆ").map((f) => f.rule),
    ["chest_pain"],
  );
  assert.deepEqual(
    detectRedFlags("ಸ್ವಯಂ ಹಾನಿ ಯೋಚನೆ ಇದೆ").map((f) => f.rule),
    ["suicidal"],
  );
  assert.deepEqual(
    detectRedFlags("Patient reports self-harm thoughts and shortness of breath").map((f) => f.rule),
    ["breathlessness", "suicidal"],
  );
  assert.deepEqual(
    detectRedFlags("Fainted at home; blood in sputum").map((f) => f.rule),
    ["fainting", "bleeding"],
  );
});

test("detectRedFlags skips negated Kannada and English clauses", () => {
  assert.deepEqual(detectRedFlags("ಎದೆ ನೋವು ಇಲ್ಲ"), []);
  assert.deepEqual(detectRedFlags("ವಾಂತಿ ಆಗಿಲ್ಲ. ಜ್ವರ ಇಲ್ಲ. ರಕ್ತ ಬಂದಿಲ್ಲ."), []);
  assert.deepEqual(detectRedFlags("No chest pain, no bleeding"), []);
  assert.deepEqual(detectRedFlags("Patient denies chest pain; without breathlessness; nil suicidal thoughts"), []);
  assert.equal(isNegated("without chest pain"), true);
  assert.equal(isNegated("ಎದೆ ನೋವು ಇದೆ"), false);
});

test("detectRedFlags handles mixed positive and negated clauses without splitting Kannada words", () => {
  assert.deepEqual(
    detectRedFlags("No chest pain, fever 104").map((f) => f.rule),
    ["high_fever"],
  );
  assert.deepEqual(
    detectRedFlags("ಎದೆ ನೋವು ಇಲ್ಲ, ಆದರೆ ಉಸಿರಾಟದ ತೊಂದರೆ ಇದೆ").map((f) => f.rule),
    ["breathlessness"],
  );
  assert.deepEqual(
    detectRedFlags("Patient denies chest pain but has breathlessness").map((f) => f.rule),
    ["breathlessness"],
  );
  assert.deepEqual(
    detectRedFlags("ಎದೆ ನೋವು ಇದೆ ಆದರೆ ಜ್ವರ ಇಲ್ಲ").map((f) => f.rule),
    ["chest_pain"],
  );
  assert.deepEqual(
    detectRedFlags("ಉಸಿರಾಟದ ತೊಂದರೆ ಇಲ್ಲ ಆದರೆ ಎದೆ ನೋವು ಇದೆ").map((f) => f.rule),
    ["chest_pain"],
  );
  assert.deepEqual(
    detectRedFlags("no chest pain / bleeding").map((f) => f.rule),
    ["bleeding"],
  );
});

test("detectRedFlags handles without/not scoping, Kannada suffixes, ZWNJ, and 104 fever", () => {
  assert.deepEqual(
    detectRedFlags("chest pain without sweating").map((f) => f.rule),
    ["chest_pain"],
  );
  assert.deepEqual(detectRedFlags("fever without chest pain"), []);
  assert.deepEqual(detectRedFlags("without bleeding"), []);

  assert.deepEqual(
    detectRedFlags("I have chest pain not leg pain").map((f) => f.rule),
    ["chest_pain"],
  );
  assert.deepEqual(detectRedFlags("chest pain not present"), []);
  assert.deepEqual(detectRedFlags("chest pain is not present"), []);
  assert.deepEqual(detectRedFlags("not experiencing bleeding"), []);
  assert.deepEqual(detectRedFlags("Patient not having chest pain"), []);
  assert.deepEqual(detectRedFlags("bleeding not reported"), []);

  assert.deepEqual(detectRedFlags("ರಕ್ತ ಬಂದಿಲ್ಲಾ"), []);
  assert.deepEqual(detectRedFlags("ರಕ್ತ ಬಂದಿಲ್ಲವೇ"), []);
  assert.deepEqual(detectRedFlags("ಜ್ವರ ಇಲ್ಲಾ. ವಾಂತಿ ಆಗಿಲ್ಲವೇ."), []);
  assert.deepEqual(
    detectRedFlags("ಉಸಿರಾಟದ ತೊಂದರೆ ಇದೆ").map((f) => f.rule),
    ["breathlessness"],
  );

  assert.deepEqual(
    detectRedFlags("ಸ್ವಯಂ\u200cಹಾನಿ").map((f) => f.rule),
    ["suicidal"],
  );
  assert.deepEqual(
    detectRedFlags("104 fever").map((f) => f.rule),
    ["high_fever"],
  );
  assert.deepEqual(
    detectRedFlags("104°F fever").map((f) => f.rule),
    ["high_fever"],
  );
});

test("detectRedFlags deduplicates repeated matches across multiple transcript segments", () => {
  const flags = detectRedFlags("Chest pain since morning", "Severe chest pain, high fever");
  assert.deepEqual(
    flags.map((f) => f.rule),
    ["chest_pain", "high_fever"],
  );
});
