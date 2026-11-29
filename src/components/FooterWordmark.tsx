"use client";

import { useEffect, useRef, useState } from "react";

const WORD = "SwasthVaani";
const LETTERS = WORD.split("");

export default function FooterWordmark() {
  const wrapRef = useRef<HTMLDivElement>(null);
  const [mounted, setMounted] = useState(false);
  const [visible, setVisible] = useState(false);
  const [entered, setEntered] = useState(false);
  const [hovered, setHovered] = useState<number | null>(null);
  const [waveTick, setWaveTick] = useState(0);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced) {
      setVisible(true);
      setEntered(true);
      return;
    }

    setMounted(true);

    let enterTimer: ReturnType<typeof setTimeout> | undefined;

    // Scroll-reveal stagger
    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setVisible(true);
            enterTimer = setTimeout(() => setEntered(true), 950);
            io.disconnect();
          }
        }
      },
      { threshold: 0.15 }
    );
    io.observe(el);

    // Subtle cursor parallax anchored to the parent footer
    const footer = el.closest("footer");
    if (!footer) {
      return () => {
        io.disconnect();
        if (enterTimer) clearTimeout(enterTimer);
      };
    }

    const onMove = (e: MouseEvent) => {
      const rect = footer.getBoundingClientRect();
      const nx = (e.clientX - rect.left) / rect.width - 0.5; // -0.5..0.5
      const ny = (e.clientY - rect.top) / rect.height - 0.5;
      el.style.setProperty("--wm-x", `${(-nx * 22).toFixed(2)}px`);
      el.style.setProperty("--wm-y", `${(-ny * 10).toFixed(2)}px`);
    };

    const onLeave = () => {
      el.style.setProperty("--wm-x", "0px");
      el.style.setProperty("--wm-y", "0px");
    };

    footer.addEventListener("mousemove", onMove, { passive: true });
    footer.addEventListener("mouseleave", onLeave);

    return () => {
      io.disconnect();
      if (enterTimer) clearTimeout(enterTimer);
      footer.removeEventListener("mousemove", onMove);
      footer.removeEventListener("mouseleave", onLeave);
    };
  }, []);

  const ready = !mounted || visible;

  return (
    <div
      ref={wrapRef}
      className={`footer-wordmark-wrap${ready ? " is-visible" : ""}${mounted && !entered ? " is-entering" : ""}`}
      aria-label={WORD}
    >
      <div
        key={waveTick}
        className={`footer-wordmark${waveTick > 0 ? " is-rippling" : ""}`}
        onMouseLeave={() => setHovered(null)}
      >
        {LETTERS.map((char, idx) => {
          const dist = hovered === null ? 99 : Math.abs(hovered - idx);
          const stateClass =
            dist === 0
              ? " is-hovered"
              : dist === 1
                ? " is-neighbor"
                : "";

          return (
            <span
              key={idx}
              className={`footer-wordmark-char${stateClass}`}
              style={{ "--i": idx } as React.CSSProperties}
              onMouseEnter={() => setHovered(idx)}
              onClick={() => setWaveTick((t) => t + 1)}
            >
              {char}
            </span>
          );
        })}
      </div>
    </div>
  );
}
