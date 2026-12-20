import {
  ActionItemCardView,
  AmbiguityResolverView,
  DecisionChipView,
  LiveDispatchPanelView,
  SortingBoardView,
  TriageHeaderView,
} from "@/components/board/triage-components";
import type {
  ActionItemInput,
  AmbiguityInput,
  DecisionInput,
  DispatchFormat,
} from "@/store/sorting-board-store";
import { createLibrary, defineComponent } from "@openuidev/react-lang";
import { z } from "zod";

export { promptOptions } from "./prompt-options";

function extractNodeProps<T>(node: unknown): T | undefined {
  if (
    node &&
    typeof node === "object" &&
    "props" in node &&
    node.props &&
    typeof node.props === "object"
  ) {
    return node.props as T;
  }
  return undefined;
}

export const TriageHeader = defineComponent({
  name: "TriageHeader",
  description:
    "Top header for the Sorting Board showing meetingTitle, participants list, noiseFilteredCount, triage progress, and participant filter chips.",
  props: z.object({
    meetingTitle: z.string().describe("Concise title of the meeting."),
    participants: z.array(z.string()).describe("Names of meeting participants."),
    noiseFilteredCount: z
      .number()
      .describe("Count of off-topic or small-talk turns filtered out."),
  }),
  component: ({ props }) => (
    <TriageHeaderView
      meetingTitle={props.meetingTitle}
      participants={props.participants ?? []}
      noiseFilteredCount={props.noiseFilteredCount ?? 0}
    />
  ),
});

export const ActionItemCard = defineComponent({
  name: "ActionItemCard",
  description:
    "A concrete action item extracted from the transcript. Set canEnrich=true and provide suggestedQuery whenever external web lookup (competitor pricing, GitHub repo status, Reddit sentiment, public docs) is helpful.",
  props: z.object({
    id: z.string().describe("Unique identifier such as act-1."),
    task: z.string().describe("Clear, actionable task description."),
    owner: z.string().describe("Person responsible, matching participants."),
    dueDate: z.string().describe("Due date or timeframe, e.g. Fri Dec 18 or TBD."),
    priority: z.enum(["P0", "P1", "P2"]).describe("Urgency: P0 critical, P1 high, P2 normal."),
    sourceQuote: z.string().describe("Short verbatim quote from the transcript."),
    canEnrich: z
      .boolean()
      .describe("True if external lookup via Monid can verify or enrich this task."),
    suggestedQuery: z
      .string()
      .optional()
      .describe("Focused web/tool search query when canEnrich is true."),
  }),
  component: ({ props }) => (
    <ActionItemCardView
      id={props.id}
      task={props.task}
      owner={props.owner}
      dueDate={props.dueDate}
      priority={props.priority}
      sourceQuote={props.sourceQuote}
      canEnrich={props.canEnrich}
      suggestedQuery={props.suggestedQuery}
    />
  ),
});

export const AmbiguityResolver = defineComponent({
  name: "AmbiguityResolver",
  description:
    "Amber card for vague, unowned, or unresolved moments in the transcript. Clicking an option promotes it to an ActionItemCard. Set canEnrich=true and suggestedQuery if live web facts help resolve it.",
  props: z.object({
    id: z.string().describe("Unique identifier such as amb-1."),
    question: z.string().describe("The unresolved question or ambiguity."),
    contextQuote: z.string().describe("Verbatim transcript quote showing the ambiguity."),
    suggestedOptions: z
      .array(z.string())
      .describe("2 to 4 concrete resolution options the user can click."),
    canEnrich: z
      .boolean()
      .describe("True if external lookup via Monid can pull live facts before resolving."),
    suggestedQuery: z
      .string()
      .optional()
      .describe("Focused search query when canEnrich is true."),
  }),
  component: ({ props }) => (
    <AmbiguityResolverView
      id={props.id}
      question={props.question}
      contextQuote={props.contextQuote}
      suggestedOptions={props.suggestedOptions ?? []}
      canEnrich={props.canEnrich}
      suggestedQuery={props.suggestedQuery}
    />
  ),
});

export const DecisionChip = defineComponent({
  name: "DecisionChip",
  description:
    "Toggleable decision pill representing an explicit agreement or reopened choice from the meeting.",
  props: z.object({
    id: z.string().describe("Unique identifier such as dec-1."),
    decision: z.string().describe("Short statement of what was decided."),
    rationale: z.string().describe("Brief reason or context for the decision."),
    status: z.enum(["locked", "reopened"]).describe("Initial decision status."),
  }),
  component: ({ props }) => (
    <DecisionChipView
      id={props.id}
      decision={props.decision}
      rationale={props.rationale}
      status={props.status}
    />
  ),
});

export const LiveDispatchPanel = defineComponent({
  name: "LiveDispatchPanel",
  description:
    "Client-side right-hand panel that compiles kept/resolved items and Monid enrichments into Slack, Email, or Markdown.",
  props: z.object({
    defaultFormat: z
      .enum(["slack", "email", "markdown"])
      .optional()
      .describe("Initial dispatch tab format, defaults to slack."),
  }),
  component: ({ props }) => (
    <LiveDispatchPanelView defaultFormat={props.defaultFormat ?? "slack"} />
  ),
});

export const SortingBoard = defineComponent({
  name: "SortingBoard",
  description:
    "Root post-meeting triage workspace containing TriageHeader, ActionItemCards, AmbiguityResolvers, DecisionChips, and LiveDispatchPanel.",
  props: z.object({
    header: TriageHeader.ref,
    actionItems: z.array(ActionItemCard.ref),
    ambiguities: z.array(AmbiguityResolver.ref),
    decisions: z.array(DecisionChip.ref),
    dispatchPanel: LiveDispatchPanel.ref,
  }),
  component: ({ props, renderNode }) => {
    const headerData = extractNodeProps<{
      meetingTitle: string;
      participants: string[];
      noiseFilteredCount: number;
    }>(props.header);

    const actionItemsData = (props.actionItems ?? [])
      .map((n) => extractNodeProps<ActionItemInput>(n))
      .filter((x): x is ActionItemInput => Boolean(x?.id));

    const ambiguitiesData = (props.ambiguities ?? [])
      .map((n) => extractNodeProps<AmbiguityInput>(n))
      .filter((x): x is AmbiguityInput => Boolean(x?.id));

    const decisionsData = (props.decisions ?? [])
      .map((n) => extractNodeProps<DecisionInput>(n))
      .filter((x): x is DecisionInput => Boolean(x?.id));

    const dispatchData = extractNodeProps<{ defaultFormat?: DispatchFormat }>(
      props.dispatchPanel,
    );

    return (
      <SortingBoardView
        headerData={headerData}
        actionItemsData={actionItemsData}
        ambiguitiesData={ambiguitiesData}
        decisionsData={decisionsData}
        defaultFormat={dispatchData?.defaultFormat}
        headerNode={renderNode(props.header)}
        actionItemNodes={renderNode(props.actionItems)}
        ambiguityNodes={renderNode(props.ambiguities)}
        decisionNodes={renderNode(props.decisions)}
        dispatchNode={renderNode(props.dispatchPanel)}
      />
    );
  },
});

export const library = createLibrary({
  id: "sorting-board",
  root: "SortingBoard",
  components: [
    SortingBoard,
    TriageHeader,
    ActionItemCard,
    AmbiguityResolver,
    DecisionChip,
    LiveDispatchPanel,
  ],
});
