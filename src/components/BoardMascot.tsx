"use client";

import { useSortingBoardStore } from "@/store/sorting-board-store";
import { AnimatePresence, motion } from "framer-motion";
import { PawPrint, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";

const PET_QUIPS = [
  "P0s first!",
  "Cleared another one.",
  "That meeting could've been an email.",
  "Drag me a card? Just kidding.",
];

const MINIMIZED_STORAGE_KEY = "sorting-board-mascot-minimized";

type MascotMood =
  | "idle"
  | "idle_empty"
  | "sorting"
  | "dragging"
  | "verifying"
  | "celebrating";

export function BoardMascot({
  isStreaming = false,
  view = "workspace",
}: {
  isStreaming?: boolean;
  view?: "landing" | "workspace";
}) {
  const isHydrated = useSortingBoardStore((s) => s.isHydrated);
  const actionItems = useSortingBoardStore((s) => s.actionItems);
  const ambiguities = useSortingBoardStore((s) => s.ambiguities);
  const dispatchPulseKey = useSortingBoardStore((s) => s.dispatchPulseKey);

  const [minimized, setMinimized] = useState(false);
  const [hydratedStorage, setHydratedStorage] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [isBlinking, setIsBlinking] = useState(false);
  const [isCelebrating, setIsCelebrating] = useState(false);
  const [petSquishKey, setPetSquishKey] = useState(0);
  const [quipIndex, setQuipIndex] = useState(0);
  const [speechBubble, setSpeechBubble] = useState<string | null>(null);
  const [pettedWhileHovered, setPettedWhileHovered] = useState(false);

  const svgRef = useRef<SVGSVGElement | null>(null);
  const pupilsRef = useRef<SVGGElement | null>(null);
  const bubbleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const celebrateTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const prevClarifyClearedRef = useRef(false);
  const prevBoardClearedRef = useRef(false);
  const prevPulseKeyRef = useRef(dispatchPulseKey);

  useEffect(() => {
    const id = requestAnimationFrame(() => {
      try {
        setMinimized(localStorage.getItem(MINIMIZED_STORAGE_KEY) === "1");
      } catch {
        // Ignore storage errors.
      }
      setHydratedStorage(true);
    });
    return () => cancelAnimationFrame(id);
  }, []);

  useEffect(() => {
    const interval = setInterval(() => {
      setIsBlinking(true);
      setTimeout(() => setIsBlinking(false), 150);
    }, 4100);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    const onDragStart = () => setIsDragging(true);
    const onDragEnd = () => setIsDragging(false);
    window.addEventListener("dragstart", onDragStart);
    window.addEventListener("dragend", onDragEnd);
    window.addEventListener("drop", onDragEnd);
    return () => {
      window.removeEventListener("dragstart", onDragStart);
      window.removeEventListener("dragend", onDragEnd);
      window.removeEventListener("drop", onDragEnd);
    };
  }, []);

  useEffect(() => {
    if (minimized) return;
    function handlePointerMove(e: PointerEvent) {
      const svg = svgRef.current;
      const pupils = pupilsRef.current;
      if (!svg || !pupils) return;
      const rect = svg.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const dx = Math.max(-1.6, Math.min(1.6, (e.clientX - cx) / 140));
      const dy = Math.max(-1.2, Math.min(1.2, (e.clientY - cy) / 140));
      pupils.style.transform = `translate(${dx.toFixed(2)}px, ${dy.toFixed(2)}px)`;
    }
    window.addEventListener("pointermove", handlePointerMove, { passive: true });
    return () => window.removeEventListener("pointermove", handlePointerMove);
  }, [minimized]);

  function showBubble(text: string, durationMs = 2500) {
    if (bubbleTimerRef.current) clearTimeout(bubbleTimerRef.current);
    setSpeechBubble(text);
    bubbleTimerRef.current = setTimeout(() => {
      setSpeechBubble(null);
    }, durationMs);
  }

  useEffect(() => {
    if (dispatchPulseKey > prevPulseKeyRef.current) {
      prevPulseKeyRef.current = dispatchPulseKey;
      setIsCelebrating(true);
      const t = setTimeout(() => setIsCelebrating(false), 1200);
      return () => clearTimeout(t);
    }
  }, [dispatchPulseKey]);

  useEffect(() => {
    if (!isHydrated) return;
    const total = actionItems.length + ambiguities.length;
    const cleared =
      actionItems.filter((a) => a.dismissed).length +
      ambiguities.filter((a) => Boolean(a.resolvedOption)).length;

    const clarifyCleared =
      ambiguities.length > 0 && ambiguities.every((a) => Boolean(a.resolvedOption));
    const boardCleared = total > 0 && cleared === total;

    if (boardCleared && !prevBoardClearedRef.current) {
      prevBoardClearedRef.current = true;
      setIsCelebrating(true);
      showBubble("Inbox zero. Nice!", 2600);
      setTimeout(() => setIsCelebrating(false), 1500);
    } else if (clarifyCleared && !prevClarifyClearedRef.current) {
      prevClarifyClearedRef.current = true;
      setIsCelebrating(true);
      showBubble("No more mysteries!", 2500);
      setTimeout(() => setIsCelebrating(false), 1400);
    }

    if (!clarifyCleared) prevClarifyClearedRef.current = false;
    if (!boardCleared) prevBoardClearedRef.current = false;
  }, [isHydrated, actionItems, ambiguities]);

  const isVerifying =
    actionItems.some((a) => a.enriching) || ambiguities.some((a) => a.enriching);

  const mood: MascotMood = isCelebrating
    ? "celebrating"
    : isVerifying
      ? "verifying"
      : isStreaming
        ? "sorting"
        : isDragging
          ? "dragging"
          : view === "landing"
            ? "idle_empty"
            : "idle";

  function handlePet() {
    setPettedWhileHovered(true);
    setPetSquishKey((k) => k + 1);
    setIsCelebrating(true);
    const quip = PET_QUIPS[quipIndex % PET_QUIPS.length];
    setQuipIndex((i) => i + 1);
    showBubble(quip, 2400);
    if (celebrateTimerRef.current) clearTimeout(celebrateTimerRef.current);
    celebrateTimerRef.current = setTimeout(() => setIsCelebrating(false), 2400);
  }

  function setMinimizedPref(next: boolean) {
    setMinimized(next);
    try {
      localStorage.setItem(MINIMIZED_STORAGE_KEY, next ? "1" : "0");
    } catch {
      // Ignore storage errors.
    }
  }

  if (!hydratedStorage) return null;

  if (minimized) {
    return (
      <div className="sb-mascot-corner">
        <button
          type="button"
          className="sb-mascot-paw-btn"
          onClick={() => setMinimizedPref(false)}
          data-tooltip="Bring back Pip"
          data-tooltip-pos="top-left"
          aria-label="Show desk cat mascot"
        >
          <PawPrint size={15} />
        </button>
      </div>
    );
  }

  const happyEyes = mood === "celebrating";
  const wideEyes = mood === "dragging";

  return (
    <div className="sb-mascot-corner">
      <AnimatePresence>
        {speechBubble ? (
          <motion.div
            key={speechBubble}
            initial={{ opacity: 0, y: 6, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 4, scale: 0.95 }}
            transition={{ duration: 0.18 }}
            className="sb-mascot-bubble"
          >
            {speechBubble}
          </motion.div>
        ) : null}
      </AnimatePresence>

      <div className="sb-mascot-wrap">
        <button
          type="button"
          className="sb-mascot-close"
          onClick={() => setMinimizedPref(true)}
          data-tooltip="Hide Pip"
          aria-label="Minimize desk cat"
        >
          <X size={11} />
        </button>

        <motion.button
          key={petSquishKey}
          type="button"
          className="sb-mascot-btn"
          onClick={handlePet}
          onMouseLeave={() => setPettedWhileHovered(false)}
          data-tooltip={pettedWhileHovered ? undefined : "Pip — click to pet"}
          data-tooltip-pos="top-left"
          aria-label="Pip the desk cat"
          initial={petSquishKey > 0 ? { scale: 1.12 } : false}
          animate={
            mood === "celebrating"
              ? { y: [0, -7, 0], scale: [1, 1.06, 0.98, 1] }
              : mood === "sorting"
                ? { rotate: [-2, 3, -2], y: 0 }
                : mood === "dragging"
                  ? { rotate: 3, y: -1 }
                  : { y: 0, rotate: 0, scale: 1 }
          }
          transition={
            mood === "celebrating"
              ? { duration: 0.6, ease: "easeOut" }
              : mood === "sorting"
                ? { duration: 0.9, repeat: Infinity, ease: "easeInOut" }
                : { type: "spring", stiffness: 360, damping: 18 }
          }
        >
          <svg
            ref={svgRef}
            width="54"
            height="54"
            viewBox="0 0 54 54"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
          >
            {/* Warm-paper desk ledge & soft ground shadow */}
            <rect x="6" y="47" width="42" height="3.5" rx="1.75" fill="#E6E4DD" />
            <ellipse cx="27" cy="46.5" rx="13" ry="2" fill="rgba(25,24,22,0.1)" />

            {/* Swaying S-curve tail anchored inside body silhouette (morphed path) */}
            <motion.path
              stroke="#191816"
              strokeWidth="3.2"
              strokeLinecap="round"
              animate={
                mood === "idle_empty"
                  ? {
                      d: [
                        "M35 41C42 42 47 39 45 34",
                        "M35 41C41 39 44 34 39 32",
                        "M35 41C42 42 47 39 45 34",
                      ],
                    }
                  : {
                      d: [
                        "M34 43C41 43 47 36 45 27",
                        "M34 43C40 40 42 30 37 24",
                        "M34 43C41 43 47 36 45 27",
                      ],
                    }
              }
              transition={{ duration: 2.0, repeat: Infinity, ease: "easeInOut" }}
            />

            {/* Breathing body */}
            <motion.g
              animate={{ scaleY: [1, 1.025, 1] }}
              transition={{ duration: 3.2, repeat: Infinity, ease: "easeInOut" }}
              style={{ transformOrigin: "27px 47px" }}
            >
              {mood === "idle_empty" ? (
                /* Cozy curled-up sleeping posture on landing page */
                <>
                  <ellipse cx="27" cy="39" rx="12" ry="7.5" fill="#191816" />
                  <ellipse cx="24" cy="30" rx="8.5" ry="7.5" fill="#191816" />
                  <path d="M17 25L18.5 17.5L23.5 22.5Z" fill="#191816" />
                  <path d="M24.5 22.5L29.5 17.5L31 25Z" fill="#191816" />
                  <path d="M18.3 23.5L19.1 19.5L22 22.3Z" fill="#C85A32" />
                  <path d="M26 22.3L28.9 19.5L29.7 23.5Z" fill="#C85A32" />
                  <rect x="18" y="36" width="12" height="2.4" rx="1.2" fill="#C85A32" />
                  {/* Closed sleeping eyes */}
                  <path
                    d="M19.5 30C20.4 31.2 21.8 31.2 22.7 30"
                    stroke="#FFFFFF"
                    strokeWidth="1.4"
                    strokeLinecap="round"
                  />
                  <path
                    d="M25.3 30C26.2 31.2 27.6 31.2 28.5 30"
                    stroke="#FFFFFF"
                    strokeWidth="1.4"
                    strokeLinecap="round"
                  />
                  {/* Tiny terracotta nose */}
                  <circle cx="24" cy="32.2" r="1" fill="#C85A32" />
                </>
              ) : (
                /* Sculpted upright desk cat */
                <>
                  {/* Tapered seated body */}
                  <path
                    d="M16.5 46.5C16.5 36.5 19.5 30 27 30C34.5 30 37.5 36.5 37.5 46.5H16.5Z"
                    fill="#191816"
                  />
                  {/* Subtle warm cream chest tuft */}
                  <path
                    d="M23.5 32.5C25 36 29 36 30.5 32.5C28.5 33.5 25.5 33.5 23.5 32.5Z"
                    fill="#FAF9F6"
                    opacity="0.85"
                  />
                  {/* Tucked front paws */}
                  <ellipse cx="22.5" cy="45.8" rx="3" ry="1.6" fill="#2A2825" />
                  <ellipse cx="31.5" cy="45.8" rx="3" ry="1.6" fill="#2A2825" />

                  {/* Rounded head */}
                  <ellipse cx="27" cy="22" rx="9.5" ry="8.5" fill="#191816" />

                  {/* Ears with subtle twitch */}
                  <motion.path
                    d="M18 18.5L19 9.5L25 14.5Z"
                    fill="#191816"
                    animate={
                      mood === "sorting" ? { rotate: [0, 6, 0] } : { rotate: [0, 2.5, 0] }
                    }
                    transition={{ duration: 2.4, repeat: Infinity, repeatDelay: 2 }}
                    style={{ transformOrigin: "21px 16px" }}
                  />
                  <path d="M29 14.5L35 9.5L36 18.5Z" fill="#191816" />
                  {/* Terracotta inner ears */}
                  <path d="M19.6 16.8L20.1 12L23.4 14.8Z" fill="#C85A32" />
                  <path d="M30.6 14.8L33.9 12L34.4 16.8Z" fill="#C85A32" />

                  {/* Terracotta collar + bell */}
                  <rect x="19.5" y="29.8" width="15" height="2.8" rx="1.4" fill="#C85A32" />
                  <circle cx="27" cy="33.4" r="1.6" fill="#FAF9F6" />

                  {/* Cute nose & muzzle */}
                  <polygon points="26,23.6 28,23.6 27,24.8" fill="#C85A32" />
                  <path
                    d="M25.2 25.6C25.9 26.2 26.6 26 27 25.2C27.4 26 28.1 26.2 28.8 25.6"
                    stroke="#E6E4DD"
                    strokeWidth="1"
                    strokeLinecap="round"
                  />

                  {/* Subtle whiskers */}
                  <path
                    d="M16 22.5L19.5 23M16 24.5L19.5 24.2M34.5 23L38 22.5M34.5 24.2L38 24.5"
                    stroke="#595751"
                    strokeWidth="0.9"
                    strokeLinecap="round"
                  />

                  {/* Cheek blush when celebrating */}
                  {happyEyes ? (
                    <>
                      <ellipse cx="20.5" cy="24" rx="1.8" ry="1" fill="#C85A32" opacity="0.45" />
                      <ellipse cx="33.5" cy="24" rx="1.8" ry="1" fill="#C85A32" opacity="0.45" />
                    </>
                  ) : null}

                  {/* Eyes */}
                  {happyEyes ? (
                    <>
                      <path
                        d="M21.2 21.8C22.1 19.8 24.1 19.8 25 21.8"
                        stroke="#FFFFFF"
                        strokeWidth="1.7"
                        strokeLinecap="round"
                      />
                      <path
                        d="M29 21.8C29.9 19.8 31.9 19.8 32.8 21.8"
                        stroke="#FFFFFF"
                        strokeWidth="1.7"
                        strokeLinecap="round"
                      />
                    </>
                  ) : isBlinking ? (
                    <>
                      <line
                        x1="21"
                        y1="21.5"
                        x2="24.8"
                        y2="21.5"
                        stroke="#FFFFFF"
                        strokeWidth="1.5"
                        strokeLinecap="round"
                      />
                      <line
                        x1="29.2"
                        y1="21.5"
                        x2="33"
                        y2="21.5"
                        stroke="#FFFFFF"
                        strokeWidth="1.5"
                        strokeLinecap="round"
                      />
                    </>
                  ) : (
                    <>
                      <circle cx="22.8" cy="21.2" r={wideEyes ? 2.6 : 2.2} fill="#FFFFFF" />
                      <circle cx="31.2" cy="21.2" r={wideEyes ? 2.6 : 2.2} fill="#FFFFFF" />
                      <g ref={pupilsRef}>
                        <circle
                          cx="22.8"
                          cy="21.2"
                          r={wideEyes ? 1.3 : 1.15}
                          fill="#191816"
                        />
                        <circle
                          cx="31.2"
                          cy="21.2"
                          r={wideEyes ? 1.3 : 1.15}
                          fill="#191816"
                        />
                        <circle cx="23.3" cy="20.7" r="0.45" fill="#FFFFFF" />
                        <circle cx="31.7" cy="20.7" r="0.45" fill="#FFFFFF" />
                      </g>
                    </>
                  )}
                </>
              )}
            </motion.g>

            {/* Sorting floating dots */}
            {mood === "sorting" ? (
              <motion.g
                animate={{ opacity: [0.35, 1, 0.35], y: [0, -2, 0] }}
                transition={{ duration: 1.2, repeat: Infinity }}
              >
                <circle cx="40" cy="12" r="1.2" fill="#C85A32" />
                <circle cx="43.5" cy="9.5" r="1.2" fill="#C85A32" />
                <circle cx="47" cy="7" r="1.2" fill="#C85A32" />
              </motion.g>
            ) : null}

            {/* Celebrating terracotta sparkle burst */}
            {mood === "celebrating" ? (
              <motion.g
                initial={{ opacity: 0, scale: 0.6 }}
                animate={{ opacity: [0, 1, 0], scale: [0.7, 1.15, 0.9] }}
                transition={{ duration: 0.9, repeat: Infinity }}
                style={{ transformOrigin: "42px 11px" }}
              >
                <path
                  d="M42 7V13M39 10H45"
                  stroke="#C85A32"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                />
                <circle cx="12" cy="12" r="1.3" fill="#2D6A4F" />
              </motion.g>
            ) : null}

            {/* Verifying mini magnifying glass */}
            {mood === "verifying" ? (
              <motion.g
                animate={{ rotate: [-8, 8, -8] }}
                transition={{ duration: 1.1, repeat: Infinity, ease: "easeInOut" }}
                style={{ transformOrigin: "42px 15px" }}
              >
                <circle
                  cx="42"
                  cy="13"
                  r="3.4"
                  fill="#FAF9F6"
                  stroke="#C85A32"
                  strokeWidth="1.5"
                />
                <line
                  x1="44.5"
                  y1="15.5"
                  x2="47.5"
                  y2="18.5"
                  stroke="#C85A32"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                />
              </motion.g>
            ) : null}
          </svg>
        </motion.button>
      </div>
    </div>
  );
}
