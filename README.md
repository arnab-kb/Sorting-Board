# Sorting Board

**Sorting Board** is an interactive post-meeting triage workspace built for the **Burn the Chat — Application Track** using **Next.js**, **OpenUI Lang** (`@openuidev/react-lang`), **Zustand**, and **Monid** live web enrichment. Instead of returning walls of chat text, it turns raw meeting transcripts into a tactile 3-step workspace:

`01 Sort` (Swift Deal Table) → `02 Organize` (Kanban Board) → `03 Schedule` (Weekly Priority Timeline)

## Architecture & OpenUI Lang

- **OpenUI Component Library** ([src/lib/library.tsx](src/lib/library.tsx)): Registers `TriageHeader`, `ActionItemCard`, `AmbiguityResolver`, `DecisionChip`, `LiveDispatchPanel`, and `SortingBoard`.
- **Streaming Triage Route** ([src/app/api/triage/route.ts](src/app/api/triage/route.ts)): Streams OpenUI Lang directly from the model into `<Renderer>` ([src/components/board/sorting-board-workspace.tsx](src/components/board/sorting-board-workspace.tsx)) and hydrates into a persisted Zustand store ([src/store/sorting-board-store.ts](src/store/sorting-board-store.ts)) so all client-side triage, drag-and-drop, inline editing, and exports happen instantaneously.
- **Live Fact Verification** ([src/app/api/enrich/route.ts](src/app/api/enrich/route.ts)): Uses Monid's `Discover → Inspect → Run` loop (with schema-aware input building, async run polling, 15s timeout, retry handling, and unverified-source detection) when clicking **Verify fact** on enrichable cards.

## Key Features

- **01 Sort — Swift Deal Table**: Tactile card-dealing triage with keyboard (`W/A/S/D` or Arrow keys) and drag-to-target sorting, plus speaker filtering and owner reassignment.
- **02 Organize — Kanban Board**: 3-column board (*Needs Clarification*, *Do Now (P0)*, *Scheduled (P1/P2)*) with cross-column and same-column drag-and-drop, wide horizontal inline text editing, date + TBD picker, manual card/decision creation, and locked/reopened decision chips.
- **03 Schedule — Weekly Priority Timeline**: Infinite horizontally scrollable Monday-first timeline with full-day scroll snapping, live visible-week header navigation, `Sat`/`Sun` toggles, past-day read-only guards, and priority auto-sorting (`P0 → P1 → P2`).
- **Interactive Demo Guide & Onboarding**: Click **Run Demo** on the landing page for a guided 4-step walkthrough, and personalize your name/role for tailored Slack & Email dispatch signatures.
- **Transcript Drawer & Dispatch**: Jump from any card's quote icon straight to the highlighted line in the original transcript, then copy or export to **Mail**, **Slack**, **Markdown**, **CSV**, or **.ics calendar reminders**.
- **Keyboard Shortcuts**: `1 / 2 / 3` (switch steps), `D` (Dispatch), `T` (Transcript), `K` (Shortcuts guide), `Cmd/Ctrl + Z` (Undo), `Esc` (close overlays).

## Getting Started

1. Install dependencies:
   ```bash
   npm install
   ```
2. Copy `.env.example` to `.env` and add your keys:
   ```bash
   cp .env.example .env
   ```
   - `THESYS_API_KEY`: Generate with `npx @openuidev/cli@latest generate-api-key`
   - `MONID_API_KEY`: Your Monid API key for live **Verify fact** lookups
3. Run the development server:
   ```bash
   npm run dev
   ```
4. Open [http://localhost:3000](http://localhost:3000), paste any meeting transcript (or click one of the 3 sample presets), and sort your meeting.
