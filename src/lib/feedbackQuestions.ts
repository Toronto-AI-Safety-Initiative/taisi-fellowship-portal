// Every question the fellows' session feedback has asked, in the form's
// order, including ones since dropped from it, so older answers still show.
export const SESSION_QUESTIONS = [
  ["overall", "Overall session rating"],
  ["facilitation", "Facilitation rating"],
  ["facilitatorBetter", "What could your facilitator have done better?"],
  ["facilitatorWell", "Is there anything your facilitator did that worked really well?"],
  ["prepTime", "Preparation time"],
  ["food", "Food"],
  ["workedWell", "What worked well"],
  ["notSoWell", "What was done not so well?"],
  ["suggestions", "Improvement suggestions"],
  ["poorTopic", "Which topic do you think you currently have a poor understanding of, if any?"],
  ["grasped", "Which topic do you think you grasped well?"],
  ["diveDeeper", "Are there any concepts that were mentioned that you'd like to dive deeper into or understand better?"],
  ["comments", "Additional comments"],
] as const;

export type Answer = { q: string; a: string };
