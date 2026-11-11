import { CONFIRM, FELLOW_PREP_TIMES } from "./schema";

// The end of fellowship feedback form fellows fill in at their last session.
// Its first part is the usual week 6 session feedback (saved like any other
// week's, with their name); the rest is about the whole fellowship, saved as
// one row per fellow in the End of Fellowship Survey table. The form and the
// server both read the questions from here.

// Weeks 1 to 6 as the fellow's track has them, with each week's core reading
// titles, for rating each week's readings.
export type SurveyWeek = { number: number; title: string; readings: string[] };

type Base = {
  id: string;
  text: string;
  help?: string;
  required?: boolean;
  // A comment button, as every scale has, on another kind of question.
  comment?: boolean;
  // Short paragraphs (one per line) above the question, in a tinted box.
  // [words](url) becomes a link.
  blurb?: string;
};
export type Question =
  // `askIf`: only asked when another scale's answer is at least this much.
  | (Base & { kind: "scale"; labels: readonly string[]; numbersOnly?: boolean; from?: number; askIf?: { id: string; atLeast: number } })
  | (Base & { kind: "choice"; choices: readonly string[] })
  // `max` limits how many can be picked; `other` adds a text box, shown once
  // the `otherWhen` choice is picked.
  | (Base & { kind: "multi"; choices: readonly string[]; max?: number; other?: string; otherWhen?: string })
  // One 1 to 5 scale per row.
  | (Base & { kind: "grid"; rows: readonly string[]; labels: readonly string[] })
  // One 1 to 5 scale per week, with its readings as a reminder.
  | (Base & { kind: "readings"; labels: readonly string[] })
  | (Base & { kind: "text" });
export type Section = { title?: string; questions: Question[] };
export type Answers = Record<string, unknown>;

const range = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => String(from + i));
const AGREE = CONFIRM.scales.agree;

// Answer keys for the parts of a question.
export const rowKey = (q: Question, row: string | number) => `${q.id}:${row}`;
export const commentKey = (id: string) => `${id}:comment`;
export const otherKey = (q: Question) => `${q.id}:other`;

// The week 6 session feedback, as every other week asks it. Ids match what
// /api/feedback takes.
export const SESSION_PART: Section[] = [
  {
    questions: [
      { kind: "scale", id: "overall", text: "Overall session rating", help: "1 is poor, 10 is excellent.", labels: range(1, 10), numbersOnly: true, required: true },
      { kind: "scale", id: "facilitation", text: "Facilitation rating", help: "How well your facilitator ran the session. 1 is poor, 10 is excellent.", labels: range(1, 10), numbersOnly: true, required: true },
      { kind: "text", id: "facilitatorBetter", text: "What could your facilitator have done better?", help: "For example the pacing, the questions asked, or how the discussion was run.", required: true },
      { kind: "text", id: "facilitatorWell", text: "Is there anything your facilitator did that worked really well?", help: "Something they should keep doing.", required: true },
      { kind: "choice", id: "prepTime", text: "Preparation time", help: "Time you spent on this week's readings before the session.", choices: FELLOW_PREP_TIMES, required: true },
    ],
  },
  {
    title: "Optional",
    questions: [
      { kind: "text", id: "poorTopic", text: "Which topic do you think you currently have a poor understanding of, if any?", help: "This helps your facilitator know what to go over again." },
      { kind: "text", id: "diveDeeper", text: "Are there any concepts that were mentioned that you'd like to dive deeper into or understand better?", help: "Ideas or terms from the session you'd like to explore further." },
    ],
  },
];

// The confirmation form's survey items, in the order fellows saw them there
// (the `first` one, then the rest), so start and end can be compared. The
// career question says "full-time" here.
const REWORDED: Record<number, string> = { 6: "How likely are you to pursue a career in AI safety full-time?" };
const confirmItems: Question[] = CONFIRM.survey
  .map((q, i) => ({ q, i }))
  .sort((a, b) => ("first" in b.q ? 1 : 0) - ("first" in a.q ? 1 : 0) || a.i - b.i)
  .map(
    ({ q, i }): Question => ({
      kind: "scale",
      id: `confirm${i}`,
      text: REWORDED[i] ?? q.text,
      labels: CONFIRM.scales[q.scale],
      required: true,
      ...("askIf" in q && { askIf: { id: `confirm${q.askIf.item}`, atLeast: q.askIf.atLeast } }),
    }),
  );
// "I understand what recursive self-improvement is." goes with the other
// "what I know" items, after the labs one.
const knowledgeEnd = confirmItems.findIndex((q) => q.id === "confirm2") + 1;

export const EVENTS = [
  "Colloquium: Anders Cairns Woodruff on reward-seeking AIs (Oct 16)",
  "Colloquium: Steven Veld on forecasting AI progress (Nov 3)",
  "TAISI x Trajectory Labs mixer (Nov 5)",
  "Apart hackathon at Trajectory Labs (October)",
  "Apart hackathon at Trajectory Labs (Nov 6)",
  "Coworking: Understanding the Goodfire results (Oct 21)",
  "Invite-only technical reading group",
  "Writing Desk",
  "None of these",
];

export const SURVEY_PART: Section[] = [
  {
    title: "Where you are now",
    questions: [
      ...confirmItems.slice(0, knowledgeEnd),
      { kind: "scale", id: "rsi", text: "I understand what recursive self-improvement is.", labels: AGREE, required: true },
      ...confirmItems.slice(knowledgeEnd),
    ],
  },
  {
    title: "The fellowship",
    questions: [
      { kind: "scale", id: "fellowshipOverall", text: "Overall, how would you rate the fellowship?", help: "1 is poor, 10 is excellent.", labels: range(1, 10), numbersOnly: true, required: true },
      { kind: "scale", id: "recommend", text: "How likely are you to recommend the fellowship to a friend?", help: "0 is not at all likely, 10 is extremely likely.", labels: range(0, 10), numbersOnly: true, from: 0, required: true },
      { kind: "readings", id: "readings", text: "How would you rate each week's readings?", help: "1 is poor, 5 is excellent. Under each week are its core readings, as a reminder.", labels: range(1, 5), required: true },
      { kind: "scale", id: "discussions", text: "The discussions deepened my understanding of the readings compared to reading them alone.", labels: AGREE, required: true },
      { kind: "grid", id: "parts", text: "How would you rate each of these?", help: "1 is poor, 5 is excellent.", rows: ["Your cohort", "Logistics (venue, food, scheduling)"], labels: range(1, 5), required: true },
      { kind: "choice", id: "workload", text: "How was the workload?", choices: ["Too light", "About right", "Too heavy"] },
      { kind: "choice", id: "length", text: "Six weeks was…", choices: ["Too short", "About right", "Too long"] },
      {
        kind: "choice",
        id: "format",
        text: "If you were doing this intro fellowship again, which format would you prefer?",
        help: "The readings would be the same either way.",
        choices: [
          "A 2-hour session: reading in person for the first hour, followed by 1 hour of discussion with your facilitator",
          "The current format: 1-1.5 hours of reading beforehand, followed by a 1.5-hour discussion",
          "No preference",
        ],
      },
      { kind: "text", id: "didWell", text: "What is one thing this fellowship did well?", required: true },
      { kind: "text", id: "oneNegative", text: "If you could only say one negative thing about the fellowship, what would it be?", required: true },
      { kind: "text", id: "counterfactual", text: "If you weren't doing the intro fellowship, what would you be doing instead?", required: true },
      { kind: "multi", id: "events", text: "Which of these events did you attend, if any?", help: "Pick any.", choices: EVENTS, required: true },
    ],
  },
  {
    title: "What's next",
    questions: [
      {
        kind: "multi",
        id: "bottlenecks",
        text: "Which of these are your top bottlenecks to contributing to AI safety?",
        help: "Pick 2.",
        max: 2,
        choices: ["Upskilling", "Legible evidence of execution", "Community and accountability", "Discussions with people working in AI safety"],
      },
      {
        kind: "multi",
        id: "initiatives",
        text: "Which TAISI initiatives would you be most interested in?",
        help: "Pick your top 3.",
        max: 3,
        choices: ["Member retreats", "Technical upskilling program", "Mentored projects", "Writing Desk", "Speaker events", "Coworking sessions and member presentations", "Reading groups", "Other"],
        other: "What else?",
        otherWhen: "Other",
      },
      {
        kind: "choice",
        id: "chat",
        text: "Would you like a 1:1 chat with a TAISI exec?",
        help: "It can be for accountability, help with next steps, or getting to know TAISI leadership. If you pick Yes or Maybe, we'll send you a follow-up email.",
        choices: ["Yes", "Maybe", "No"],
        required: true,
      },
    ],
  },
  {
    title: "Optional",
    questions: [
      { kind: "text", id: "premortem", text: "If you looked back in a few years and you weren't impactful in AI safety, what happened?" },
      { kind: "text", id: "success", text: "If your journey in AI safety was a wild success, what happened?" },
      {
        kind: "choice",
        id: "mentalHealth",
        text: "At any point in the last 4 months, have you found your mental health affected by thoughts of AI catastrophe or doom?",
        choices: ["Not at all", "A little", "Somewhat", "A lot"],
        comment: true,
      },
    ],
  },
  {
    title: "Staying in touch",
    questions: [
      {
        kind: "choice",
        id: "memberProgram",
        blurb: [
          "TAISI is running a closed member program next semester to accelerate promising people into AI safety.",
          "Given [recent updates from METR on AI timelines](https://metr.org/blog/2026-11-05-anthropic-ai-rd-acceleration-assessment/), we think this is especially urgent.",
          "Applications will open mid-late November. Members get exclusive access to the Trajectory Labs space, regular coworking sessions with other members, exclusive talks and workshops, reading groups and more.",
        ].join("\n"),
        text: "Should we email you when applications open?",
        choices: ["Yes, email me", "No thanks"],
        required: true,
      },
    ],
  },
];

// Whether a question is asked, given the answers so far.
export function asked(q: Question, answers: Answers) {
  if (q.kind !== "scale" || !q.askIf) return true;
  const v = answers[q.askIf.id];
  return typeof v === "number" && v >= q.askIf.atLeast;
}

// The rows a grid or readings question asks about.
export const rowsOf = (q: Question, weeks: SurveyWeek[]) => (q.kind === "grid" ? [...q.rows] : q.kind === "readings" ? weeks.map((w) => String(w.number)) : []);

// Whether a value is a valid answer to a scale.
const onScale = (v: unknown, q: { labels: readonly string[]; from?: number }) =>
  typeof v === "number" && Number.isInteger(v) && v >= (q.from ?? 1) && v < (q.from ?? 1) + q.labels.length;

// Required questions (asked ones only) without a valid answer, in order.
export function missing(sections: Section[], answers: Answers, weeks: SurveyWeek[]): Question[] {
  return sections.flatMap((s) =>
    s.questions.filter((q) => {
      if (!q.required || !asked(q, answers)) return false;
      const v = answers[q.id];
      switch (q.kind) {
        case "scale":
          return !onScale(v, q);
        case "choice":
          return typeof v !== "string" || !q.choices.includes(v);
        case "multi":
          return !Array.isArray(v) || !v.some((x) => q.choices.includes(x));
        case "grid":
        case "readings":
          return rowsOf(q, weeks).some((r) => !onScale(answers[rowKey(q, r)], { labels: q.labels }));
        case "text":
          return typeof v !== "string" || !v.trim();
      }
    }),
  );
}

// An answer cleaned up for saving: in range, from the list, trimmed. Null
// when it isn't a valid answer.
export function clean(q: Question, v: unknown): number | string | string[] | null {
  switch (q.kind) {
    case "scale":
      return onScale(v, q) ? (v as number) : null;
    case "choice":
      return typeof v === "string" && q.choices.includes(v) ? v : null;
    case "multi": {
      const picked = Array.isArray(v) ? q.choices.filter((c) => v.includes(c)) : [];
      return picked.length ? picked.slice(0, q.max ?? picked.length) : null;
    }
    case "text":
      return typeof v === "string" && v.trim() ? v.trim().slice(0, 10000) : null;
    default:
      return null;
  }
}

// Every comment written on a question or row, as "Question: comment" lines.
export function commentLines(sections: Section[], answers: Answers, weeks: SurveyWeek[]) {
  const lines: string[] = [];
  const add = (key: string, label: string) => {
    const c = answers[commentKey(key)];
    if (typeof c === "string" && c.trim()) lines.push(`${label}: ${c.trim().slice(0, 4000)}`);
  };
  for (const q of sections.flatMap((s) => s.questions)) {
    if (!asked(q, answers)) continue;
    if (q.kind === "grid") q.rows.forEach((r) => add(rowKey(q, r), r));
    else if (q.kind === "readings") weeks.forEach((w) => add(rowKey(q, w.number), `Week ${w.number} readings`));
    else add(q.id, q.text);
  }
  return lines.join("\n");
}
