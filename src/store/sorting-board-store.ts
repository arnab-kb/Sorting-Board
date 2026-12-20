import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

export type Priority = "P0" | "P1" | "P2";
export type DecisionStatus = "locked" | "reopened";
export type DispatchFormat = "slack" | "email" | "markdown";
export type BoardColumn = "clarify" | "urgent" | "scheduled";
export type WorkspaceMode = "kanban" | "swift-deal" | "schedule";

export interface UserProfile {
  name: string;
  role: string;
  orgSize: string;
  completedOnboarding: boolean;
}

export interface EnrichmentResult {
  fact: string;
  provider: string;
  endpoint: string;
  sourceUrl?: string;
  fetchedAt: string;
  verified?: boolean;
}

export interface ActionItemInput {
  id: string;
  task: string;
  owner: string;
  dueDate: string;
  priority: Priority;
  sourceQuote: string;
  canEnrich: boolean;
  suggestedQuery?: string;
}

export interface ActionItemState extends ActionItemInput {
  column: BoardColumn;
  dismissed: boolean;
  enrichment?: EnrichmentResult;
  enriching?: boolean;
  enrichError?: string;
  fromAmbiguityId?: string;
}

export interface AmbiguityInput {
  id: string;
  question: string;
  contextQuote: string;
  suggestedOptions: string[];
  canEnrich: boolean;
  suggestedQuery?: string;
}

export interface AmbiguityState extends AmbiguityInput {
  column: BoardColumn;
  resolvedOption?: string;
  promotedActionId?: string;
  enrichment?: EnrichmentResult;
  enriching?: boolean;
  enrichError?: string;
}

export interface DecisionInput {
  id: string;
  decision: string;
  rationale: string;
  status: DecisionStatus;
}

export type DecisionState = DecisionInput;

export interface SavedMeeting {
  id: string;
  title: string;
  createdAt: number;
  updatedAt: number;
  rawTranscript: string;
  openuiCode: string;
  participants: string[];
  noiseFilteredCount: number;
  actionItems: ActionItemState[];
  ambiguities: AmbiguityState[];
  decisions: DecisionState[];
}

export interface UndoSnapshot {
  actionItems: ActionItemState[];
  ambiguities: AmbiguityState[];
  decisions: DecisionState[];
  label: string;
}

export interface BoardHydrationPayload {
  meetingTitle: string;
  participants: string[];
  noiseFilteredCount: number;
  actionItems: ActionItemInput[];
  ambiguities: AmbiguityInput[];
  decisions: DecisionInput[];
  defaultFormat?: DispatchFormat;
}

interface SortingBoardStore {
  _hasHydrated: boolean;
  isHydrated: boolean;
  activeMeetingId: string | null;
  meetings: Record<string, SavedMeeting>;
  userProfile: UserProfile;
  isProfileModalOpen: boolean;
  pendingDispatchAfterOnboarding: boolean;
  demoTourStep: number | null;

  meetingTitle: string;
  rawTranscript: string;
  participants: string[];
  noiseFilteredCount: number;
  participantFilter: string | null;
  actionItems: ActionItemState[];
  ambiguities: AmbiguityState[];
  decisions: DecisionState[];
  dispatchFormat: DispatchFormat;
  dispatchOpen: boolean;
  dispatchPulseKey: number;
  workspaceMode: WorkspaceMode;
  visitedSteps: WorkspaceMode[];
  timelineIncludeSat: boolean;
  timelineIncludeSun: boolean;
  isTranscriptOpen: boolean;
  highlightedQuote: string | null;
  isShortcutsOpen: boolean;
  undoStack: UndoSnapshot[];
  undoToast: string | null;
  boardLoadedAt: number | null;
  sortedInSeconds: number | null;
  hasCelebrated: boolean;
  lastDismissed: { id: string; task: string } | null;

  setHasHydrated: (hydrated: boolean) => void;
  completeOnboarding: (profile: Omit<UserProfile, "completedOnboarding">) => void;
  setProfileModalOpen: (open: boolean) => void;
  setRawTranscript: (rawTranscript: string) => void;
  openTranscript: (quote?: string) => void;
  closeTranscript: () => void;
  hydrateBoard: (payload: BoardHydrationPayload) => void;
  saveStreamedMeeting: (rawTranscript: string, openuiCode: string) => string;
  loadMeeting: (id: string) => SavedMeeting | null;
  deleteMeeting: (id: string) => void;

  setParticipantFilter: (participant: string | null) => void;
  reassignOwner: (id: string, owner: string) => void;
  cyclePriority: (id: string) => void;
  updateActionItem: (
    id: string,
    partial: Partial<Pick<ActionItemState, "task" | "dueDate" | "owner" | "priority">>,
  ) => void;
  addActionItem: (column: BoardColumn, task: string) => void;
  moveCardToColumn: (
    kind: "action" | "ambiguity",
    id: string,
    targetColumn: BoardColumn,
    targetId?: string,
    position?: "before" | "after",
  ) => void;
  dismissActionItem: (id: string) => void;
  undoDismiss: (id?: string) => void;
  clearUndoToast: () => void;
  resolveAmbiguity: (
    id: string,
    option: string,
    targetColumn?: BoardColumn,
  ) => void;
  toggleDecision: (id: string) => void;
  updateDecision: (
    id: string,
    partial: Partial<Pick<DecisionState, "decision" | "rationale" | "status">>,
  ) => void;
  addDecision: (decision: string) => void;
  removeDecision: (id: string) => void;
  setItemEnriching: (
    kind: "action" | "ambiguity",
    id: string,
    enriching: boolean,
    error?: string,
  ) => void;
  setItemEnrichment: (
    kind: "action" | "ambiguity",
    id: string,
    enrichment: EnrichmentResult,
  ) => void;
  setDispatchFormat: (format: DispatchFormat) => void;
  setDispatchOpen: (open: boolean) => void;
  toggleDispatch: () => void;
  setWorkspaceMode: (mode: WorkspaceMode) => void;
  setTimelineWeekend: (day: "sat" | "sun", include: boolean) => void;
  startDemoTour: () => void;
  setDemoTourStep: (step: number | null) => void;
  endDemoTour: () => void;
  pulseDispatch: () => void;
  setShortcutsOpen: (open: boolean) => void;
  toggleShortcuts: () => void;
  closeAllOverlays: () => void;
  undo: () => void;
  clearUndoNotice: () => void;
  markCelebrated: () => void;
  resetBoard: () => void;
}

const PRIORITY_ORDER: Priority[] = ["P0", "P1", "P2"];
const MAX_UNDO_STACK = 15;
const MAX_SAVED_MEETINGS = 20;

function pruneMeetings(
  meetings: Record<string, SavedMeeting>,
  keepId?: string | null,
): Record<string, SavedMeeting> {
  const entries = Object.values(meetings);
  if (entries.length <= MAX_SAVED_MEETINGS) return meetings;
  const sorted = entries.sort((a, b) => b.updatedAt - a.updatedAt);
  const kept = sorted.slice(0, MAX_SAVED_MEETINGS);
  if (keepId && meetings[keepId] && !kept.some((m) => m.id === keepId)) {
    kept[kept.length - 1] = meetings[keepId];
  }
  return Object.fromEntries(kept.map((m) => [m.id, m]));
}

const safeLocalStorage = {
  getItem: (name: string): string | null => {
    try {
      const raw = localStorage.getItem(name);
      if (raw === null) return null;
      JSON.parse(raw);
      return raw;
    } catch {
      try {
        localStorage.removeItem(name);
      } catch {
        // Ignore cleanup failure.
      }
      return null;
    }
  },
  setItem: (name: string, value: string): void => {
    try {
      localStorage.setItem(name, value);
    } catch {
      try {
        const parsed = JSON.parse(value) as {
          state?: { meetings?: Record<string, SavedMeeting>; activeMeetingId?: string | null };
        };
        const meetings = parsed?.state?.meetings;
        if (meetings) {
          const sorted = Object.values(meetings).sort(
            (a, b) => b.updatedAt - a.updatedAt,
          );
          const trimmed = sorted.slice(0, Math.max(3, Math.floor(sorted.length / 2)));
          parsed.state!.meetings = Object.fromEntries(trimmed.map((m) => [m.id, m]));
          localStorage.setItem(name, JSON.stringify(parsed));
        }
      } catch {
        // Ignore if storage remains full.
      }
    }
  },
  removeItem: (name: string): void => {
    try {
      localStorage.removeItem(name);
    } catch {
      // Ignore storage errors.
    }
  },
};

function pushUndoSnapshot(
  state: SortingBoardStore,
  label: string,
): UndoSnapshot[] {
  const snapshot: UndoSnapshot = {
    actionItems: state.actionItems.map((a) => ({ ...a })),
    ambiguities: state.ambiguities.map((a) => ({ ...a })),
    decisions: state.decisions.map((d) => ({ ...d })),
    label,
  };
  return [...state.undoStack, snapshot].slice(-MAX_UNDO_STACK);
}

function nextPriority(current: Priority): Priority {
  const idx = PRIORITY_ORDER.indexOf(current);
  return PRIORITY_ORDER[(idx + 1) % PRIORITY_ORDER.length];
}

function defaultColumnForAction(item: ActionItemInput): BoardColumn {
  if (!item.owner || item.owner.toLowerCase() === "unassigned") return "clarify";
  if (item.priority === "P0") return "urgent";
  return "scheduled";
}

function columnForPriority(priority: Priority): BoardColumn {
  return priority === "P0" ? "urgent" : "scheduled";
}

function syncMeetingSnapshot(
  state: SortingBoardStore,
  overrides?: Partial<
    Pick<
      SortingBoardStore,
      "actionItems" | "ambiguities" | "decisions" | "meetingTitle" | "participants"
    >
  >,
): Record<string, SavedMeeting> {
  const id = state.activeMeetingId;
  if (!id || !state.meetings[id]) return state.meetings;

  const existing = state.meetings[id];
  return {
    ...state.meetings,
    [id]: {
      ...existing,
      title: overrides?.meetingTitle ?? state.meetingTitle ?? existing.title,
      participants: overrides?.participants ?? state.participants,
      actionItems: overrides?.actionItems ?? state.actionItems,
      ambiguities: overrides?.ambiguities ?? state.ambiguities,
      decisions: overrides?.decisions ?? state.decisions,
      updatedAt: Date.now(),
    },
  };
}

export const useSortingBoardStore = create<SortingBoardStore>()(
  persist(
    (set, get) => ({
      _hasHydrated: false,
      isHydrated: false,
      activeMeetingId: null,
      meetings: {},
      userProfile: {
        name: "",
        role: "",
        orgSize: "",
        completedOnboarding: false,
      },
      isProfileModalOpen: false,
      pendingDispatchAfterOnboarding: false,
      demoTourStep: null,

      meetingTitle: "",
      rawTranscript: "",
      participants: [],
      noiseFilteredCount: 0,
      participantFilter: null,
      actionItems: [],
      ambiguities: [],
      decisions: [],
      dispatchFormat: "slack",
      dispatchOpen: false,
      dispatchPulseKey: 0,
      workspaceMode: "swift-deal",
      visitedSteps: ["swift-deal"],
      timelineIncludeSat: false,
      timelineIncludeSun: false,
      isTranscriptOpen: false,
      highlightedQuote: null,
      isShortcutsOpen: false,
      undoStack: [],
      undoToast: null,
      boardLoadedAt: null,
      sortedInSeconds: null,
      hasCelebrated: false,
      lastDismissed: null,

      setHasHydrated: (_hasHydrated) => set({ _hasHydrated }),

      completeOnboarding: (profile) =>
        set((state) => ({
          userProfile: {
            name: profile.name.trim(),
            role: profile.role.trim(),
            orgSize: profile.orgSize.trim(),
            completedOnboarding: true,
          },
          isProfileModalOpen: false,
          dispatchOpen: state.pendingDispatchAfterOnboarding
            ? true
            : state.dispatchOpen,
          pendingDispatchAfterOnboarding: false,
        })),

      setProfileModalOpen: (isProfileModalOpen) =>
        set((state) => ({
          isProfileModalOpen,
          pendingDispatchAfterOnboarding: isProfileModalOpen
            ? state.pendingDispatchAfterOnboarding
            : false,
        })),

      setRawTranscript: (rawTranscript) => set({ rawTranscript }),

      openTranscript: (quote) =>
        set({
          isTranscriptOpen: true,
          highlightedQuote: quote?.trim() ? quote.trim() : null,
        }),

      closeTranscript: () =>
        set({
          isTranscriptOpen: false,
          highlightedQuote: null,
        }),

      hydrateBoard: (payload) =>
        set((state) => {
          const existingActions = new Map(state.actionItems.map((item) => [item.id, item]));
          const existingAmbiguities = new Map(
            state.ambiguities.map((item) => [item.id, item]),
          );
          const existingDecisions = new Map(state.decisions.map((item) => [item.id, item]));

          const mergedActions: ActionItemState[] = payload.actionItems.map((incoming) => {
            const prev = existingActions.get(incoming.id);
            return {
              ...incoming,
              task: prev?.task ?? incoming.task,
              dueDate: prev?.dueDate ?? incoming.dueDate,
              priority: prev?.priority ?? incoming.priority,
              owner: prev?.owner ?? incoming.owner,
              column: prev?.column ?? defaultColumnForAction(incoming),
              dismissed: prev?.dismissed ?? false,
              enrichment: prev?.enrichment,
              enriching: prev?.enriching,
              enrichError: prev?.enrichError,
              fromAmbiguityId: prev?.fromAmbiguityId,
            };
          });

          for (const prev of state.actionItems) {
            if (
              (prev.fromAmbiguityId || prev.id.startsWith("manual-act-")) &&
              !mergedActions.some((a) => a.id === prev.id)
            ) {
              mergedActions.push(prev);
            }
          }

          const mergedAmbiguities: AmbiguityState[] = payload.ambiguities.map(
            (incoming) => {
              const prev = existingAmbiguities.get(incoming.id);
              return {
                ...incoming,
                column: prev?.column ?? "clarify",
                resolvedOption: prev?.resolvedOption,
                promotedActionId: prev?.promotedActionId,
                enrichment: prev?.enrichment,
                enriching: prev?.enriching,
                enrichError: prev?.enrichError,
              };
            },
          );

          const mergedDecisions: DecisionState[] = payload.decisions.map((incoming) => {
            const prev = existingDecisions.get(incoming.id);
            return {
              ...incoming,
              decision: prev?.decision ?? incoming.decision,
              rationale: prev?.rationale ?? incoming.rationale,
              status: prev?.status ?? incoming.status,
            };
          });

          for (const prev of state.decisions) {
            if (
              prev.id.startsWith("manual-dec-") &&
              !mergedDecisions.some((d) => d.id === prev.id)
            ) {
              mergedDecisions.push(prev);
            }
          }

          return {
            isHydrated: true,
            boardLoadedAt: state.boardLoadedAt ?? Date.now(),
            meetingTitle: payload.meetingTitle,
            participants: payload.participants,
            noiseFilteredCount: payload.noiseFilteredCount,
            actionItems: mergedActions,
            ambiguities: mergedAmbiguities,
            decisions: mergedDecisions,
            dispatchFormat: state.isHydrated
              ? state.dispatchFormat
              : (payload.defaultFormat ?? "slack"),
            meetings: syncMeetingSnapshot(state, {
              meetingTitle: payload.meetingTitle,
              participants: payload.participants,
              actionItems: mergedActions,
              ambiguities: mergedAmbiguities,
              decisions: mergedDecisions,
            }),
          };
        }),

      saveStreamedMeeting: (rawTranscript, openuiCode) => {
        const state = get();
        const now = Date.now();
        const id =
          state.activeMeetingId && state.meetings[state.activeMeetingId]
            ? state.activeMeetingId
            : `mtg-${now}-${Math.random().toString(36).slice(2, 6)}`;

        const saved: SavedMeeting = {
          id,
          title: state.meetingTitle || "Untitled Meeting",
          createdAt: state.meetings[id]?.createdAt ?? now,
          updatedAt: now,
          rawTranscript,
          openuiCode,
          participants: state.participants,
          noiseFilteredCount: state.noiseFilteredCount,
          actionItems: state.actionItems,
          ambiguities: state.ambiguities,
          decisions: state.decisions,
        };

        set({
          activeMeetingId: id,
          meetings: pruneMeetings(
            {
              ...state.meetings,
              [id]: saved,
            },
            id,
          ),
        });
        return id;
      },

      loadMeeting: (id) => {
        const state = get();
        const target = state.meetings[id];
        if (!target) return null;

        set({
          activeMeetingId: target.id,
          isHydrated: true,
          meetingTitle: target.title,
          rawTranscript: target.rawTranscript,
          participants: target.participants,
          noiseFilteredCount: target.noiseFilteredCount,
          participantFilter: null,
          actionItems: target.actionItems,
          ambiguities: target.ambiguities,
          decisions: target.decisions,
          dispatchOpen: false,
          lastDismissed: null,
          boardLoadedAt: Date.now(),
          sortedInSeconds: null,
          hasCelebrated: false,
        });
        return target;
      },

      deleteMeeting: (id) =>
        set((state) => {
          const next = { ...state.meetings };
          delete next[id];
          const deletedActive = state.activeMeetingId === id;
          return {
            meetings: next,
            activeMeetingId: deletedActive ? null : state.activeMeetingId,
            ...(deletedActive
              ? {
                  isHydrated: false,
                  meetingTitle: "",
                  participants: [],
                  noiseFilteredCount: 0,
                  participantFilter: null,
                  actionItems: [],
                  ambiguities: [],
                  decisions: [],
                }
              : {}),
          };
        }),

      setParticipantFilter: (participant) =>
        set((state) => ({
          participantFilter: state.participantFilter === participant ? null : participant,
        })),

      reassignOwner: (id, owner) =>
        set((state) => {
          const trimmed = owner.trim();
          if (!trimmed) return state;
          const actionItems = state.actionItems.map((item) =>
            item.id === id ? { ...item, owner: trimmed } : item,
          );
          const participants =
            trimmed !== "Unassigned" && !state.participants.includes(trimmed)
              ? [...state.participants, trimmed]
              : state.participants;
          return {
            undoStack: pushUndoSnapshot(state, "owner change"),
            actionItems,
            participants,
            meetings: syncMeetingSnapshot(state, { actionItems, participants }),
          };
        }),

      cyclePriority: (id) =>
        set((state) => {
          const actionItems = state.actionItems.map((item) => {
            if (item.id !== id) return item;
            const priority = nextPriority(item.priority);
            const column =
              item.column === "clarify" ? "clarify" : columnForPriority(priority);
            return { ...item, priority, column };
          });
          return {
            undoStack: pushUndoSnapshot(state, "priority change"),
            actionItems,
            meetings: syncMeetingSnapshot(state, { actionItems }),
          };
        }),

      updateActionItem: (id, partial) =>
        set((state) => {
          const actionItems = state.actionItems.map((item) =>
            item.id === id ? { ...item, ...partial } : item,
          );
          return {
            undoStack: pushUndoSnapshot(state, "task edit"),
            dispatchPulseKey: state.dispatchPulseKey + 1,
            actionItems,
            meetings: syncMeetingSnapshot(state, { actionItems }),
          };
        }),

      addActionItem: (column, task) =>
        set((state) => {
          const trimmed = task.trim();
          if (!trimmed) return state;
          const id = `manual-act-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
          const priority: Priority = column === "urgent" ? "P0" : "P1";
          const owner =
            column === "clarify" ? "Unassigned" : (state.participants[0] ?? "Unassigned");
          const newCard: ActionItemState = {
            id,
            task: trimmed,
            owner,
            dueDate: "TBD",
            priority,
            sourceQuote: "",
            canEnrich: false,
            column,
            dismissed: false,
          };
          const actionItems = [...state.actionItems, newCard];
          return {
            undoStack: pushUndoSnapshot(state, "add card"),
            dispatchPulseKey: state.dispatchPulseKey + 1,
            actionItems,
            meetings: syncMeetingSnapshot(state, { actionItems }),
          };
        }),

      moveCardToColumn: (kind, id, targetColumn, targetId, position = "before") =>
        set((state) => {
          if (kind === "action") {
            const movingItem = state.actionItems.find((item) => item.id === id);
            if (!movingItem) return state;

            const changedCol = movingItem.column !== targetColumn;
            const nextPrio: Priority = !changedCol
              ? movingItem.priority
              : targetColumn === "urgent"
                ? "P0"
                : targetColumn === "scheduled"
                  ? "P1"
                  : movingItem.priority;

            const updatedItem: ActionItemState = {
              ...movingItem,
              column: targetColumn,
              priority: nextPrio,
            };

            const rest = state.actionItems.filter((item) => item.id !== id);
            let actionItems: ActionItemState[];

            if (targetId && targetId !== id) {
              const idx = rest.findIndex((item) => item.id === targetId);
              if (idx !== -1) {
                const insertAt = position === "after" ? idx + 1 : idx;
                actionItems = [
                  ...rest.slice(0, insertAt),
                  updatedItem,
                  ...rest.slice(insertAt),
                ];
              } else {
                actionItems = [...rest, updatedItem];
              }
            } else {
              actionItems = [...rest, updatedItem];
            }

            return {
              undoStack: pushUndoSnapshot(state, changedCol ? "move card" : "reorder card"),
              dispatchPulseKey: state.dispatchPulseKey + 1,
              actionItems,
              meetings: syncMeetingSnapshot(state, { actionItems }),
            };
          }

          const target = state.ambiguities.find((a) => a.id === id);
          if (!target || target.resolvedOption) {
            return state;
          }

          if (targetColumn === "clarify") {
            if (!targetId || targetId === id) return state;
            const rest = state.ambiguities.filter((a) => a.id !== id);
            const idx = rest.findIndex((a) => a.id === targetId);
            if (idx === -1) return state;
            const insertAt = position === "after" ? idx + 1 : idx;
            const ambiguities = [
              ...rest.slice(0, insertAt),
              target,
              ...rest.slice(insertAt),
            ];
            return {
              undoStack: pushUndoSnapshot(state, "reorder card"),
              ambiguities,
              meetings: syncMeetingSnapshot(state, { ambiguities }),
            };
          }

          const option = target.suggestedOptions[0] ?? target.question;
          const promotedId = `promoted-${id}`;
          const defaultOwner = state.participants[0] ?? "Unassigned";
          const promotedPriority: Priority = targetColumn === "urgent" ? "P0" : "P1";

          const promotedCard: ActionItemState = {
            id: promotedId,
            task: option,
            owner: defaultOwner,
            dueDate: "TBD",
            priority: promotedPriority,
            sourceQuote: target.contextQuote,
            canEnrich: target.canEnrich,
            suggestedQuery: target.suggestedQuery,
            column: targetColumn,
            dismissed: false,
            enrichment: target.enrichment,
            fromAmbiguityId: id,
          };

          const ambiguities = state.ambiguities.map((a) =>
            a.id === id
              ? { ...a, resolvedOption: option, promotedActionId: promotedId }
              : a,
          );
          let actionItems: ActionItemState[];
          if (targetId) {
            const idx = state.actionItems.findIndex((item) => item.id === targetId);
            if (idx !== -1) {
              const insertAt = position === "after" ? idx + 1 : idx;
              actionItems = [
                ...state.actionItems.slice(0, insertAt),
                promotedCard,
                ...state.actionItems.slice(insertAt),
              ];
            } else {
              actionItems = [...state.actionItems, promotedCard];
            }
          } else {
            actionItems = [...state.actionItems, promotedCard];
          }

          return {
            undoStack: pushUndoSnapshot(state, "resolve ambiguity"),
            dispatchPulseKey: state.dispatchPulseKey + 1,
            ambiguities,
            actionItems,
            meetings: syncMeetingSnapshot(state, { ambiguities, actionItems }),
          };
        }),

      dismissActionItem: (id) =>
        set((state) => {
          const target = state.actionItems.find((item) => item.id === id);
          const actionItems = state.actionItems.map((item) =>
            item.id === id ? { ...item, dismissed: true } : item,
          );
          return {
            undoStack: pushUndoSnapshot(state, "dismiss card"),
            actionItems,
            lastDismissed: target
              ? { id: target.id, task: target.task }
              : state.lastDismissed,
            meetings: syncMeetingSnapshot(state, { actionItems }),
          };
        }),

      undoDismiss: (id) =>
        set((state) => {
          const targetId = id ?? state.lastDismissed?.id;
          if (!targetId) return state;
          const actionItems = state.actionItems.map((item) =>
            item.id === targetId ? { ...item, dismissed: false } : item,
          );
          return {
            actionItems,
            lastDismissed:
              state.lastDismissed?.id === targetId ? null : state.lastDismissed,
            meetings: syncMeetingSnapshot(state, { actionItems }),
          };
        }),

      clearUndoToast: () => set({ lastDismissed: null }),

      resolveAmbiguity: (id, option, targetColumn = "scheduled") =>
        set((state) => {
          const target = state.ambiguities.find((item) => item.id === id);
          if (!target || target.resolvedOption) return state;

          const promotedId = `promoted-${id}`;
          const defaultOwner = state.participants[0] ?? "Unassigned";
          const priority: Priority = targetColumn === "urgent" ? "P0" : "P1";

          const promotedCard: ActionItemState = {
            id: promotedId,
            task: option,
            owner: defaultOwner,
            dueDate: "TBD",
            priority,
            sourceQuote: target.contextQuote,
            canEnrich: target.canEnrich,
            suggestedQuery: target.suggestedQuery,
            column: targetColumn,
            dismissed: false,
            enrichment: target.enrichment,
            fromAmbiguityId: id,
          };

          const ambiguities = state.ambiguities.map((item) =>
            item.id === id
              ? { ...item, resolvedOption: option, promotedActionId: promotedId }
              : item,
          );
          const actionItems = [...state.actionItems, promotedCard];

          return {
            undoStack: pushUndoSnapshot(state, "resolve ambiguity"),
            dispatchPulseKey: state.dispatchPulseKey + 1,
            ambiguities,
            actionItems,
            meetings: syncMeetingSnapshot(state, { ambiguities, actionItems }),
          };
        }),

      toggleDecision: (id) =>
        set((state) => {
          const decisions = state.decisions.map((d) =>
            d.id === id
              ? { ...d, status: d.status === "locked" ? ("reopened" as const) : ("locked" as const) }
              : d,
          );
          return {
            undoStack: pushUndoSnapshot(state, "decision toggle"),
            decisions,
            meetings: syncMeetingSnapshot(state, { decisions }),
          };
        }),

      updateDecision: (id, partial) =>
        set((state) => {
          const decisions = state.decisions.map((d) =>
            d.id === id ? { ...d, ...partial } : d,
          );
          return {
            dispatchPulseKey: state.dispatchPulseKey + 1,
            decisions,
            meetings: syncMeetingSnapshot(state, { decisions }),
          };
        }),

      addDecision: (decision) =>
        set((state) => {
          const trimmed = decision.trim();
          if (!trimmed) return state;
          const id = `manual-dec-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
          const decisions: DecisionState[] = [
            ...state.decisions,
            {
              id,
              decision: trimmed,
              rationale: "Added manually",
              status: "locked",
            },
          ];
          return {
            dispatchPulseKey: state.dispatchPulseKey + 1,
            decisions,
            meetings: syncMeetingSnapshot(state, { decisions }),
          };
        }),

      removeDecision: (id) =>
        set((state) => {
          const decisions = state.decisions.filter((d) => d.id !== id);
          if (decisions.length === state.decisions.length) return state;
          return {
            undoStack: pushUndoSnapshot(state, "remove decision"),
            dispatchPulseKey: state.dispatchPulseKey + 1,
            decisions,
            meetings: syncMeetingSnapshot(state, { decisions }),
          };
        }),

      setItemEnriching: (kind, id, enriching, error) =>
        set((state) => {
          if (kind === "action") {
            return {
              actionItems: state.actionItems.map((item) =>
                item.id === id ? { ...item, enriching, enrichError: error } : item,
              ),
            };
          }
          return {
            ambiguities: state.ambiguities.map((item) =>
              item.id === id ? { ...item, enriching, enrichError: error } : item,
            ),
          };
        }),

      setItemEnrichment: (kind, id, enrichment) =>
        set((state) => {
          if (kind === "action") {
            const actionItems = state.actionItems.map((item) =>
              item.id === id
                ? { ...item, enrichment, enriching: false, enrichError: undefined }
                : item,
            );
            return {
              dispatchPulseKey: state.dispatchPulseKey + 1,
              actionItems,
              meetings: syncMeetingSnapshot(state, { actionItems }),
            };
          }
          const ambiguities = state.ambiguities.map((item) =>
            item.id === id
              ? { ...item, enrichment, enriching: false, enrichError: undefined }
              : item,
          );
          return {
            dispatchPulseKey: state.dispatchPulseKey + 1,
            ambiguities,
            meetings: syncMeetingSnapshot(state, { ambiguities }),
          };
        }),

      setDispatchFormat: (dispatchFormat) => set({ dispatchFormat }),

      setDispatchOpen: (dispatchOpen) =>
        set((state) => {
          const allVisited =
            state.visitedSteps.includes("swift-deal") &&
            state.visitedSteps.includes("kanban") &&
            state.visitedSteps.includes("schedule");
          if (dispatchOpen && !allVisited) {
            return state;
          }
          if (dispatchOpen && !state.userProfile.name.trim()) {
            return {
              isProfileModalOpen: true,
              pendingDispatchAfterOnboarding: true,
            };
          }
          return { dispatchOpen };
        }),

      toggleDispatch: () =>
        set((state) => {
          const allVisited =
            state.visitedSteps.includes("swift-deal") &&
            state.visitedSteps.includes("kanban") &&
            state.visitedSteps.includes("schedule");
          if (!state.dispatchOpen && !allVisited) {
            return state;
          }
          if (!state.dispatchOpen && !state.userProfile.name.trim()) {
            return {
              isProfileModalOpen: true,
              pendingDispatchAfterOnboarding: true,
            };
          }
          return { dispatchOpen: !state.dispatchOpen };
        }),

      setWorkspaceMode: (workspaceMode) =>
        set((state) => ({
          workspaceMode,
          visitedSteps: state.visitedSteps.includes(workspaceMode)
            ? state.visitedSteps
            : [...state.visitedSteps, workspaceMode],
        })),

      setTimelineWeekend: (day, include) =>
        set(() =>
          day === "sat"
            ? { timelineIncludeSat: include }
            : { timelineIncludeSun: include },
        ),

      startDemoTour: () => set({ demoTourStep: 0 }),

      setDemoTourStep: (demoTourStep) => set({ demoTourStep }),

      endDemoTour: () => set({ demoTourStep: null }),

      pulseDispatch: () =>
        set((state) => ({ dispatchPulseKey: state.dispatchPulseKey + 1 })),

      setShortcutsOpen: (isShortcutsOpen) => set({ isShortcutsOpen }),

      toggleShortcuts: () =>
        set((state) => ({ isShortcutsOpen: !state.isShortcutsOpen })),

      closeAllOverlays: () =>
        set({
          dispatchOpen: false,
          isTranscriptOpen: false,
          highlightedQuote: null,
          isShortcutsOpen: false,
          demoTourStep: null,
        }),

      undo: () =>
        set((state) => {
          if (state.undoStack.length === 0) return state;
          const nextStack = state.undoStack.slice(0, -1);
          const last = state.undoStack[state.undoStack.length - 1];
          return {
            undoStack: nextStack,
            actionItems: last.actionItems,
            ambiguities: last.ambiguities,
            decisions: last.decisions,
            lastDismissed: null,
            undoToast: "Undid last change",
            meetings: syncMeetingSnapshot(state, {
              actionItems: last.actionItems,
              ambiguities: last.ambiguities,
              decisions: last.decisions,
            }),
          };
        }),

      clearUndoNotice: () => set({ undoToast: null }),

      markCelebrated: () =>
        set((state) => {
          if (state.hasCelebrated) return state;
          const elapsed = state.boardLoadedAt
            ? Math.max(1, Math.round((Date.now() - state.boardLoadedAt) / 1000))
            : null;
          return { hasCelebrated: true, sortedInSeconds: elapsed };
        }),

      resetBoard: () =>
        set({
          activeMeetingId: null,
          isHydrated: false,
          meetingTitle: "",
          rawTranscript: "",
          participants: [],
          noiseFilteredCount: 0,
          participantFilter: null,
          actionItems: [],
          ambiguities: [],
          decisions: [],
          dispatchFormat: "slack",
          dispatchOpen: false,
          dispatchPulseKey: 0,
          workspaceMode: "swift-deal",
          visitedSteps: ["swift-deal"],
          isTranscriptOpen: false,
          highlightedQuote: null,
          isShortcutsOpen: false,
          demoTourStep: null,
          undoStack: [],
          undoToast: null,
          boardLoadedAt: null,
          sortedInSeconds: null,
          hasCelebrated: false,
          lastDismissed: null,
        }),
    }),
    {
      name: "sorting-board-workspace-v1",
      storage: createJSONStorage(() => safeLocalStorage),
      partialize: (state) => ({
        meetings: state.meetings,
        activeMeetingId: state.activeMeetingId,
        dispatchFormat: state.dispatchFormat,
        userProfile: state.userProfile,
        timelineIncludeSat: state.timelineIncludeSat,
        timelineIncludeSun: state.timelineIncludeSun,
      }),
      onRehydrateStorage: () => (state) => {
        state?.setHasHydrated(true);
      },
    },
  ),
);
