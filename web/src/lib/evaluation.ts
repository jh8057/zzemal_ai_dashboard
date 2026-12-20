import sample from "@/data/eval.sample.json";

import type { EvalSummary } from "./eval-groups";

export { groupCases, type EvalSummary } from "./eval-groups";

export const evalSummary = sample as EvalSummary;
