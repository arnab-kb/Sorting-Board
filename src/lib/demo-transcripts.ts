export interface DemoTranscript {
  id: string;
  label: string;
  subtitle: string;
  accentColor: string;
  metaPill: string;
  transcript: string;
}

export const DEMO_TRANSCRIPTS: DemoTranscript[] = [
  {
    id: "product-sprint",
    label: "Product Sprint",
    subtitle: "Billing migration, webhook hotfix & state library debate",
    accentColor: "#C85A32",
    metaPill: "3 Action items • 1 Decision",
    transcript: `[00:00] Maya: Hey everyone, happy Monday! Did anyone catch the game last night?
[00:12] Liam: Haha yeah, wild fourth quarter. Also my coffee machine broke so I'm running on tea today.
[00:25] Priya: Okay let's dive in before we lose the room. First up: billing tiers for Q1.
[00:34] Maya: Right. We need to compare Stripe Billing's metered usage fees against Lemon Squeezy before we lock the pricing page. I'll pull both pricing pages and benchmark them by Thursday.
[00:52] Liam: Sounds good. Meanwhile, customers hit a webhook signature failure on staging yesterday. I can ship the signature verification hotfix to staging tomorrow morning.
[01:08] Priya: Awesome. What about the dashboard state refactor? Someone on Reddit said Zustand has way less boilerplate than Jotai, or maybe we should check which one is better maintained on GitHub right now?
[01:24] Maya: Yeah, it's still super vague whether we're standardizing on Zustand or Jotai, or waiting until next sprint.
[01:36] Priya: Let's mark that as an open question to resolve today. On the bright side, we all agreed last Friday to keep the GraphQL gateway for mobile clients so we don't break iOS v2.4.
[01:51] Liam: Yep, GraphQL gateway stays locked. Oh, and don't forget I need to update the SOC2 access review spreadsheet by Friday EOD.
[02:05] Maya: Cool, let's wrap—I have another call in two minutes. Bye everyone!`,
  },
  {
    id: "client-scope-creep",
    label: "Client Scope Creep",
    subtitle: "Agency retainer sync with sudden AI & SSO asks",
    accentColor: "#D97706",
    metaPill: "2 Ambiguities • Urgent",
    transcript: `[00:00] Elena (Client): Hi Jordan, sorry I'm two minutes late, traffic was brutal!
[00:09] Jordan (PM): No worries at all, Elena! Glad you made it.
[00:16] Elena (Client): So the team loves the new onboarding flow, by the way. Quick thing—our VP asked if we can add SAML SSO and an embedded AI copilot before the Jan 15 launch.
[00:34] Sam (Eng): Whoa, SAML SSO wasn't in the Phase 1 SOW. If we use Auth0 or WorkOS, we'd need to check their current enterprise SSO per-connection pricing first before quoting a change order.
[00:51] Jordan (PM): Good call. Sam, can you pull WorkOS vs Auth0 SSO pricing by Wednesday so I can draft the change order?
[01:02] Sam (Eng): Yep, on it. Also, Elena, what did your VP actually mean by "embedded AI copilot"? Is that just a search bar over docs, or a full chat assistant with write actions?
[01:18] Elena (Client): Honestly, he just said "make it feel AI-native" on Slack—we haven't scoped it yet.
[01:30] Jordan (PM): Okay, we'll flag that as an ambiguity to resolve with your VP. For Phase 1, are we still locked on launching with email magic links only?
[01:41] Elena (Client): Yes, magic links for Jan 15 launch is locked. Please also send me the updated milestone timeline by tomorrow afternoon.
[01:52] Jordan (PM): Will do! Have a great rest of your Tuesday.`,
  },
  {
    id: "design-critique",
    label: "Design Critique",
    subtitle: "Table density, toast library pick & mobile sheet polish",
    accentColor: "#4A7C9B",
    metaPill: "4 Tasks • 1 Choice",
    transcript: `[00:00] Devon: Alright, sharing my screen—can everyone see Figma?
[00:08] Nia: Yep, looks crisp! Love the new font pairing, by the way.
[00:15] Devon: Thanks! So for the triage table, I'm torn on toast notifications. Should we use Sonner or build a custom toast portal? People on Hacker News and GitHub seem to love Sonner, let's check its latest React 19 compatibility.
[00:35] Marcus: I can check Sonner's GitHub issues and React 19 support today. Also, the mobile bottom sheet needs 44px touch targets on the dismiss buttons—I'll update the CSS tokens by Wednesday.
[00:52] Nia: What about the dark mode contrast on the amber ambiguity cards? Right now the text feels a little low-contrast, though we haven't decided whether to darken the amber text or add a subtle border.
[01:10] Devon: Let's resolve that before handoff. One thing we did lock: the right-hand dispatch panel stays sticky on desktop and collapses below the cards on mobile.
[01:25] Marcus: Yep, sticky desktop layout is locked. Also I'll export the SVG icons for the priority badges by EOD today.
[01:35] Nia: Awesome, thanks everyone!`,
  },
];
