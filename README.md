<div align="center">
  <img src="src/app/icon.svg" alt="Sorting Board logo" width="64" height="64" />
  <h1>Sorting Board</h1>
  <p><strong>Turn raw meeting transcripts into a tactile 3-step triage workspace — not a wall of chat text.</strong></p>

  <p>
    <img src="https://img.shields.io/badge/OpenUI%20Lang-1.3.0-191816?style=flat-square" alt="OpenUI Lang" />
    <img src="https://img.shields.io/badge/Next.js-16-000000?style=flat-square" alt="Next.js 16" />
    <img src="https://img.shields.io/badge/Zustand-Persisted-525866?style=flat-square" alt="Zustand" />
    <img src="https://img.shields.io/badge/Monid-Live%20Fact%20Check-2D6A4F?style=flat-square" alt="Monid Live Fact Check" />
    <img src="https://img.shields.io/badge/License-MIT-E6E4DD?style=flat-square" alt="MIT License" />
  </p>

  <p><code>01 Sort</code> (Swift Deal Table) → <code>02 Organize</code> (Kanban Board) → <code>03 Schedule</code> (Weekly Priority Timeline)</p>
  <p><strong><a href="https://sorting-board.netlify.app/">Try the Live App →</a></strong></p>
</div>

---

## Overview

Most meeting assistants turn a messy transcript into another wall of text you still have to read, verify, and copy into Slack or your calendar.

**Sorting Board** turns raw meeting notes directly into an interactive workspace powered by **OpenUI Lang**. Paste a transcript (or try the built-in **Run Demo** walkthrough), sort extracted cards with your keyboard, verify open claims against live web data with **Monid**, drag tasks across an infinite weekly timeline, and export clean updates in one click.

---

## Preview

| Landing & Run Demo | 01 Sort — Swift Deal Table |
| :---: | :---: |
| ![Landing](docs/landing.png) | ![Sort](docs/sort.png) |

| 02 Organize — Kanban Board | 03 Schedule — Weekly Priority Timeline |
| :---: | :---: |
| ![Organize](docs/organize.png) | ![Schedule](docs/schedule.png) |

---

## How It Works

```mermaid
flowchart LR
  A["Raw Transcript\n(Paste / .txt / .md / Demo)"] --> B["POST /api/triage\n(OpenUI Lang Stream)"]
  B --> C["&lt;Renderer /&gt;\n(@openuidev/react-lang)"]
  C --> D["Zustand Store\n(Persisted localStorage + Undo)"]
  D --> E["01 Sort\nSwift Deal Table"]
  E --> F["02 Organize\nKanban Board"]
  F --> G["03 Schedule\nInfinite Weekly Timeline"]
  F -. "Verify fact" .-> H["POST /api/enrich\n(Monid Discover → Inspect → Run)"]
  G --> I["Dispatch &amp; Export\nSlack · Email · Markdown · CSV · .ics"]
```

### OpenUI Lang Component Library

Defined in [`src/lib/library.tsx`](src/lib/library.tsx) and compiled to [`src/generated/spec.json`](src/generated/spec.json):

| Component | Purpose |
| :--- | :--- |
| `TriageHeader` | Meeting title, speaker filter pills, progress counter, and workflow handoffs |
| `ActionItemCard` | Priority badge (`P0`/`P1`/`P2`), owner reassignment, date + TBD picker, inline edit, and Monid verification |
| `AmbiguityResolver` | Open questions extracted from the transcript with margin-note quotes and one-click resolution options |
| `DecisionChip` | Locked/reopened meeting decisions with inline editing and deletion |
| `LiveDispatchPanel` | Compiled Slack, Email, and Markdown summaries with Mail, CSV, and `.ics` calendar exports |
| `SortingBoard` | Root workspace orchestrating the 3-step stepper and persisted client state |

---

## Features

- **01 Sort — Swift Deal Table**: Card-dealing triage using drag-and-drop or `W`/`A`/`S`/`D` / Arrow keys to route items into *Do Now (P0)*, *Scheduled*, *Needs Clarification*, or *Dismiss*.
- **02 Organize — Kanban Board**: Three-column board with cross-column and same-column reordering, wide horizontal inline editing, a date + TBD picker, and manual card/decision creation.
- **03 Schedule — Weekly Priority Timeline**: Infinite horizontally scrollable Monday-first timeline with full-day scroll snapping, live visible-week navigation, `Sat`/`Sun` toggles, past-day read-only guards, and automatic priority sorting (`P0 → P1 → P2`).
- **Live Fact Verification (Monid)**: Click **Verify fact** on eligible cards to run Monid's `Discover → Inspect → Run` loop with a 15s timeout, retry handling, and an **Unverified · No matching live source** badge when no matching dataset exists.
- **Interactive Demo & Personalization**: Click **Run Demo** on the landing page for a guided 4-step walkthrough; add your name and role for tailored Slack and Email signatures.
- **Transcript Drawer**: Click the quote icon on any card to jump directly to the highlighted line in the source transcript.
- **Resilient State & Error Handling**: Validates transcript length (`20–50,000` chars), supports stream **Cancel** and **Retry**, aborts stale Monid requests on meeting switch, guards `localStorage` against corruption/quota limits, and provides clipboard fallbacks.

---

## Keyboard Shortcuts

| Shortcut | Action |
| :--- | :--- |
| `1` / `2` / `3` | Jump to **01 Sort**, **02 Organize**, or **03 Schedule** |
| `D` | Toggle **Dispatch** drawer |
| `T` | Toggle **Transcript** drawer |
| `K` | Open Keyboard Shortcuts guide |
| `⌘/Ctrl + Z` | Undo last change |
| `Esc` | Close active drawer or popover |

---

## Getting Started

**Try it online:** [https://sorting-board.netlify.app/](https://sorting-board.netlify.app/) — or run it locally:

1. **Install dependencies**
   ```bash
   npm install
   ```

2. **Configure environment variables**
   ```bash
   cp .env.example .env
   ```

   | Variable | Required | Description |
   | :--- | :---: | :--- |
   | `THESYS_API_KEY` | Yes | Generated via `npx @openuidev/cli@latest generate-api-key` |
   | `MONID_API_KEY` | Optional | Enables live **Verify fact** lookups via `/api/enrich` |
   | `DEMO_USER_ID` | Optional | OpenUI Cloud identifier |
   | `APP_ID` | Optional | OpenUI Cloud identifier |

3. **Run the development server**
   ```bash
   npm run dev
   ```

4. Open [http://localhost:3000](http://localhost:3000), paste a meeting transcript (or click **Run Demo**), and start sorting.

---

## Project Structure

```text
src/
├── app/
│   ├── api/triage/route.ts        # Streaming OpenUI Lang endpoint
│   ├── api/enrich/route.ts        # Monid Discover → Inspect → Run loop
│   └── page.tsx                   # App entry point
├── components/
│   ├── board/                     # Workspace, Swift Deal, Kanban, Stepper, Transcript
│   ├── PriorityTimeline.tsx       # Infinite horizontally scrollable timeline
│   ├── DemoTour.tsx               # 4-step interactive demo guide
│   ├── OnboardingModal.tsx        # Personalization modal
│   ├── InlineEditPopover.tsx      # Wide horizontal inline editor
│   └── DueDatePopover.tsx         # Date + TBD picker
├── lib/
│   ├── library.tsx                # OpenUI component library definitions
│   ├── enrich-client.ts           # Timeout, abort & unverified-source handling
│   ├── timeline.ts                # Multi-week bucket & date mapping helpers
│   └── export.ts                  # Slack, Email, Markdown, CSV & .ics exporters
└── store/
    └── sorting-board-store.ts     # Persisted Zustand store + undo stack
```

---

## License

[MIT](LICENSE)
