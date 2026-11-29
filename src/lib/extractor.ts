import { isNegated } from "./redflags.ts";

export type ExtractedFact = {
  label: string;
  value: string;
  normalizedValue: string | null;
  source: "patient" | "inferred";
  confidence: number;
};

const CLAUSE_SPLIT_RE = /[\n,.;।\u0964!?/]+|\b(?:but|also)\b|(?:^|\s)ಆದರೆ(?=\s|$)/i;

type SymptomRule = {
  label: string;
  positiveValue: string;
  enGloss: string;
  negatedGloss: string;
  isComplaintCandidate: boolean;
  patterns: RegExp[];
};

const SYMPTOM_RULES: SymptomRule[] = [
  {
    label: "complaint",
    positiveValue: "stomach pain",
    enGloss: "I have stomach pain",
    negatedGloss: "No stomach pain",
    isComplaintCandidate: true,
    patterns: [
      /stomach\s*(?:pain|ache|hurt)/i,
      /abdominal\s*pain/i,
      /ಹೊಟ್ಟೆ[\s\u200c]*(?:ನೋವು|ಉರಿ)/,
      /ಒಟ್ಟೆ[\s\u200c]*ನೋವು/,
      /ಒಟ್ಟಿನೋ/,
    ],
  },
  {
    label: "headache",
    positiveValue: "headache",
    enGloss: "I have a headache",
    negatedGloss: "No headache",
    isComplaintCandidate: true,
    patterns: [/head\s*ache/i, /head\s+hurts?/i, /ತಲೆ[\s\u200c]*ನೋವು/, /ಹೆಡ್[\s\u200c]*ಏಕ್/],
  },
  {
    label: "back_pain",
    positiveValue: "back pain",
    enGloss: "Back pain",
    negatedGloss: "No back pain",
    isComplaintCandidate: true,
    patterns: [
      /\bback\b[^.!?]{0,28}\b(?:pain|ache|hurts?|sore)\b/i,
      /(?:ಬೆನ್ನು|ಸೊಂಟ)(?:[\s\S]{0,32}?(?:ನೋವು|ನೋಯ|ಚುಚ್ಚ))/,
    ],
  },
  {
    label: "leg_pain",
    positiveValue: "leg pain",
    enGloss: "Leg pain",
    negatedGloss: "No leg pain",
    isComplaintCandidate: true,
    patterns: [
      /\b(?:legs?|foot|feet)\b[^.!?]{0,28}\b(?:pain|ache|hurts?|sore)\b/i,
      /\bpain\s+in\s+(?:the\s+|my\s+)?legs?\b/i,
      /(?:ಕಾಲು|ಕಾಲ್|ಪಾದ)(?:[\s\S]{0,32}?(?:ನೋವು|ನೋಯ|ಚುಚ್ಚ|ಊತ))/,
    ],
  },
  {
    label: "joint_pain",
    positiveValue: "joint / knee pain",
    enGloss: "Joint or knee pain",
    negatedGloss: "No joint pain",
    isComplaintCandidate: true,
    patterns: [
      /\b(?:joint|knee|shoulder|neck|body)\b[^.!?]{0,24}\b(?:pain|ache|hurts?)\b/i,
      /(?:ಮಂಡಿ|ಕೀಲು|ಭುಜ|ಕುತ್ತಿಗೆ|ಮೈ[\s\u200c]*ಕೈ)(?:[\s\S]{0,28}?(?:ನೋವು|ನೋಯ))/,
    ],
  },
  {
    label: "pain_character",
    positiveValue: "pricking / needle-like pain",
    enGloss: "Needle-like pricking sensation",
    negatedGloss: "No pricking sensation",
    isComplaintCandidate: false,
    patterns: [/ಸೂಜಿ[\s\u200c]*ಚುಚ್ಚಿ/, /ಚುಚ್ಚುವ[\s\u200c]*ನೋವು/, /\blike\s+needles?\b/i, /\bpricking\b/i, /\btingling\b/i],
  },
  {
    label: "fever",
    positiveValue: "present",
    enGloss: "Fever present",
    negatedGloss: "No fever",
    isComplaintCandidate: true,
    patterns: [/\bfever\b/i, /ಜ್ವರ/, /ಜೊರ/, /ಮೈ[\s\u200c]*ಬಿಸಿ/, /ಫೀವರ್/],
  },
  {
    label: "vomiting",
    positiveValue: "present",
    enGloss: "Vomiting present",
    negatedGloss: "No vomiting",
    isComplaintCandidate: false,
    patterns: [/\bvomit(?:ing)?\b/i, /\bnausea\b/i, /ವಾಂತಿ/, /ವಾಕರಿಕೆ/, /ವಾಮಿಟಿಂಗ್/, /ವಾಮೀಟಿಂಗ್/],
  },
  {
    label: "cough",
    positiveValue: "present",
    enGloss: "Cough present",
    negatedGloss: "No cough",
    isComplaintCandidate: true,
    patterns: [/\bcough(?:ing)?\b/i, /ಕೆಮ್ಮು/],
  },
  {
    label: "cold",
    positiveValue: "nasal congestion / cold",
    enGloss: "Cold / runny nose",
    negatedGloss: "No cold",
    isComplaintCandidate: true,
    patterns: [/\b(?:cold|runny\s*nose)\b/i, /ನೆಗಡಿ/, /ಶೀತ/],
  },
  {
    label: "sore_throat",
    positiveValue: "throat pain",
    enGloss: "Sore throat",
    negatedGloss: "No throat pain",
    isComplaintCandidate: true,
    patterns: [/(?:sore|throat)\s*(?:throat|pain)/i, /ಗಂಟಲು[\s\u200c]*ನೋವು/],
  },
  {
    label: "loose_stools",
    positiveValue: "loose stools / diarrhea",
    enGloss: "Loose stools",
    negatedGloss: "No loose stools",
    isComplaintCandidate: true,
    patterns: [/loose\s*(?:stools?|motions?)/i, /diarrh?oea/i, /ಭೇದಿ/, /ಬೇಧಿ/],
  },
  {
    label: "dizziness",
    positiveValue: "dizziness / giddiness",
    enGloss: "Feeling dizzy",
    negatedGloss: "No dizziness",
    isComplaintCandidate: true,
    patterns: [/\b(?:dizz(?:y|iness)|gidd(?:y|iness)|vertigo)\b/i, /ತಲೆ[\s\u200c]*ಸುತ್ತು/],
  },
  {
    label: "weakness",
    positiveValue: "weakness / fatigue",
    enGloss: "Feeling weak / tired",
    negatedGloss: "No weakness",
    isComplaintCandidate: false,
    patterns: [/\b(?:weak(?:ness)?|fatigue|tired)\b/i, /ಸುಸ್ತು/, /ನಿಶಕ್ತಿ/],
  },
];

const DURATION_PATTERNS: { re: RegExp; value: string; norm: string }[] = [
  { re: /(?:ಒಂದು|1|\bone\b)\s*(?:ದಿನ|day)/i, value: "one day", norm: "P1D" },
  { re: /(?:ಎರಡು|2|\btwo\b)\s*(?:ದಿನ|days?)/i, value: "two days", norm: "P2D" },
  { re: /(?:ಮೂರು|3|\bthree\b)\s*(?:ದಿನ|days?)/i, value: "three days", norm: "P3D" },
  { re: /(?:ನಾಲ್ಕು|4|\bfour\b)\s*(?:ದಿನ|days?)/i, value: "four days", norm: "P4D" },
  { re: /(?:ಐದು|5|\bfive\b)\s*(?:ದಿನ|days?)/i, value: "five days", norm: "P5D" },
  { re: /(?:ಆರು|6|\bsix\b)\s*(?:ದಿನ|days?)/i, value: "six days", norm: "P6D" },
  { re: /(?:ಏಳು|7|\bseven\b)\s*(?:ದಿನ|days?)/i, value: "seven days", norm: "P7D" },
  { re: /(?:ಒಂದು|1|\bone\b)\s*(?:ವಾರ|week)/i, value: "one week", norm: "P1W" },
  { re: /(?:ಎರಡು|2|\btwo\b)\s*(?:ವಾರ|weeks?)/i, value: "two weeks", norm: "P2W" },
  { re: /ನಿನ್ನೆಯಿಂದ|since\s+yesterday/i, value: "since yesterday", norm: "P1D" },
  { re: /ಬೆಳಿಗ್ಗೆಯಿಂದ|since\s+morning/i, value: "since morning", norm: "PT8H" },
  { re: /ರಾತ್ರಿಯಿಂದ|since\s+last\s+night/i, value: "since last night", norm: "PT12H" },
];

const AGGRAVATING_PATTERNS: { re: RegExp; value: string; norm: string }[] = [
  {
    re: /ತಿಂದ[\s\u200c]*ಮೇಲೆ[\s\u200c]*(?:ಜಾಸ್ತಿ|ಹೆಚ್ಚು)|ಊಟ[\s\u200c]*(?:ಮಾಡಿದ[\s\u200c]*)?ನಂತರ|(?:worse|increases?)\s+after\s+(?:eating|a\s+meal|meals?|food)|pain\s+after\s+eating/i,
    value: "worse after eating",
    norm: "postprandial",
  },
  {
    re: /ಬರಿ[\s\u200c]*ಹೊಟ್ಟೆ|empty\s+stomach/i,
    value: "worse on empty stomach",
    norm: "fasting",
  },
  {
    re: /ರಾತ್ರಿ[\s\u200c]*(?:ಜಾಸ್ತಿ|ಹೆಚ್ಚು)|worse\s+at\s+night/i,
    value: "worse at night",
    norm: "nocturnal",
  },
];

const MEDICINE_PATTERNS: { re: RegExp; value: string; norm: string }[] = [
  {
    re: /(?:ಸಕ್ಕರೆ|ಶುಗರ್|ಮಧುಮೇಹದ)[\s\u200c]*(?:ಟ್ಯಾಬ್ಲೆಟ್|ಕ್ಯಾಬ್ಲೆಟ್|ಮಾತ್ರೆ)|(?:sugar|diabetes)\s*(?:tablet|medicine|pill)s?|metformin/i,
    value: "sugar tablet",
    norm: "metformin (unconfirmed)",
  },
  {
    re: /(?:ಬಿಪಿ|ರಕ್ತದೊತ್ತಡದ)[\s\u200c]*(?:ಟ್ಯಾಬ್ಲೆಟ್|ಮಾತ್ರೆ)|\bbp\s*(?:tablet|medicine|pill)s?|amlodipine|telmisartan/i,
    value: "BP tablet",
    norm: "antihypertensive",
  },
  {
    re: /ಪ್ಯಾರಸಿಟಮಾಲ್|ಡೋಲೋ|paracetamol|dolo/i,
    value: "paracetamol",
    norm: "paracetamol",
  },
  {
    re: /ಓಆರ್[\s\u200c]*ಎಸ್|\bors\b/i,
    value: "ORS",
    norm: "oral rehydration salts",
  },
];

export function extractClinicalFacts(
  kn: string,
  en: string,
  kind: string = "answer",
): ExtractedFact[] {
  const results: ExtractedFact[] = [];
  const seen = new Set<string>();

  const push = (fact: ExtractedFact) => {
    const key = `${fact.label}::${fact.value.toLowerCase()}`;
    if (!seen.has(key)) {
      seen.add(key);
      results.push(fact);
    }
  };

  const knClauses = (kn || "").split(CLAUSE_SPLIT_RE).map((s) => s.trim()).filter(Boolean);
  const enClauses = (en || "").split(CLAUSE_SPLIT_RE).map((s) => s.trim()).filter(Boolean);
  const allClauses = [...knClauses, ...enClauses];
  const combined = `${kn || ""} ${en || ""}`.trim();

  let hasComplaint = false;

  for (const rule of SYMPTOM_RULES) {
    const matchedClauses = allClauses.filter((c) => rule.patterns.some((p) => p.test(c)));
    if (matchedClauses.length === 0) continue;

    const negated = matchedClauses.every((c) => isNegated(c));
    if (negated) {
      const negLabel = rule.label === "complaint" ? "stomach_pain" : rule.label;
      push({
        label: negLabel,
        value: "none",
        normalizedValue: "negated",
        source: "patient",
        confidence: 0.91,
      });
    } else {
      const isInferred = rule.label === "pain_character";
      const label = !hasComplaint && rule.isComplaintCandidate && kind === "complaint"
        ? "complaint"
        : rule.label;
      if (label === "complaint") hasComplaint = true;
      push({
        label,
        value: rule.label === "complaint" || label === "complaint"
          ? (rule.positiveValue === "present" ? rule.label.replace(/_/g, " ") : rule.positiveValue)
          : rule.positiveValue,
        normalizedValue: rule.positiveValue,
        source: isInferred ? "inferred" : "patient",
        confidence: isInferred ? 0.86 : 0.92,
      });
    }
  }

  let matchedDuration = false;
  for (const d of DURATION_PATTERNS) {
    if (d.re.test(combined)) {
      push({
        label: "duration",
        value: d.value,
        normalizedValue: d.norm,
        source: "patient",
        confidence: 0.92,
      });
      matchedDuration = true;
      break;
    }
  }
  if (!matchedDuration) {
    elseMatchDurationGeneric(combined, push);
  }

  for (const ag of AGGRAVATING_PATTERNS) {
    if (ag.re.test(combined)) {
      push({
        label: "aggravating_factor",
        value: ag.value,
        normalizedValue: ag.norm,
        source: "inferred",
        confidence: 0.82,
      });
    }
  }

  for (const med of MEDICINE_PATTERNS) {
    if (med.re.test(combined)) {
      push({
        label: "current_medicine",
        value: med.value,
        normalizedValue: med.norm,
        source: "patient",
        confidence: 0.80,
      });
    }
  }

  if (
    kind === "confirmation" &&
    /(?:ಹೌದು|ಅರ್ಥ[\s\u200c]*ಆಯಿತು|ಸರಿ|\byes\b|\bunderstood\b)/i.test(combined) &&
    !isNegated(combined)
  ) {
    push({
      label: "confirmation",
      value: "patient confirmed understanding",
      normalizedValue: "confirmed",
      source: "patient",
      confidence: 0.94,
    });
  }

  if (results.length === 0) {
    const summary = cleanFallbackStatement(en) || cleanFallbackStatement(kn);
    if (summary) {
      const fallbackLabel =
        kind === "complaint"
          ? "complaint"
          : kind === "followup"
            ? "followup_response"
            : kind === "confirmation"
              ? "confirmation"
              : "patient_statement";
      push({
        label: fallbackLabel,
        value: summary,
        normalizedValue: null,
        source: "patient",
        confidence: 0.85,
      });
    }
  }

  return results;
}

function elseMatchDurationGeneric(
  combined: string,
  push: (fact: ExtractedFact) => void,
) {
  const m = /\b(\d+)\s*(days?|weeks?|months?|hours?)\b/i.exec(combined)
    || /(\d+)\s*(ದಿನ|ವಾರ|ತಿಂಗಳು|ಗಂಟೆ)/.exec(combined);
  if (!m) return;
  const num = m[1];
  const unitRaw = m[2].toLowerCase();
  const unitEn =
    unitRaw === "ದಿನ" || unitRaw.startsWith("day")
      ? Number(num) === 1 ? "day" : "days"
      : unitRaw === "ವಾರ" || unitRaw.startsWith("week")
        ? Number(num) === 1 ? "week" : "weeks"
        : unitRaw === "ತಿಂಗಳು" || unitRaw.startsWith("month")
          ? Number(num) === 1 ? "month" : "months"
          : Number(num) === 1 ? "hour" : "hours";
  push({
    label: "duration",
    value: `${num} ${unitEn}`,
    normalizedValue: `P${num}${unitEn[0].toUpperCase()}`,
    source: "patient",
    confidence: 0.9,
  });
}

function cleanFallbackStatement(text: string | null | undefined): string {
  if (!text) return "";
  const trimmed = text.replace(/\s+/g, " ").trim();
  if (!trimmed || /^[-_.\s]+$/.test(trimmed) || /(.)\1{6,}/.test(trimmed)) {
    return "";
  }
  return trimmed.length > 140 ? `${trimmed.slice(0, 137)}...` : trimmed;
}

export function fallbackKannadaToEnglish(kn: string): string {
  const s = (kn || "").trim();
  if (!s) return "";
  const parts: string[] = [];
  const clauses = s.split(/[,.।!?]+/).map((c) => c.trim()).filter(Boolean);

  for (const clause of clauses) {
    const neg = isNegated(clause);
    let matched = false;
    for (const r of SYMPTOM_RULES) {
      if (r.patterns.some((p) => p.test(clause))) {
        parts.push(neg ? r.negatedGloss : r.enGloss);
        matched = true;
      }
    }
    for (const d of DURATION_PATTERNS) {
      if (d.re.test(clause)) {
        parts.push(`Duration: ${d.value}`);
        matched = true;
        break;
      }
    }
    for (const ag of AGGRAVATING_PATTERNS) {
      if (ag.re.test(clause)) {
        parts.push(`Worse ${ag.value.replace(/^worse\s+/i, "")}`);
        matched = true;
        break;
      }
    }
    for (const med of MEDICINE_PATTERNS) {
      if (med.re.test(clause)) {
        parts.push(`Taking ${med.value}`);
        matched = true;
      }
    }
    if (!matched && /(?:ಹೌದು|ಅರ್ಥ[\s\u200c]*ಆಯಿತು)/.test(clause) && !neg) {
      parts.push("Yes, I understood");
    }
  }

  return Array.from(new Set(parts)).join(". ") + (parts.length > 0 ? "." : "");
}
