"use client";

import { BoardMascot } from "@/components/BoardMascot";
import { DemoTour } from "@/components/DemoTour";
import { OnboardingModal } from "@/components/OnboardingModal";
import { SortingBoardLogo } from "@/components/SortingBoardLogo";
import { useBoardShortcuts } from "@/hooks/useBoardShortcuts";
import { useFocusTrap } from "@/hooks/useFocusTrap";
import { abortAllMonidEnrichments } from "@/lib/enrich-client";
import { DEMO_TRANSCRIPTS } from "@/lib/demo-transcripts";
import { library } from "@/lib/library";
import { useSortingBoardStore, type SavedMeeting } from "@/store/sorting-board-store";
import { Renderer } from "@openuidev/react-lang";
import confetti from "canvas-confetti";
import { AnimatePresence, MotionConfig, motion } from "framer-motion";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  FileText,
  HelpCircle,
  Play,
  Plus,
  Send,
  Trash2,
  User,
  X,
  Layers,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState, type DragEvent } from "react";
import { WorkspaceStepper } from "./WorkspaceStepper";
import { InteractiveDotGrid } from "./interactive-dot-grid";
import { TranscriptDrawer } from "./transcript-drawer";
import "./sorting-board.css";

const LOADING_MESSAGES = [
  "Filtering out the small talk…",
  "Spotting vague promises…",
  "Assigning owners…",
];

function formatRelativeTime(timestamp: number): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - timestamp) / 1000));
  if (diffSec < 60) return "Just now";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDays = Math.floor(diffHr / 24);
  if (diffDays === 1) return "Yesterday";
  return `${diffDays}d ago`;
}

function getClearedCounts(meeting: SavedMeeting) {
  const total = meeting.actionItems.length + meeting.ambiguities.length;
  const cleared =
    meeting.actionItems.filter((a) => a.dismissed).length +
    meeting.ambiguities.filter((a) => Boolean(a.resolvedOption)).length;
  return { cleared, total };
}

function Wordmark() {
  return (
    <div className="sb-wordmark">
      <SortingBoardLogo />
      <span className="sb-wordmark-text">Sorting Board</span>
    </div>
  );
}

function SquiggleUnderline() {
  return (
    <svg
      viewBox="0 0 260 14"
      fill="none"
      preserveAspectRatio="none"
      aria-hidden="true"
      className="sb-squiggle-svg"
    >
      <path
        d="M3 9.5C38 3.5 76 12 114 6.5C152 1 190 11.5 228 5.5C240 3.6 250 5 257 7"
        stroke="#C85A32"
        strokeWidth="3"
        strokeLinecap="round"
      />
    </svg>
  );
}

function KanbanSkeleton() {
  const [msgIndex, setMsgIndex] = useState(0);

  useEffect(() => {
    const timer = setInterval(() => {
      setMsgIndex((i) => (i + 1) % LOADING_MESSAGES.length);
    }, 1800);
    return () => clearInterval(timer);
  }, []);

  return (
    <div className="sb-skeleton-wrap">
      <div className="sb-skeleton-head">
        <div className="sb-skel-title sb-pulse" />
        <div className="sb-micro-pill">
          <span className="sb-micro-dot" />
          <AnimatePresence mode="wait">
            <motion.span
              key={LOADING_MESSAGES[msgIndex]}
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.22 }}
            >
              {LOADING_MESSAGES[msgIndex]}
            </motion.span>
          </AnimatePresence>
        </div>
      </div>

      <div className="sb-kanban-grid">
        {[0, 1, 2].map((col) => (
          <div key={col} className="sb-kanban-col">
            <div className="sb-skel-col-head sb-pulse" />
            <div className="sb-skel-card sb-pulse" />
            <div className="sb-skel-card sb-skel-card-short sb-pulse" />
          </div>
        ))}
      </div>
    </div>
  );
}

function fireRestrainedConfetti() {
  if (
    typeof window !== "undefined" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  ) {
    return;
  }
  confetti({
    particleCount: 48,
    spread: 60,
    origin: { y: 0.65 },
    colors: ["#C85A32", "#2D6A4F", "#D97706", "#191816"],
    disableForReducedMotion: true,
  });
}

export function SortingBoardWorkspace() {
  const [view, setView] = useState<"landing" | "workspace">("landing");
  const [transcript, setTranscript] = useState("");
  const [isDragging, setIsDragging] = useState(false);
  const [editorPulseKey, setEditorPulseKey] = useState(0);
  const [openuiCode, setOpenuiCode] = useState("");
  const [isStreaming, setIsStreaming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [recentMenuOpen, setRecentMenuOpen] = useState(false);
  const [showAllRecent, setShowAllRecent] = useState(false);
  const [liveMessage, setLiveMessage] = useState("");
  const abortRef = useRef<AbortController | null>(null);
  const [lastAttemptedTranscript, setLastAttemptedTranscript] = useState("");
  const recentMenuRef = useRef<HTMLDivElement | null>(null);
  const shortcutsRef = useRef<HTMLDivElement | null>(null);
  const restoredRef = useRef(false);
  const prevStreamingRef = useRef(false);

  const storeHasHydrated = useSortingBoardStore((s) => s._hasHydrated);
  const activeMeetingId = useSortingBoardStore((s) => s.activeMeetingId);
  const meetings = useSortingBoardStore((s) => s.meetings);
  const saveStreamedMeeting = useSortingBoardStore((s) => s.saveStreamedMeeting);
  const loadMeeting = useSortingBoardStore((s) => s.loadMeeting);
  const deleteMeeting = useSortingBoardStore((s) => s.deleteMeeting);

  useBoardShortcuts(view === "workspace");

  const isShortcutsOpen = useSortingBoardStore((s) => s.isShortcutsOpen);
  const toggleShortcuts = useSortingBoardStore((s) => s.toggleShortcuts);
  const setShortcutsOpen = useSortingBoardStore((s) => s.setShortcutsOpen);
  const undoToast = useSortingBoardStore((s) => s.undoToast);
  const clearUndoNotice = useSortingBoardStore((s) => s.clearUndoNotice);

  useFocusTrap(isShortcutsOpen, shortcutsRef);

  const resetBoard = useSortingBoardStore((s) => s.resetBoard);
  const setRawTranscript = useSortingBoardStore((s) => s.setRawTranscript);
  const openTranscript = useSortingBoardStore((s) => s.openTranscript);
  const closeTranscript = useSortingBoardStore((s) => s.closeTranscript);
  const isTranscriptOpen = useSortingBoardStore((s) => s.isTranscriptOpen);
  const isHydrated = useSortingBoardStore((s) => s.isHydrated);
  const actionItems = useSortingBoardStore((s) => s.actionItems);
  const ambiguities = useSortingBoardStore((s) => s.ambiguities);
  const dispatchPulseKey = useSortingBoardStore((s) => s.dispatchPulseKey);
  const userProfile = useSortingBoardStore((s) => s.userProfile);
  const setProfileModalOpen = useSortingBoardStore((s) => s.setProfileModalOpen);
  const visitedSteps = useSortingBoardStore((s) => s.visitedSteps);
  const startDemoTour = useSortingBoardStore((s) => s.startDemoTour);
  const hasCelebrated = useSortingBoardStore((s) => s.hasCelebrated);
  const sortedInSeconds = useSortingBoardStore((s) => s.sortedInSeconds);
  const markCelebrated = useSortingBoardStore((s) => s.markCelebrated);
  const toggleDispatch = useSortingBoardStore((s) => s.toggleDispatch);

  useEffect(() => {
    const id = requestAnimationFrame(() => {
      if (isStreaming && !prevStreamingRef.current) {
        setLiveMessage("Sorting meeting transcript...");
      } else if (!isStreaming && prevStreamingRef.current && isHydrated) {
        const count = actionItems.length + ambiguities.length;
        setLiveMessage(`Board ready. ${count} items extracted.`);
      }
      prevStreamingRef.current = isStreaming;
    });
    return () => cancelAnimationFrame(id);
  }, [isStreaming, isHydrated, actionItems.length, ambiguities.length]);

  const sortedMeetings = useMemo(
    () => Object.values(meetings).sort((a, b) => b.updatedAt - a.updatedAt),
    [meetings],
  );

  // Restore active meeting on client mount after Zustand persist rehydrates.
  useEffect(() => {
    if (!storeHasHydrated || restoredRef.current) return;
    restoredRef.current = true;
    if (activeMeetingId && meetings[activeMeetingId]) {
      const id = requestAnimationFrame(() => {
        const loaded = loadMeeting(activeMeetingId);
        if (loaded) {
          setOpenuiCode(loaded.openuiCode);
          setView("workspace");
        }
      });
      return () => cancelAnimationFrame(id);
    }
  }, [storeHasHydrated, activeMeetingId, meetings, loadMeeting]);

  useEffect(() => {
    if (!recentMenuOpen) return;
    function handleOutside(e: MouseEvent) {
      if (recentMenuRef.current && !recentMenuRef.current.contains(e.target as Node)) {
        setRecentMenuOpen(false);
      }
    }
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, [recentMenuOpen]);

  const wordCount = transcript.trim() ? transcript.trim().split(/\s+/).length : 0;

  const totalItems = actionItems.length + ambiguities.length;
  const clearedItems =
    actionItems.filter((a) => a.dismissed).length +
    ambiguities.filter((a) => Boolean(a.resolvedOption)).length;
  const progressPct = totalItems > 0 ? Math.round((clearedItems / totalItems) * 100) : 0;
  const dispatchCount = actionItems.filter((a) => !a.dismissed).length;
  const allAmbiguitiesResolved =
    isHydrated && ambiguities.every((a) => Boolean(a.resolvedOption));

  useEffect(() => {
    if (!undoToast) return;
    const timer = setTimeout(() => clearUndoNotice(), 2200);
    return () => clearTimeout(timer);
  }, [undoToast, clearUndoNotice]);

  useEffect(() => {
    if (isHydrated && totalItems > 0 && clearedItems === totalItems && !hasCelebrated) {
      markCelebrated();
      fireRestrainedConfetti();
    }
  }, [isHydrated, totalItems, clearedItems, hasCelebrated, markCelebrated]);

  function handleDispatchClick() {
    if (allAmbiguitiesResolved && !hasCelebrated) {
      markCelebrated();
      fireRestrainedConfetti();
    }
    toggleDispatch();
  }

  function handleOpenSavedMeeting(id: string) {
    abortRef.current?.abort();
    abortAllMonidEnrichments();
    const loaded = loadMeeting(id);
    if (!loaded) return;
    setOpenuiCode(loaded.openuiCode);
    setError(null);
    setIsStreaming(false);
    setRecentMenuOpen(false);
    setView("workspace");
  }

  async function startTriage(
    inputTranscript: string,
    options?: { isDemo?: boolean },
  ) {
    const trimmed = inputTranscript.trim();
    if (trimmed.length < 20 || trimmed.length > 50_000) return;

    setLastAttemptedTranscript(trimmed);
    abortRef.current?.abort();
    abortAllMonidEnrichments();
    const controller = new AbortController();
    abortRef.current = controller;

    resetBoard();
    if (options?.isDemo) {
      startDemoTour();
    }
    setRawTranscript(trimmed);
    setOpenuiCode("");
    setError(null);
    setIsStreaming(true);
    setView("workspace");

    try {
      const res = await fetch("/api/triage", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ transcript: trimmed }),
        signal: controller.signal,
      });

      if (!res.ok || !res.body) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(data.error || `Triage failed (${res.status})`);
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let accumulated = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        accumulated += decoder.decode(value, { stream: true });
        setOpenuiCode(accumulated);
      }

      if (!accumulated.trim()) {
        setError(
          "No meeting tasks, decisions, or open questions were extracted. Try pasting a clearer conversation or Retry.",
        );
        return;
      }

      saveStreamedMeeting(trimmed, accumulated);

      // Give OpenUI Renderer one microtask/frame to hydrate the store, then verify non-empty extraction
      setTimeout(() => {
        if (controller.signal.aborted) return;
        const st = useSortingBoardStore.getState();
        if (
          st.actionItems.length === 0 &&
          st.ambiguities.length === 0 &&
          st.decisions.length === 0
        ) {
          setError(
            "No meeting tasks, decisions, or open questions were found in that text. Try pasting a longer meeting transcript.",
          );
        }
      }, 250);
    } catch (err) {
      if ((err as Error).name === "AbortError") return;
      setError(
        err instanceof Error
          ? err.message
          : "Could not triage transcript. Check your connection and retry.",
      );
    } finally {
      setIsStreaming(false);
    }
  }

  function handleCancelStream() {
    abortRef.current?.abort();
    setIsStreaming(false);
    setError("Triage cancelled. You can retry or go back to edit your transcript.");
  }

  function handleReset() {
    abortRef.current?.abort();
    abortAllMonidEnrichments();
    resetBoard();
    setOpenuiCode("");
    setError(null);
    setIsStreaming(false);
    setRecentMenuOpen(false);
    setView("landing");
  }

  async function handleDrop(e: DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (!file) return;
    const text = await file.text();
    setTranscript(text);
    setEditorPulseKey((k) => k + 1);
  }

  if (view === "landing") {
    return (
      <MotionConfig reducedMotion="user">
        <div className="sb-landing-shell">
        <InteractiveDotGrid />

        <nav className="sb-landing-nav sb-landing-layer">
          <div className="sb-landing-nav-inner">
            <Wordmark />
            <div className="sb-landing-nav-actions">
              <button
                type="button"
                className="sb-profile-btn"
                onClick={() => setProfileModalOpen(true)}
                aria-label={
                  userProfile.name.trim()
                    ? `Profile (${userProfile.name.trim()})`
                    : "Workspace profile"
                }
                data-tooltip={
                  userProfile.name.trim()
                    ? `Profile: ${userProfile.name.trim()}`
                    : "Edit profile"
                }
                data-tooltip-pos="bottom-right"
              >
                <User size={15} strokeWidth={1.5} />
              </button>
            </div>
          </div>
        </nav>

        <main className="sb-landing-main sb-landing-layer">
          <section className="sb-hero">
            <h1 className="sb-hero-title">
              Turn messy transcripts into clear,{" "}
              <span className="sb-hero-highlight">
                clickable next steps
                <SquiggleUnderline />
              </span>
            </h1>
            <p className="sb-hero-sub">
              Drop a meeting transcript, notes, or .txt/.md file. Watch it organize into a
              tactile Kanban board of action items, decisions, and follow-ups.{" "}
              <button
                type="button"
                className="sb-demo-inline-btn"
                onClick={() => {
                  const first = DEMO_TRANSCRIPTS[0];
                  setTranscript(first.transcript);
                  void startTriage(first.transcript, { isDemo: true });
                }}
              >
                <Play size={12} strokeWidth={1.6} />
                <span>Run Demo</span>
              </button>
            </p>
          </section>

          <section className="sb-editor-stage">
            <motion.div
              key={editorPulseKey}
              initial={editorPulseKey > 0 ? { scale: 1.01, borderColor: "#C85A32" } : false}
              animate={{ scale: 1, borderColor: isDragging ? "#C85A32" : "#E6E4DD" }}
              transition={{ duration: 0.35 }}
              className={`sb-editor-card ${isDragging ? "sb-editor-card-dragging" : ""}`}
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={(e) => void handleDrop(e)}
            >
              <div className="sb-editor-topbar">
                <span className="sb-editor-tab">Transcript Editor</span>
                <span className="sb-editor-badge">Drop .txt, .md, or paste text</span>
              </div>

              <textarea
                className="sb-editor-textarea"
                rows={9}
                placeholder="Paste transcript or drop a .txt / .md file"
                value={transcript}
                onChange={(e) => setTranscript(e.target.value)}
              />

              <div className="sb-editor-footer">
                {(() => {
                  const trimmedLen = transcript.trim().length;
                  const tooShort = trimmedLen > 0 && trimmedLen < 20;
                  const tooLong = trimmedLen > 50_000;
                  const isInvalid = trimmedLen === 0 || tooShort || tooLong;
                  const invalidTip =
                    trimmedLen === 0
                      ? "Paste or load a meeting transcript first"
                      : tooShort
                        ? `Add at least ${20 - trimmedLen} more characters so there is enough context`
                        : "Transcript exceeds 50,000 characters — please trim it down";

                  return (
                    <>
                      <span
                        className={`sb-editor-meta ${
                          tooShort || tooLong ? "sb-editor-meta-warn" : ""
                        }`}
                      >
                        {tooShort
                          ? `At least 20 characters required (${trimmedLen}/20)`
                          : tooLong
                            ? `Exceeds 50,000 character limit (${trimmedLen.toLocaleString()}/50,000)`
                            : `Supports .txt and .md files • ${wordCount} ${
                                wordCount === 1 ? "word" : "words"
                              } pasted • ${
                                wordCount > 0 ? "Ready to sort" : "Waiting for notes"
                              }`}
                      </span>

                      <div className="sb-tooltip-wrap">
                        <button
                          type="button"
                          className="sb-cta-3d"
                          disabled={isInvalid}
                          data-tooltip={isInvalid ? undefined : "Sort this meeting"}
                          onClick={() => void startTriage(transcript)}
                        >
                          <Layers size={14} strokeWidth={1.6} />
                          <span>Sort This Meeting</span>
                        </button>
                        {isInvalid ? (
                          <span className="sb-disabled-tip" role="tooltip">
                            {invalidTip}
                          </span>
                        ) : null}
                      </div>
                    </>
                  );
                })()}
              </div>
            </motion.div>
          </section>

          {storeHasHydrated && sortedMeetings.length > 0 ? (
            <section className="sb-recent-strip">
              <div className="sb-presets-label">Recent boards</div>
              <div className="sb-recent-pills">
                {(showAllRecent ? sortedMeetings : sortedMeetings.slice(0, 4)).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    className="sb-recent-strip-pill"
                    onClick={() => handleOpenSavedMeeting(m.id)}
                  >
                    <span className="sb-recent-strip-title">{m.title}</span>
                    <span className="sb-recent-strip-time">
                      • {formatRelativeTime(m.updatedAt)}
                    </span>
                    <ArrowRight size={12} />
                  </button>
                ))}
                {sortedMeetings.length > 4 ? (
                  <button
                    type="button"
                    className="sb-decisions-toggle"
                    onClick={() => setShowAllRecent((v) => !v)}
                  >
                    {showAllRecent
                      ? "Show less"
                      : `Show all (${sortedMeetings.length})`}
                  </button>
                ) : null}
              </div>
            </section>
          ) : null}

          <section className="sb-presets-section">
            <div className="sb-presets-label">Sample transcripts</div>
            <div className="sb-presets-grid">
              {DEMO_TRANSCRIPTS.map((demo) => (
                <button
                  key={demo.id}
                  type="button"
                  className="sb-preset-card"
                  onClick={() => {
                    setTranscript(demo.transcript);
                    setEditorPulseKey((k) => k + 1);
                  }}
                >
                  <span
                    className="sb-preset-bar"
                    style={{ backgroundColor: demo.accentColor }}
                  />
                  <div className="sb-preset-body">
                    <span className="sb-preset-title">{demo.label}</span>
                    <span className="sb-preset-desc">{demo.subtitle}</span>
                    <div className="sb-preset-pills">
                      <span className="sb-preset-meta-pill">{demo.metaPill}</span>
                      <span className="sb-preset-load-pill">Load notes</span>
                    </div>
                  </div>
                </button>
              ))}
            </div>
          </section>
        </main>

        <BoardMascot view="landing" />
        <OnboardingModal />
      </div>
      </MotionConfig>
    );
  }

  return (
    <MotionConfig reducedMotion="user">
    <div className="sb-shell">
      <nav className="sb-navbar">
        <div className="sb-navbar-inner">
          <div className="sb-navbar-left">
            <button
              type="button"
              className="sb-nav-ghost"
              data-tooltip="New Transcript"
              data-tooltip-pos="bottom"
              onClick={handleReset}
            >
              <ArrowLeft size={14} />
              <span className="sb-nav-label">New Transcript</span>
            </button>
            <span className="sb-nav-divider sb-nav-label" aria-hidden="true">
              |
            </span>
            <Wordmark />

            {storeHasHydrated ? (
              <div className="sb-recent-wrap" ref={recentMenuRef}>
                <button
                  type="button"
                  className="sb-recent-btn"
                  aria-haspopup="menu"
                  aria-expanded={recentMenuOpen}
                  onClick={() => setRecentMenuOpen((v) => !v)}
                >
                  <span>Recent ({sortedMeetings.length})</span>
                  <ChevronDown size={13} />
                </button>

                {recentMenuOpen ? (
                  <div className="sb-recent-popover" role="menu">
                    {sortedMeetings.length === 0 ? (
                      <div className="sb-recent-empty">No saved meetings yet</div>
                    ) : (
                      <div className="sb-recent-list">
                        {sortedMeetings.map((m, idx) => {
                          const isActive = m.id === activeMeetingId;
                          const { cleared, total } = getClearedCounts(m);
                          return (
                            <div
                              key={m.id}
                              className={`sb-recent-row ${isActive ? "sb-recent-row-active" : ""}`}
                            >
                              <button
                                type="button"
                                className="sb-recent-row-btn"
                                onClick={() => handleOpenSavedMeeting(m.id)}
                              >
                                <span
                                  className={`sb-recent-dot ${isActive ? "sb-recent-dot-active" : ""}`}
                                />
                                <span className="sb-recent-row-text">
                                  <span className="sb-recent-row-title">{m.title}</span>
                                  <span className="sb-recent-row-meta">
                                    {formatRelativeTime(m.updatedAt)}
                                  </span>
                                </span>
                                <span className="sb-recent-cleared">
                                  {cleared}/{total}
                                </span>
                              </button>
                              <button
                                type="button"
                                className="sb-recent-delete"
                                data-tooltip="Delete meeting"
                                data-tooltip-pos={idx === 0 ? "bottom-right" : "top-right"}
                                aria-label={`Delete ${m.title}`}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  deleteMeeting(m.id);
                                  if (isActive) {
                                    setOpenuiCode("");
                                    setRecentMenuOpen(false);
                                    setView("landing");
                                  }
                                }}
                              >
                                <Trash2 size={13} />
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    <div className="sb-recent-footer">
                      <button
                        type="button"
                        className="sb-recent-new-btn"
                        onClick={handleReset}
                      >
                        <Plus size={13} />
                        <span>New Transcript</span>
                      </button>
                    </div>
                  </div>
                ) : null}
              </div>
            ) : null}
          </div>

          <div className="sb-navbar-center">
            <WorkspaceStepper />
          </div>

          <div className="sb-navbar-right">
            {sortedInSeconds !== null ? (
              <motion.span
                initial={{ opacity: 0, scale: 0.92 }}
                animate={{ opacity: 1, scale: 1 }}
                className="sb-sorted-badge"
              >
                <CheckCircle2 size={12} />
                <span>Meeting sorted in {sortedInSeconds}s</span>
              </motion.span>
            ) : null}

            <div
              className="sb-progress-wrap"
              data-tooltip="Triage progress"
              data-tooltip-pos="bottom"
            >
              <div className="sb-progress-track">
                <motion.div
                  className="sb-progress-fill"
                  initial={{ width: 0 }}
                  animate={{ width: `${progressPct}%` }}
                  transition={{ type: "spring", stiffness: 260, damping: 24 }}
                />
              </div>
              <span className="sb-progress-label">
                {clearedItems}/{totalItems} cleared
              </span>
            </div>

            <button
              type="button"
              aria-pressed={isTranscriptOpen}
              className={`sb-transcript-btn ${
                isTranscriptOpen ? "sb-transcript-btn-active" : ""
              }`}
              onClick={() => {
                if (isTranscriptOpen) {
                  closeTranscript();
                } else {
                  openTranscript();
                }
              }}
            >
              <FileText size={13} />
              <span className="sb-nav-label">Transcript</span>
            </button>

            {(() => {
              const missingSteps: string[] = [];
              if (!visitedSteps.includes("swift-deal")) missingSteps.push("01 Sort");
              if (!visitedSteps.includes("kanban")) missingSteps.push("02 Organize");
              if (!visitedSteps.includes("schedule")) missingSteps.push("03 Schedule");
              const stepsLocked = missingSteps.length > 0;
              const isDispatchDisabled = (isStreaming && totalItems === 0) || stepsLocked;
              const disabledReason =
                isStreaming && totalItems === 0
                  ? "Sorting transcript… wait for items to load"
                  : stepsLocked
                    ? `Check ${missingSteps.join(" & ")} first to unlock Dispatch`
                    : "Toggle dispatch drawer (D)";

              return (
                <div className="sb-tooltip-wrap">
                  <motion.button
                    key={dispatchPulseKey}
                    type="button"
                    className="sb-dispatch-btn"
                    onClick={handleDispatchClick}
                    disabled={isDispatchDisabled}
                    initial={dispatchPulseKey > 0 ? { scale: 1.08 } : false}
                    animate={{ scale: 1 }}
                    whileTap={isDispatchDisabled ? undefined : { scale: 0.95 }}
                    transition={{ type: "spring", stiffness: 420, damping: 18 }}
                  >
                    <Send size={13} />
                    <span>Dispatch ({dispatchCount})</span>
                  </motion.button>
                  {isDispatchDisabled ? (
                    <span className="sb-disabled-tip sb-disabled-tip-right" role="tooltip">
                      {disabledReason}
                    </span>
                  ) : null}
                </div>
              );
            })()}
          </div>
        </div>
      </nav>

      <main className="sb-workspace">
        {error ? (
          <div className="sb-error-banner" role="alert">
            <span>{error}</span>
            <div className="sb-error-actions">
              {lastAttemptedTranscript ? (
                <button
                  type="button"
                  className="sb-nav-ghost"
                  onClick={() => void startTriage(lastAttemptedTranscript)}
                >
                  Retry
                </button>
              ) : null}
              <button type="button" className="sb-nav-ghost" onClick={handleReset}>
                Back
              </button>
            </div>
          </div>
        ) : null}

        {isStreaming && !isHydrated ? (
          <div className="sb-streaming-wrap">
            <div className="sb-streaming-bar">
              <span>Sorting meeting notes into tasks, decisions &amp; open questions…</span>
              <button
                type="button"
                className="sb-nav-ghost"
                onClick={handleCancelStream}
              >
                Cancel
              </button>
            </div>
            <KanbanSkeleton />
          </div>
        ) : null}

        {openuiCode ? (
          <Renderer response={openuiCode} library={library} isStreaming={isStreaming} />
        ) : null}
      </main>

      <TranscriptDrawer />

      <BoardMascot view="workspace" isStreaming={isStreaming} />
      <DemoTour isStreaming={isStreaming} />
      <OnboardingModal />

      <div className="sb-shortcuts-corner">
        <AnimatePresence>
          {isShortcutsOpen ? (
            <motion.div
              ref={shortcutsRef}
              tabIndex={-1}
              initial={{ opacity: 0, y: 8, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8, scale: 0.97 }}
              transition={{ duration: 0.16 }}
              className="sb-shortcuts-popover"
              role="dialog"
              aria-modal="true"
              aria-label="Keyboard Shortcuts"
            >
              <div className="sb-shortcuts-head">
                <span className="sb-shortcuts-title">Keyboard Shortcuts</span>
                <button
                  type="button"
                  className="sb-icon-btn"
                  onClick={() => setShortcutsOpen(false)}
                  aria-label="Close shortcuts"
                >
                  <X size={14} />
                </button>
              </div>
              <div className="sb-shortcuts-list">
                <div className="sb-shortcut-row">
                  <span>Switch workflow step</span>
                  <kbd className="sb-kbd">1 / 2 / 3</kbd>
                </div>
                <div className="sb-shortcut-row">
                  <span>Undo last change</span>
                  <kbd className="sb-kbd">⌘/Ctrl + Z</kbd>
                </div>
                <div className="sb-shortcut-row">
                  <span>Toggle Dispatch drawer</span>
                  <kbd className="sb-kbd">D</kbd>
                </div>
                <div className="sb-shortcut-row">
                  <span>Toggle Transcript drawer</span>
                  <kbd className="sb-kbd">T</kbd>
                </div>
                <div className="sb-shortcut-row">
                  <span>Close drawers &amp; popovers</span>
                  <kbd className="sb-kbd">Esc</kbd>
                </div>
                <div className="sb-shortcut-row">
                  <span>Toggle this guide</span>
                  <kbd className="sb-kbd">K</kbd>
                </div>
              </div>
            </motion.div>
          ) : null}
        </AnimatePresence>

        <button
          type="button"
          className="sb-shortcuts-fab"
          onClick={toggleShortcuts}
          aria-expanded={isShortcutsOpen}
          data-tooltip="Keyboard shortcuts (K)"
          data-tooltip-pos="top-right"
          aria-label="Keyboard shortcuts"
        >
          <HelpCircle size={15} />
          <span className="sb-shortcuts-label">Shortcuts</span>
        </button>
      </div>

      <div className="sb-sr-only" aria-live="polite" aria-atomic="true">
        {undoToast || liveMessage}
      </div>

      <AnimatePresence>
        {undoToast ? (
          <motion.div
            initial={{ opacity: 0, y: 16, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.96 }}
            transition={{ type: "spring", stiffness: 400, damping: 26 }}
            className="sb-undo-toast"
            role="status"
          >
            <span>{undoToast}</span>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
    </MotionConfig>
  );
}
