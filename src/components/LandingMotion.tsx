"use client";

import { useEffect } from "react";

export default function LandingMotion() {
  useEffect(() => {
    const cleanups: (() => void)[] = [];

    // 1. Metric count-up animation when scrolled into view
    const metricNums = Array.from(document.querySelectorAll<HTMLElement>(".metric-num"));
    if (metricNums.length > 0) {
      const specs = [
        { prefix: "~", target: 3, suffix: " min" },
        { prefix: "", target: 53, suffix: "%" },
        { prefix: "", target: 100, suffix: "%" },
      ];
      let counted = false;
      const io = new IntersectionObserver(
        (entries) => {
          if (counted) return;
          if (entries.some((e) => e.isIntersecting)) {
            counted = true;
            const duration = 800;
            const start = performance.now();
            const tick = (now: number) => {
              const p = Math.min(1, (now - start) / duration);
              const eased = 1 - Math.pow(1 - p, 3);
              metricNums.forEach((node, idx) => {
                const s = specs[idx];
                if (!s) return;
                const val = Math.max(1, Math.round(s.target * eased));
                node.textContent = `${s.prefix}${val}${s.suffix}`;
              });
              if (p < 1) requestAnimationFrame(tick);
            };
            requestAnimationFrame(tick);
            io.disconnect();
          }
        },
        { threshold: 0.25 }
      );
      io.observe(metricNums[0]);
      cleanups.push(() => io.disconnect());
    }

    // 2. Seamless 60fps marquee loop for .ticker-track
    const tickerBand = document.querySelector<HTMLElement>(".ticker-band");
    const tickerTrack = document.querySelector<HTMLElement>(".ticker-track");
    if (tickerBand && tickerTrack) {
      let offset = 0;
      let paused = false;
      let inView = true;
      let lastTime = performance.now();
      let tRaf = 0;

      const stepTicker = (now: number) => {
        const dt = Math.min(0.05, (now - lastTime) / 1000);
        lastTime = now;
        if (!paused && inView) {
          const halfWidth = tickerTrack.scrollWidth / 2;
          if (halfWidth > 0) {
            offset = (offset + 52 * dt) % halfWidth;
            tickerTrack.style.transform = `translate3d(${-offset.toFixed(2)}px, 0, 0)`;
          }
        }
        tRaf = requestAnimationFrame(stepTicker);
      };

      const onEnter = () => { paused = true; };
      const onLeave = () => { paused = false; };
      const ioTicker = new IntersectionObserver(
        (entries) => { inView = entries.some((e) => e.isIntersecting); },
        { threshold: 0 }
      );
      ioTicker.observe(tickerBand);
      tickerBand.addEventListener("mouseenter", onEnter);
      tickerBand.addEventListener("mouseleave", onLeave);
      tRaf = requestAnimationFrame(stepTicker);

      cleanups.push(() => {
        cancelAnimationFrame(tRaf);
        ioTicker.disconnect();
        tickerBand.removeEventListener("mouseenter", onEnter);
        tickerBand.removeEventListener("mouseleave", onLeave);
      });
    }

    return () => {
      for (const fn of cleanups) fn();
    };
  }, []);

  return null;
}
