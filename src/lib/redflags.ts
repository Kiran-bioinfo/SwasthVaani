/**
 * Deterministic red flags. No model decides these, because a missed
 * emergency is not a model error, it is a design error.
 */
export const RULES = [
  {
    rule: "chest_pain",
    label: "Chest pain",
    knExample: "ಎದೆ ನೋವು",
    patterns: [/chest pain/i, /ಎದೆ ನೋವು/, /ಛಾತಿ.*ದರ್ದ್/],
  },
  {
    rule: "breathlessness",
    label: "Breathlessness",
    knExample: "ಉಸಿರಾಟದ ತೊಂದರೆ",
    patterns: [/breathless/i, /short(ness)? of breath/i, /ಉಸಿರಾಟ/, /ಉಸಿರು/],
  },
  {
    rule: "fainting",
    label: "Fainting or unconscious",
    knExample: "ಮೂರ್ಛೆ",
    patterns: [/faint/i, /unconscious/i, /ಪ್ರಜ್ಞೆ ತಪ್ಪ/, /ಮೂರ್ಛೆ/],
  },
  {
    rule: "bleeding",
    label: "Bleeding",
    knExample: "ರಕ್ತಸ್ರಾವ",
    patterns: [/bleeding/i, /blood in/i, /ರಕ್ತ/],
  },
  {
    rule: "high_fever",
    label: "Very high fever",
    knExample: "ತೀವ್ರ ಜ್ವರ",
    patterns: [
      /high fever/i,
      /fever.*(104|105)/i,
      /\b(104|105)(?:\.\d+)?\s*°?\s*[fF]?\s*fever\b/i,
      /ತೀವ್ರ ಜ್ವರ/,
    ],
  },
  {
    rule: "suicidal",
    label: "Self harm risk",
    knExample: "ಸ್ವಯಂ ಹಾನಿ",
    patterns: [/suicid/i, /kill myself/i, /self[- ]?harm/i, /ಆತ್ಮಹತ್ಯೆ/, /ಸ್ವಯಂ[\s\u200c]*ಹಾನಿ/],
  },
] as const;

export type Flag = { rule: string; label: string };

const CLAUSE_SPLIT_RE =
  /[\n,.;।\u0964!?/]+|\b(?:but|however|yet|though|although)\b|(?:^|\s)ಆದರೆ(?=\s|$)/i;
const AUX_BEFORE_NOT_RE =
  /\b(?:is|am|are|was|were|be|been|being|do|does|did|has|have|had|can|could|will|would|shall|should|may|might|must)\s*$/i;
const ABSENCE_AFTER_NOT_RE =
  /^(?:present|there|seen|noted|reported|found|detected|observed|confirmed|experienced|felt|occurring|happening|active|anymore|any|now|yet|at\s+all|really|true|so)\b/i;

function stripTrailingExclusions(clause: string): string {
  let s = clause.replace(/\bwithout\b[\s\S]*$/i, "").trim();
  const notMatch = /\bnot\b([\s\S]*)$/i.exec(s);
  if (notMatch) {
    const before = s.slice(0, notMatch.index).trim();
    const after = notMatch[1].trim();
    if (
      before.length > 0 &&
      after.length > 0 &&
      !AUX_BEFORE_NOT_RE.test(before) &&
      !ABSENCE_AFTER_NOT_RE.test(after)
    ) {
      s = before;
    }
  }
  return s;
}

export function detectRedFlags(...texts: (string | null | undefined)[]): Flag[] {
  const clauses = texts
    .filter((t): t is string => Boolean(t))
    .flatMap((t) => t.split(CLAUSE_SPLIT_RE))
    .map((c) => stripTrailingExclusions(c.trim()))
    .filter((c) => c.length > 0 && !isNegated(c));
  if (clauses.length === 0) return [];
  return RULES.filter((r) => r.patterns.some((p) => clauses.some((c) => p.test(c)))).map((r) => ({
    rule: r.rule,
    label: r.label,
  }));
}

export function isNegated(value: string | null | undefined) {
  if (!value) return false;
  return /\b(no|none|nil|denies|not|without)\b|(?:ಇಲ್ಲ|ಆಗಿಲ್ಲ|ಿಲ್ಲ)(?:[ಾೇೋ]|ವ[ೇೆೋ])?(?![\u0C80-\u0CFF])/i.test(
    value,
  );
}
