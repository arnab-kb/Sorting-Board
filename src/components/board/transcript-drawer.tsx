"use client";

import { useFocusTrap } from "@/hooks/useFocusTrap";
import { useSortingBoardStore } from "@/store/sorting-board-store";
import { AnimatePresence, motion } from "framer-motion";
import { Search, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";

interface ParsedTranscriptLine {
  index: number;
  raw: string;
  timestamp?: string;
  speaker?: string;
  text: string;
}

function normalizeForMatch(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function parseLine(raw: string, index: number): ParsedTranscriptLine {
  const match = raw.match(/^(?:\[(\d{1,2}:\d{2}(?::\d{2})?)\]\s*)?([^:]{1,40}):\s*(.+)$/);
  if (match) {
    return {
      index,
      raw,
      timestamp: match[1],
      speaker: match[2].trim(),
      text: match[3],
    };
  }
  const tsOnly = raw.match(/^\[(\d{1,2}:\d{2}(?::\d{2})?)\]\s*(.+)$/);
  if (tsOnly) {
    return {
      index,
      raw,
      timestamp: tsOnly[1],
      text: tsOnly[2],
    };
  }
  return { index, raw, text: raw };
}

export function TranscriptDrawer() {
  const isTranscriptOpen = useSortingBoardStore((s) => s.isTranscriptOpen);
  const highlightedQuote = useSortingBoardStore((s) => s.highlightedQuote);
  const rawTranscript = useSortingBoardStore((s) => s.rawTranscript);
  const closeTranscript = useSortingBoardStore((s) => s.closeTranscript);

  const [searchQuery, setSearchQuery] = useState("");
  const lineRefs = useRef<Map<number, HTMLDivElement>>(new Map());
  const drawerRef = useRef<HTMLElement | null>(null);

  useFocusTrap(isTranscriptOpen, drawerRef);

  const parsedLines = useMemo(() => {
    const rawLines = rawTranscript
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean);

    // If transcript is a single unformatted block without newlines, split on sentences.
    const lines =
      rawLines.length === 1 && rawLines[0].length > 180
        ? rawLines[0]
            .split(/(?<=[.!?])\s+/)
            .map((s) => s.trim())
            .filter(Boolean)
        : rawLines;

    return lines.map((line, idx) => parseLine(line, idx));
  }, [rawTranscript]);

  const highlightedIndex = useMemo(() => {
    if (!highlightedQuote) return -1;
    const target = normalizeForMatch(highlightedQuote);
    if (!target) return -1;

    // 1. Direct normalized substring match against full line or spoken text
    const exactIdx = parsedLines.findIndex((line) => {
      const normRaw = normalizeForMatch(line.raw);
      const normText = normalizeForMatch(line.text);
      return (
        normRaw.includes(target) ||
        normText.includes(target) ||
        (normText.length > 18 && target.includes(normText))
      );
    });
    if (exactIdx !== -1) return exactIdx;

    // 2. Fallback: token-overlap scoring for paraphrased/truncated quotes
    const tokens = target.split(" ").filter((t) => t.length > 3);
    if (tokens.length === 0) return -1;

    let bestIdx = -1;
    let bestScore = 0;
    for (let i = 0; i < parsedLines.length; i += 1) {
      const normLine = normalizeForMatch(parsedLines[i].raw);
      let hits = 0;
      for (const tok of tokens) {
        if (normLine.includes(tok)) hits += 1;
      }
      const score = hits / tokens.length;
      if (score > bestScore && score >= 0.45) {
        bestScore = score;
        bestIdx = i;
      }
    }
    return bestIdx;
  }, [highlightedQuote, parsedLines]);

  const visibleLines = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return parsedLines;
    return parsedLines.filter((line) => line.raw.toLowerCase().includes(q));
  }, [parsedLines, searchQuery]);

  useEffect(() => {
    if (!isTranscriptOpen || highlightedIndex < 0) return;
    const timer = setTimeout(() => {
      setSearchQuery("");
      const node = lineRefs.current.get(highlightedIndex);
      node?.scrollIntoView({ behavior: "smooth", block: "center" });
    }, 180);
    return () => clearTimeout(timer);
  }, [isTranscriptOpen, highlightedIndex, highlightedQuote]);

  return (
    <AnimatePresence>
      {isTranscriptOpen ? (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          className="sb-transcript-backdrop"
          onClick={closeTranscript}
          role="presentation"
        >
          <motion.aside
            ref={drawerRef}
            tabIndex={-1}
            role="dialog"
            aria-modal="true"
            initial={{ x: "-100%" }}
            animate={{ x: 0 }}
            exit={{ x: "-100%" }}
            transition={{ type: "spring", stiffness: 360, damping: 34 }}
            className="sb-transcript-drawer"
            onClick={(e) => e.stopPropagation()}
            aria-label="Original Transcript"
          >
            <div className="sb-transcript-head">
              <div className="sb-transcript-head-top">
                <h2 className="sb-transcript-title">Original Transcript</h2>
                <button
                  type="button"
                  className="sb-icon-btn"
                  onClick={closeTranscript}
                  aria-label="Close transcript"
                >
                  <X size={16} />
                </button>
              </div>

              <div className="sb-transcript-search">
                <Search size={13} className="sb-transcript-search-icon" />
                <input
                  type="text"
                  className="sb-transcript-search-input"
                  placeholder="Filter transcript"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                />
                {searchQuery ? (
                  <button
                    type="button"
                    className="sb-transcript-clear"
                    onClick={() => setSearchQuery("")}
                    aria-label="Clear search"
                  >
                    <X size={12} />
                  </button>
                ) : null}
              </div>
            </div>

            <div className="sb-transcript-body">
              {visibleLines.length === 0 ? (
                <div className="sb-transcript-empty">
                  {parsedLines.length === 0
                    ? "No transcript available"
                    : "No matching lines"}
                </div>
              ) : (
                visibleLines.map((line) => {
                  const isHighlighted = line.index === highlightedIndex;
                  return (
                    <div
                      key={line.index}
                      ref={(node) => {
                        if (node) lineRefs.current.set(line.index, node);
                        else lineRefs.current.delete(line.index);
                      }}
                      className={`sb-transcript-line ${
                        isHighlighted ? "sb-transcript-line-highlight" : ""
                      }`}
                    >
                      {line.timestamp ? (
                        <span className="sb-transcript-ts">[{line.timestamp}]</span>
                      ) : null}
                      {line.speaker ? (
                        <span className="sb-transcript-speaker">{line.speaker}:</span>
                      ) : null}
                      <span className="sb-transcript-text">{line.text}</span>
                    </div>
                  );
                })
              )}
            </div>
          </motion.aside>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
