/**
 * Deterministic red flags. No model decides these, because a missed
 * emergency is not a model error, it is a design error.
 */
const RULES: { rule: string; label: string; patterns: RegExp[] }[] = [
  {
    rule: "chest_pain",
    label: "Chest pain",
    patterns: [/chest pain/i, /ಎದೆ ನೋವು/, /ಛಾತಿ.*ದರ್ದ್/],
  },
  {
    rule: "breathlessness",
    label: "Breathlessness",
    patterns: [/breathless/i, /short(ness)? of breath/i, /ಉಸಿರಾಟ/, /ಉಸಿರು/],
  },
  {
    rule: "fainting",
    label: "Fainting or unconscious",
    patterns: [/faint/i, /unconscious/i, /ಪ್ರಜ್ಞೆ ತಪ್ಪ/, /ಮೂರ್ಛೆ/],
  },
  {
    rule: "bleeding",
    label: "Bleeding",
    patterns: [/bleeding/i, /blood in/i, /ರಕ್ತ/],
  },
  {
    rule: "high_fever",
    label: "Very high fever",
    patterns: [/high fever/i, /fever.*(104|105)/, /ತೀವ್ರ ಜ್ವರ/],
  },
  {
    rule: "suicidal",
    label: "Self harm risk",
    patterns: [/suicid/i, /kill myself/i, /ಆತ್ಮಹತ್ಯೆ/],
  },
];

export type Flag = { rule: string; label: string };

export function detectRedFlags(...texts: (string | null | undefined)[]): Flag[] {
  const haystack = texts.filter(Boolean).join("\n");
  if (!haystack) return [];
  return RULES.filter((r) => r.patterns.some((p) => p.test(haystack))).map((r) => ({
    rule: r.rule,
    label: r.label,
  }));
}

export function isNegated(value: string | null | undefined) {
  if (!value) return false;
  return /\b(no|none|nil|denies|not)\b|ಇಲ್ಲ|ಆಗಿಲ್ಲ/i.test(value);
}
