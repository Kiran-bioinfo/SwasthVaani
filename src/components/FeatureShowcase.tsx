"use client";

import { useState } from "react";
import {
  WaveformProvenance,
  RedFlagGate,
  ConfirmationGate,
} from "./Illustrations";

const ITEMS = [
  {
    id: "provenance",
    title: "Audio provenance",
    eyebrow: "Every fact traceable",
    description:
      "Tap any line in the English briefing to replay the exact seconds of her Kannada voice it came from. The original recording is never overwritten.",
    icon: (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
        <path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z" />
        <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
        <line x1="12" y1="19" x2="12" y2="22" />
      </svg>
    ),
    visual: <WaveformProvenance />,
  },
  {
    id: "safety",
    title: "Deterministic red flags",
    eyebrow: "Clinical safety",
    description:
      "Six emergency triggers — chest pain, breathlessness, fainting, bleeding, high fever, self-harm — are matched in Kannada and English by fixed rules, never by a model.",
    icon: (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
        <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z" />
        <path d="M8 12h2l1.5-3 2 6 1.5-3H17" />
      </svg>
    ),
    visual: <RedFlagGate />,
  },
  {
    id: "consent",
    title: "Voice confirmation gate",
    eyebrow: "Consent gate",
    description:
      "The care plan is read aloud in Kannada. The send button stays locked until she hears it and confirms with a single tap — no literacy test.",
    icon: (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
        <rect x="5" y="2" width="14" height="20" rx="2" />
        <path d="m9 12 2 2 4-4" />
      </svg>
    ),
    visual: <ConfirmationGate />,
  },
];

export default function FeatureShowcase() {
  const [active, setActive] = useState(0);
  const current = ITEMS[active];

  return (
    <div className="showcase-grid">
      <div className="showcase-visual">
        <div key={current.id} className="showcase-visual-inner">
          {current.visual}
        </div>
      </div>

      <div className="showcase-list">
        {ITEMS.map((item, idx) => {
          const isActive = idx === active;
          return (
            <button
              key={item.id}
              type="button"
              className={`showcase-item${isActive ? " active" : ""}`}
              onMouseEnter={() => setActive(idx)}
              onClick={() => setActive(idx)}
            >
              <div className="showcase-item-head">
                <span className="showcase-icon">{item.icon}</span>
                <span className="showcase-title">{item.title}</span>
              </div>
              {isActive ? (
                <p className="showcase-desc">{item.description}</p>
              ) : null}
            </button>
          );
        })}
      </div>
    </div>
  );
}
