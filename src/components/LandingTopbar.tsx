"use client";

import { useEffect, useState } from "react";

export default function LandingTopbar() {
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <header className={`landing-topbar${scrolled ? " scrolled" : ""}`}>
      <div className="brand">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/mark.svg" alt="" className="brand-mark" width={30} height={30} />
        <span className="brand-lockup">
          <span className="brand-name">SwasthVaani</span>
          <span className="brand-tagline">Your words, our care</span>
        </span>
      </div>
      <nav>
        <a href="#how-it-works">How it works</a>
        <a href="#safety">Clinical safety</a>
        <a href="#evidence">Evidence</a>
      </nav>
      <a href="#sign-in" className="btn btn-primary btn-sm">
        <span>Staff sign in</span>
        <span className="btn-arrow" aria-hidden="true">→</span>
      </a>
    </header>
  );
}
