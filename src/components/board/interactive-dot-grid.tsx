"use client";

import { useEffect, useRef } from "react";

export function InteractiveDotGrid() {
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    if (
      window.matchMedia("(hover: none)").matches ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      return;
    }

    function handlePointerMove(e: PointerEvent) {
      if (!el) return;
      el.style.setProperty("--mouse-x", `${e.clientX}px`);
      el.style.setProperty("--mouse-y", `${e.clientY}px`);
      el.setAttribute("data-active", "true");
    }

    function handleLeave() {
      el?.setAttribute("data-active", "false");
    }

    window.addEventListener("pointermove", handlePointerMove, { passive: true });
    document.addEventListener("mouseleave", handleLeave);
    window.addEventListener("blur", handleLeave);

    return () => {
      window.removeEventListener("pointermove", handlePointerMove);
      document.removeEventListener("mouseleave", handleLeave);
      window.removeEventListener("blur", handleLeave);
    };
  }, []);

  return (
    <div
      ref={containerRef}
      className="sb-dotgrid-root"
      data-active="false"
      aria-hidden="true"
    >
      <div className="sb-dotgrid-base" />
      <div className="sb-dotgrid-spotlight" />
    </div>
  );
}
