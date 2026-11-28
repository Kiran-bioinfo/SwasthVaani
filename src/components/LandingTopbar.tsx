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
        <span className="brand-mark">ಸ</span>
        <span className="brand-name">SwasthVaani</span>
      </div>
      <nav>
        <a href="#how-it-works">How it works</a>
        <a href="#safety">Clinical safety</a>
        <a href="#evidence">Evidence</a>
      </nav>
      <a href="#sign-in" className="btn btn-primary btn-sm">Staff sign in</a>
    </header>
  );
}
