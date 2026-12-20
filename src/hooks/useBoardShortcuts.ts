"use client";

import { useSortingBoardStore } from "@/store/sorting-board-store";
import { useEffect } from "react";

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return true;
  return target.isContentEditable || target.closest('[contenteditable="true"]') !== null;
}

export function useBoardShortcuts(enabled: boolean) {
  useEffect(() => {
    if (!enabled) return;

    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        if (isEditableTarget(e.target) && e.target instanceof HTMLElement) {
          e.target.blur();
        }
        useSortingBoardStore.getState().closeAllOverlays();
        return;
      }

      if (isEditableTarget(e.target)) return;

      const store = useSortingBoardStore.getState();

      if ((e.metaKey || e.ctrlKey) && !e.shiftKey && e.key.toLowerCase() === "z") {
        e.preventDefault();
        store.undo();
        return;
      }

      if (e.metaKey || e.ctrlKey || e.altKey) return;

      const key = e.key.toLowerCase();
      if (key === "1") {
        e.preventDefault();
        store.setWorkspaceMode("swift-deal");
      } else if (key === "2") {
        e.preventDefault();
        store.setWorkspaceMode("kanban");
      } else if (key === "3") {
        e.preventDefault();
        store.setWorkspaceMode("schedule");
      } else if (key === "d" && store.workspaceMode !== "swift-deal") {
        e.preventDefault();
        store.toggleDispatch();
      } else if (key === "t") {
        e.preventDefault();
        if (store.isTranscriptOpen) {
          store.closeTranscript();
        } else {
          store.openTranscript();
        }
      } else if (key === "k") {
        e.preventDefault();
        store.toggleShortcuts();
      }
    }

    window.addEventListener("keydown", handleKeyDown, true);
    return () => window.removeEventListener("keydown", handleKeyDown, true);
  }, [enabled]);
}
