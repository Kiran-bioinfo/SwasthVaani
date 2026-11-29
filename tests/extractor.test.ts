import test from "node:test";
import assert from "node:assert/strict";
import { extractClinicalFacts, fallbackKannadaToEnglish } from "../src/lib/extractor.ts";

test("extractClinicalFacts extracts complaint, duration, aggravating factor, and medicine from Kannada + English", () => {
  const kn = "ನನಗೆ ಹೊಟ್ಟೆ ನೋವು ಇದೆ, ಮೂರು ದಿನ ಆಯಿತು. ತಿಂದ ಮೇಲೆ ಜಾಸ್ತಿ ಆಗುತ್ತೆ. ಸಕ್ಕರೆ ಟ್ಯಾಬ್ಲೆಟ್ ತಗೊಳ್ತಿದ್ದೀನಿ.";
  const en = "I have stomach pain, it has been three days. It gets worse after eating. I am taking sugar tablets.";
  const facts = extractClinicalFacts(kn, en, "complaint");

  assert.ok(facts.some((f) => f.label === "complaint" && f.value === "stomach pain"));
  assert.ok(facts.some((f) => f.label === "duration" && f.value === "three days"));
  assert.ok(facts.some((f) => f.label === "aggravating_factor" && f.value === "worse after eating" && f.source === "inferred"));
  assert.ok(facts.some((f) => f.label === "current_medicine" && f.value === "sugar tablet"));
});

test("extractClinicalFacts handles negated Kannada follow-up symptoms accurately", () => {
  const facts = extractClinicalFacts("ವಾಂತಿ ಆಗಿಲ್ಲ. ಜ್ವರ ಇಲ್ಲ.", "No vomiting. No fever.", "followup");
  assert.ok(facts.some((f) => f.label === "vomiting" && f.value === "none" && f.normalizedValue === "negated"));
  assert.ok(facts.some((f) => f.label === "fever" && f.value === "none" && f.normalizedValue === "negated"));
});

test("extractClinicalFacts creates a fallback statement fact for free-form clinical speech and rejects noise", () => {
  const valid = extractClinicalFacts("ನನ್ನ ಕಣ್ಣು ಕೆಂಪಾಗಿದೆ", "My left eye has turned red", "complaint");
  assert.equal(valid.length, 1);
  assert.equal(valid[0].label, "complaint");
  assert.equal(valid[0].value, "My left eye has turned red");

  const noise = extractClinicalFacts("-e----------------------", "", "complaint");
  assert.equal(noise.length, 0);
});

test("fallbackKannadaToEnglish produces clinical English when neural translation is offline", () => {
  const en = fallbackKannadaToEnglish("ನನಗೆ ಹೊಟ್ಟೆ ನೋವು ಇದೆ, ಮೂರು ದಿನ ಆಯಿತು. ಜ್ವರ ಇಲ್ಲ.");
  assert.match(en, /stomach pain/i);
  assert.match(en, /three days/i);
  assert.match(en, /No fever/i);

  const dialectFacts = extractClinicalFacts(
    "ನಮಸ್ಕಾರ ಡಾಕ್ಟರ್ ಆಶೀರ್ ಕಿರಾಣದ ನಮ್ಮ ಒಟ್ಟಿನೋ ಇದೆ ತಿನ್ನೋ ಇದೆ ವಾಮೀಟಿಂಗ್ ಆಗ್ತಾವೆ",
    "",
    "complaint",
  );
  assert.ok(dialectFacts.some((f) => f.label === "complaint" && f.value === "stomach pain"));
  assert.ok(dialectFacts.some((f) => f.label === "vomiting" && f.value === "present"));

  const lakshmiFacts = extractClinicalFacts(
    "ಹಲೋ ಡಾಕ್ಟರ್. ನನ್ನ ಹೆಸರು ಲಕ್ಷ್ಮಿ. ನನಗೆ ಬೆನ್ನು ಮತ್ತು ಕಾಲು ಸೂಜಿ ಚುಚ್ಚಿದಂತೆ ನೋವು ಇದೆ.",
    "Hello Doctor. My name is Lakshmi. My back and leg hurt like needles.",
    "complaint",
  );
  assert.ok(lakshmiFacts.some((f) => f.label === "complaint" && f.value === "back pain"));
  assert.ok(lakshmiFacts.some((f) => f.label === "leg_pain" && f.value === "leg pain"));
  assert.ok(lakshmiFacts.some((f) => f.label === "pain_character" && f.value === "pricking / needle-like pain"));
});
