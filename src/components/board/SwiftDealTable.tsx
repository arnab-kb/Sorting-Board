"use client";

import { runMonidEnrichment } from "@/lib/enrich-client";
import { formatDueDateLabel } from "@/lib/timeline";
import { useSortingBoardStore } from "@/store/sorting-board-store";
import confetti from "canvas-confetti";
import { AnimatePresence, motion, type PanInfo } from "framer-motion";
import {
  Archive,
  Check,
  Clock,
  Flame,
  Globe,
  HelpCircle,
  MessageSquareQuote,
  Plus,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";

type DealDirection = "urgent" | "scheduled" | "clarify" | "dismiss";

interface DealCardItem {
  kind: "action" | "ambiguity";
  id: string;
  title: string;
  subtitle: string;
  owner: string;
  dueDate: string;
  priority: string;
  quote: string;
  canEnrich: boolean;
  suggestedQuery?: string;
  enriching?: boolean;
  enrichError?: string;
  fact?: string;
  sourceUrl?: string;
  suggestedOptions?: string[];
}

const RADAR_MESSAGES = [
  "Scanning live documentation…",
  "Fact-checking competitor pricing…",
  "Verifying external sources…",
];

function fireMiniBurst(color: string) {
  if (
    typeof window !== "undefined" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  ) {
    return;
  }
  confetti({
    particleCount: 18,
    spread: 45,
    startVelocity: 22,
    scalar: 0.7,
    origin: { y: 0.55 },
    colors: [color, "#C85A32", "#2D6A4F"],
    disableForReducedMotion: true,
  });
}

export function SwiftDealTable() {
  const actionItems = useSortingBoardStore((s) => s.actionItems);
  const ambiguities = useSortingBoardStore((s) => s.ambiguities);
  const participants = useSortingBoardStore((s) => s.participants);
  const rawTranscript = useSortingBoardStore((s) => s.rawTranscript);
  const participantFilter = useSortingBoardStore((s) => s.participantFilter);
  const setParticipantFilter = useSortingBoardStore((s) => s.setParticipantFilter);
  const reassignOwner = useSortingBoardStore((s) => s.reassignOwner);
  const moveCardToColumn = useSortingBoardStore((s) => s.moveCardToColumn);
  const dismissActionItem = useSortingBoardStore((s) => s.dismissActionItem);
  const resolveAmbiguity = useSortingBoardStore((s) => s.resolveAmbiguity);
  const openTranscript = useSortingBoardStore((s) => s.openTranscript);
  const setWorkspaceMode = useSortingBoardStore((s) => s.setWorkspaceMode);

  const [dealtIds, setDealtIds] = useState<string[]>([]);
  const [exitDir, setExitDir] = useState<DealDirection | null>(null);
  const [activePad, setActivePad] = useState<DealDirection | null>(null);
  const [radarMsgIdx, setRadarMsgIdx] = useState(0);
  const [customOwner, setCustomOwner] = useState("");

  const deck: DealCardItem[] = useMemo(() => {
    const ambCards: DealCardItem[] = ambiguities
      .filter((a) => !a.resolvedOption)
      .map((a) => ({
        kind: "ambiguity",
        id: a.id,
        title: a.question,
        subtitle: "Open question",
        owner: "Unassigned",
        dueDate: "TBD",
        priority: "Clarify",
        quote: a.contextQuote,
        canEnrich: a.canEnrich,
        suggestedQuery: a.suggestedQuery,
        enriching: a.enriching,
        enrichError: a.enrichError,
        fact: a.enrichment?.fact,
        sourceUrl: a.enrichment?.sourceUrl,
        suggestedOptions: a.suggestedOptions,
      }));

    const actCards: DealCardItem[] = actionItems
      .filter((a) => !a.dismissed && (!participantFilter || a.owner === participantFilter))
      .map((a) => ({
        kind: "action",
        id: a.id,
        title: a.task,
        subtitle: "Action item",
        owner: a.owner,
        dueDate: a.dueDate,
        priority: a.priority,
        quote: a.sourceQuote,
        canEnrich: a.canEnrich,
        suggestedQuery: a.suggestedQuery,
        enriching: a.enriching,
        enrichError: a.enrichError,
        fact: a.enrichment?.fact,
        sourceUrl: a.enrichment?.sourceUrl,
      }));

    return [...ambCards, ...actCards];
  }, [ambiguities, actionItems, participantFilter]);

  const remainingDeck = useMemo(
    () => deck.filter((card) => !dealtIds.includes(`${card.kind}:${card.id}`)),
    [deck, dealtIds],
  );

  const currentCard = remainingDeck[0] ?? null;
  const totalDeckCount = deck.length;
  const dealtCount = totalDeckCount - remainingDeck.length;
  const currentIndex = currentCard ? dealtCount + 1 : totalDeckCount;

  const tickerLines = useMemo(() => {
    return rawTranscript
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean)
      .slice(0, 8);
  }, [rawTranscript]);

  useEffect(() => {
    if (!currentCard?.enriching) return;
    const timer = setInterval(() => {
      setRadarMsgIdx((i) => (i + 1) % RADAR_MESSAGES.length);
    }, 1100);
    return () => clearInterval(timer);
  }, [currentCard?.enriching]);

  const dealCardToTarget = useCallback(
    (direction: DealDirection) => {
      if (!currentCard) return;
      setExitDir(direction);
      setActivePad(direction);

      if (direction === "urgent") {
        fireMiniBurst("#DC2626");
        moveCardToColumn(currentCard.kind, currentCard.id, "urgent");
      } else if (direction === "scheduled") {
        fireMiniBurst("#4A7C9B");
        moveCardToColumn(currentCard.kind, currentCard.id, "scheduled");
      } else if (direction === "clarify") {
        fireMiniBurst("#D97706");
        if (currentCard.kind === "action") {
          moveCardToColumn("action", currentCard.id, "clarify");
        }
      } else if (direction === "dismiss") {
        fireMiniBurst("#595751");
        if (currentCard.kind === "action") {
          dismissActionItem(currentCard.id);
        } else {
          resolveAmbiguity(
            currentCard.id,
            currentCard.suggestedOptions?.[0] ?? currentCard.title,
            "scheduled",
          );
        }
      }

      const key = `${currentCard.kind}:${currentCard.id}`;
      setTimeout(() => {
        setDealtIds((prev) => (prev.includes(key) ? prev : [...prev, key]));
        setActivePad(null);
      }, 150);
    },
    [currentCard, moveCardToColumn, dismissActionItem, resolveAmbiguity],
  );

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (
        e.target instanceof HTMLElement &&
        (e.target.tagName === "INPUT" ||
          e.target.tagName === "TEXTAREA" ||
          e.target.isContentEditable)
      ) {
        return;
      }
      if (!currentCard) return;

      const k = e.key.toLowerCase();
      if (e.key === "ArrowUp" || k === "w") {
        e.preventDefault();
        dealCardToTarget("urgent");
      } else if (e.key === "ArrowDown" || k === "s") {
        e.preventDefault();
        dealCardToTarget("scheduled");
      } else if (e.key === "ArrowLeft" || k === "a") {
        e.preventDefault();
        dealCardToTarget("clarify");
      } else if (e.key === "ArrowRight" || k === "d") {
        e.preventDefault();
        dealCardToTarget("dismiss");
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [currentCard, dealCardToTarget]);

  function handleDragEnd(_: unknown, info: PanInfo) {
    const { x, y } = info.offset;
    const { x: vx, y: vy } = info.velocity;
    const threshold = 75;
    const velThreshold = 320;

    if (y < -threshold || vy < -velThreshold) {
      dealCardToTarget("urgent");
    } else if (y > threshold || vy > velThreshold) {
      dealCardToTarget("scheduled");
    } else if (x < -threshold || vx < -velThreshold) {
      dealCardToTarget("clarify");
    } else if (x > threshold || vx > velThreshold) {
      dealCardToTarget("dismiss");
    }
  }

  const exitVariants: Record<DealDirection, { x?: number; y?: number; scale: number; opacity: number }> = {
    urgent: { y: -160, scale: 0.72, opacity: 0 },
    scheduled: { y: 160, scale: 0.72, opacity: 0 },
    clarify: { x: -180, scale: 0.72, opacity: 0 },
    dismiss: { x: 180, scale: 0.72, opacity: 0 },
  };

  return (
    <div className="sb-felt-table">
      <div className="sb-deal-layout">
        {/* Left: Meeting Ticker Tape */}
        <aside className="sb-ticker-panel" aria-label="Meeting ticker tape">
          <div className="sb-ticker-head">
            <span className="sb-ticker-dot" />
            <span>Transcript Tape</span>
          </div>
          <div className="sb-ticker-feed">
            {tickerLines.length === 0 ? (
              <div className="sb-ticker-line">No raw lines</div>
            ) : (
              tickerLines.map((line, idx) => (
                <div key={idx} className="sb-ticker-line">
                  {line}
                </div>
              ))
            )}
          </div>
        </aside>

        {/* Center: Card Dealing Arena */}
        <div className="sb-deal-arena">
          <div className="sb-deck-status">
            <span className="sb-deck-counter">
              Card {Math.min(currentIndex, totalDeckCount)} of {totalDeckCount}
            </span>
            <div className="sb-deck-bars" aria-hidden="true">
              {deck.map((c, idx) => (
                <span
                  key={`${c.kind}:${c.id}`}
                  className={`sb-deck-bar ${idx < dealtCount ? "sb-deck-bar-done" : ""}`}
                />
              ))}
            </div>
          </div>

          <div className="sb-launchpad-grid">
            {/* Top Target: Do Now P0 */}
            <button
              type="button"
              className={`sb-launchpad sb-pad-top ${
                activePad === "urgent" ? "sb-pad-hit" : ""
              }`}
              onClick={() => dealCardToTarget("urgent")}
              disabled={!currentCard}
            >
              <Flame size={15} />
              <span>Do Now (P0)</span>
              <kbd className="sb-kbd">↑ / W</kbd>
            </button>

            <div className="sb-launchpad-middle">
              {/* Left Target: Needs Clarify / Monid */}
              <button
                type="button"
                className={`sb-launchpad sb-pad-left ${
                  activePad === "clarify" ? "sb-pad-hit" : ""
                }`}
                onClick={() => dealCardToTarget("clarify")}
                disabled={!currentCard}
              >
                <HelpCircle size={15} />
                <span>Clarify</span>
                <kbd className="sb-kbd">← / A</kbd>
              </button>

              {/* Center Dealt Card */}
              <div className="sb-deck-stage">
                <AnimatePresence mode="wait">
                  {currentCard ? (
                    <motion.div
                      key={`${currentCard.kind}:${currentCard.id}`}
                      className="sb-dealt-card"
                      drag
                      dragConstraints={{ left: 0, right: 0, top: 0, bottom: 0 }}
                      dragElastic={0.45}
                      onDragEnd={handleDragEnd}
                      whileDrag={{ scale: 1.03, rotate: 2, cursor: "grabbing" }}
                      initial={{ y: -28, scale: 0.94, rotate: -2, opacity: 0 }}
                      animate={{ y: 0, scale: 1, rotate: 0, opacity: 1 }}
                      exit={exitDir ? exitVariants[exitDir] : { opacity: 0, scale: 0.8 }}
                      transition={{ type: "spring", stiffness: 320, damping: 24 }}
                    >
                      {currentCard.enriching ? (
                        <div className="sb-radar-overlay" aria-live="polite">
                          <div className="sb-radar-scanline" />
                          <span className="sb-radar-badge">
                            {RADAR_MESSAGES[radarMsgIdx]}
                          </span>
                        </div>
                      ) : null}

                      <div className="sb-dealt-top">
                        <span className="sb-dealt-type">
                          {currentCard.subtitle} • {currentCard.priority}
                        </span>
                        {currentCard.quote ? (
                          <button
                            type="button"
                            className="sb-icon-btn"
                            data-tooltip="View in transcript"
                            aria-label="View in transcript"
                            onClick={() => openTranscript(currentCard.quote)}
                          >
                            <MessageSquareQuote size={14} />
                          </button>
                        ) : null}
                      </div>

                      <h3 className="sb-dealt-title">{currentCard.title}</h3>

                      <div className="sb-dealt-meta">
                        <span>Due {formatDueDateLabel(currentCard.dueDate)}</span>
                      </div>

                      {currentCard.kind === "action" ? (
                        <div
                          className="sb-dealt-owners"
                          onPointerDown={(e) => e.stopPropagation()}
                        >
                          <span className="sb-dealt-owners-label">Owner:</span>
                          {Array.from(
                            new Set([...participants, currentCard.owner].filter(Boolean)),
                          ).map((person) => {
                            const selected = person === currentCard.owner;
                            return (
                              <button
                                key={person}
                                type="button"
                                className={`sb-dealt-owner-chip ${
                                  selected ? "sb-dealt-owner-chip-active" : ""
                                }`}
                                onClick={() => reassignOwner(currentCard.id, person)}
                              >
                                {person}
                              </button>
                            );
                          })}
                          <form
                            className="sb-dealt-owner-add"
                            onSubmit={(e) => {
                              e.preventDefault();
                              const trimmed = customOwner.trim();
                              if (!trimmed) return;
                              reassignOwner(currentCard.id, trimmed);
                              setCustomOwner("");
                            }}
                          >
                            <input
                              type="text"
                              className="sb-dealt-owner-input"
                              placeholder="+ Owner"
                              aria-label="Add custom owner"
                              value={customOwner}
                              onChange={(e) => setCustomOwner(e.target.value)}
                            />
                            {customOwner.trim() ? (
                              <button
                                type="submit"
                                className="sb-dealt-owner-submit"
                                aria-label="Assign custom owner"
                              >
                                <Plus size={11} />
                              </button>
                            ) : null}
                          </form>
                        </div>
                      ) : (
                        <div className="sb-dealt-meta">
                          <span>Owner: {currentCard.owner}</span>
                        </div>
                      )}

                      {currentCard.fact ? (
                        <div className="sb-monid-inset sb-monid-inset-golden">
                          <div className="sb-wax-seal">
                            <Check size={11} />
                            <span>Verified</span>
                          </div>
                          <span>{currentCard.fact}</span>
                        </div>
                      ) : null}

                      {currentCard.enrichError ? (
                        <div className="sb-enrich-error">{currentCard.enrichError}</div>
                      ) : null}

                      {currentCard.canEnrich &&
                      currentCard.suggestedQuery &&
                      !currentCard.fact ? (
                        <button
                          type="button"
                          className="sb-enrich-btn"
                          disabled={Boolean(currentCard.enriching)}
                          onClick={async () => {
                            const ok = await runMonidEnrichment(
                              currentCard.kind,
                              currentCard.id,
                              currentCard.suggestedQuery!,
                            );
                            if (ok) fireMiniBurst("#C85A32");
                          }}
                        >
                          <Globe size={13} />
                          <span>
                            {currentCard.enriching
                              ? "Scanning live sources…"
                              : "Verify fact"}
                          </span>
                        </button>
                      ) : null}

                      <div className="sb-deal-hint">
                        Drag card toward any corner or use arrow keys
                      </div>
                    </motion.div>
                  ) : (
                    <motion.div
                      key="deck-done"
                      initial={{ opacity: 0, scale: 0.95 }}
                      animate={{ opacity: 1, scale: 1 }}
                      className="sb-deck-complete"
                    >
                      <Check size={24} className="sb-check-svg" />
                      <h3>
                        {participantFilter
                          ? `No remaining cards for ${participantFilter}`
                          : "All cards dealt"}
                      </h3>
                      <p>
                        {participantFilter
                          ? "Clear the speaker filter to deal the rest of the meeting, or switch to Kanban Board."
                          : "Every item from this meeting has been sorted onto your board."}
                      </p>
                      <div className="sb-deck-complete-actions">
                        {participantFilter ? (
                          <button
                            type="button"
                            className="sb-copy-primary-btn"
                            onClick={() => setParticipantFilter(null)}
                          >
                            <span>Show All Speakers</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            className="sb-copy-primary-btn"
                            onClick={() => {
                              setDealtIds([]);
                              setWorkspaceMode("kanban");
                            }}
                          >
                            <span>Review on Board →</span>
                          </button>
                        )}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              {/* Right Target: Dismiss */}
              <button
                type="button"
                className={`sb-launchpad sb-pad-right ${
                  activePad === "dismiss" ? "sb-pad-hit" : ""
                }`}
                onClick={() => dealCardToTarget("dismiss")}
                disabled={!currentCard}
              >
                <Archive size={15} />
                <span>Dismiss</span>
                <kbd className="sb-kbd">→ / D</kbd>
              </button>
            </div>

            {/* Bottom Target: Scheduled P1/P2 */}
            <button
              type="button"
              className={`sb-launchpad sb-pad-bottom ${
                activePad === "scheduled" ? "sb-pad-hit" : ""
              }`}
              onClick={() => dealCardToTarget("scheduled")}
              disabled={!currentCard}
            >
              <Clock size={15} />
              <span>Scheduled (P1/P2)</span>
              <kbd className="sb-kbd">↓ / S</kbd>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
