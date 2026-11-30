"use client";

import { useEffect, useRef } from "react";

export default function FooterWaveform() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const footer = canvas.closest("footer") ?? canvas;

    let width = 0;
    let height = 96;
    let dpr = 1;
    let rafId = 0;
    let inView = false;
    let pointerNorm = -1; // 0..1 when hovering footer, -1 when idle
    let smoothFocus = 0.68; // Smoothly tracks either cursor or autonomous wave packet

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      width = Math.max(1, rect.width);
      height = Math.max(64, rect.height);
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const draw = (timeMs: number) => {
      const t = timeMs * 0.001;
      ctx.clearRect(0, 0, width, height);

      // Autonomous traveling voice focus when idle; smoothly tracks cursor when hovering
      const autoFocus = 0.5 + 0.34 * Math.sin(t * 0.55) + 0.08 * Math.sin(t * 1.3);
      const targetFocus = pointerNorm >= 0 ? pointerNorm : autoFocus;
      smoothFocus += (targetFocus - smoothFocus) * 0.08;

      const step = width < 640 ? 6 : 8;
      const barWidth = 2;
      const count = Math.floor(width / step);
      const offsetX = (width - count * step) * 0.5 + (step - barWidth) * 0.5;
      const midY = height * 0.5;
      const maxBarH = height * 0.9;

      for (let i = 0; i < count; i++) {
        const u = i / Math.max(1, count - 1); // 0..1 across width

        // Primary Gaussian voice packet centered at smoothFocus
        const d1 = u - smoothFocus;
        const primaryEnv = Math.exp(-(d1 * d1) / (2 * 0.085 * 0.085));

        // Subtle secondary ambient ripples on either side
        const d2 = u - ((smoothFocus + 0.36) % 1);
        const secondaryEnv = 0.26 * Math.exp(-(d2 * d2) / (2 * 0.065 * 0.065));
        const d3 = u - ((smoothFocus + 0.72) % 1);
        const tertiaryEnv = 0.2 * Math.exp(-(d3 * d3) / (2 * 0.055 * 0.055));

        // Fine acoustic modulation inside the packet so adjacent bars look like real speech
        const speechMod =
          0.58 +
          0.26 * Math.sin(i * 0.95 - t * 4.2) +
          0.16 * Math.cos(i * 1.7 + t * 2.8);

        const intensity = Math.min(
          1,
          (primaryEnv * speechMod + secondaryEnv * 0.7 + tertiaryEnv * 0.6)
        );

        const barH = Math.max(3, 3 + intensity * (maxBarH - 3));
        const x = offsetX + i * step;
        const y = midY - barH * 0.5;

        // Smooth color ramp: muted cream -> luminous warm saffron-cream at peak
        const alpha = 0.16 + intensity * 0.84;
        const r = Math.round(235 + intensity * 18); // 235 -> 253
        const g = Math.round(228 - intensity * 18); // 228 -> 210
        const b = Math.round(216 - intensity * 62); // 216 -> 154

        ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${alpha.toFixed(3)})`;
        ctx.beginPath();
        ctx.roundRect(x, y, barWidth, barH, 1);
        ctx.fill();
      }
    };

    const loop = (now: number) => {
      if (!inView) {
        rafId = 0;
        return;
      }
      draw(now);
      rafId = requestAnimationFrame(loop);
    };

    const start = () => {
      if (!rafId && inView) {
        rafId = requestAnimationFrame(loop);
      }
    };

    resize();

    const io = new IntersectionObserver(
      (entries) => {
        inView = entries.some((e) => e.isIntersecting);
        if (inView) {
          start();
        } else if (rafId) {
          cancelAnimationFrame(rafId);
          rafId = 0;
        }
      },
      { threshold: 0.02 }
    );
    io.observe(canvas);

    const onMove = (e: MouseEvent) => {
      const rect = canvas.getBoundingClientRect();
      if (rect.width > 0) {
        pointerNorm = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
      }
    };
    const onLeave = () => {
      pointerNorm = -1;
    };

    window.addEventListener("resize", resize, { passive: true });
    footer.addEventListener("mousemove", onMove, { passive: true });
    footer.addEventListener("mouseleave", onLeave);

    return () => {
      io.disconnect();
      if (rafId) cancelAnimationFrame(rafId);
      window.removeEventListener("resize", resize);
      footer.removeEventListener("mousemove", onMove);
      footer.removeEventListener("mouseleave", onLeave);
    };
  }, []);

  return (
    <div className="fw-bleed" aria-hidden="true">
      <canvas ref={canvasRef} className="fw-canvas" />
    </div>
  );
}
