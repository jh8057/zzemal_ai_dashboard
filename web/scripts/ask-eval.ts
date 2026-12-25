/**
 * 질문 창 평가 세트를 실제 Gemini로 돌려요. 키가 있는 맥미니에서만 실행해요.
 *   npm run ask:eval              샘플 통계 (가짜 보관함)
 *   npm run ask:eval -- --local   private/stats.local.json (집계 숫자가 Gemini로 전송돼요)
 * 터미널에는 통과 여부와 실패 이유만 찍고, 답 문장과 정답 숫자는 찍지 않아요.
 * --out <파일>을 주면 요약 JSON을 저장해요(실제 통계라면 private/ 아래에 두세요).
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { askVault, createGeminiClient, SCRIPT_RETRY } from "../src/lib/ask-agent.ts";
import { ASK_EVAL_CASES, gradeCase, questionOf, summarizeGrades, type CaseGrade } from "../src/lib/ask-eval.ts";
import type { VaultStats } from "../src/lib/stats.ts";

const here = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const local = args.includes("--local");
const outIdx = args.indexOf("--out");
const out = outIdx >= 0 ? args[outIdx + 1] : undefined;

const statsFile = local
  ? path.join(process.env.VAULT_PRIVATE_DIR ?? path.join(here, "..", "..", "private"), "stats.local.json")
  : path.join(here, "..", "src", "data", "stats.sample.json");
const stats = JSON.parse(fs.readFileSync(statsFile, "utf-8")) as VaultStats;
const client = createGeminiClient(process.env, fetch, SCRIPT_RETRY);

const grades: CaseGrade[] = [];
for (const c of ASK_EVAL_CASES) {
  try {
    const result = await askVault(client, stats, questionOf(c, stats));
    grades.push(gradeCase(c, stats, result));
  } catch (err) {
    grades.push({ id: c.id, kind: c.kind, pass: false, answerOk: false, toolsOk: false, notes: [`오류: ${(err as Error).message}`] });
  }
  const g = grades[grades.length - 1];
  console.log(`${g.pass ? "통과" : "실패"}  ${c.id}${g.notes.length ? `  (${g.notes.join("; ")})` : ""}`);
}

const summary = { model: client.model, data: local ? "local" : "sample", ...summarizeGrades(grades) };
console.log(`\n${summary.passed}/${summary.total} 통과 · 사실 질문 ${summary.facts} · 거절 ${summary.refusals} · 도구 누락 ${summary.toolMisses} · ${summary.model}`);
if (out) fs.writeFileSync(out, JSON.stringify({ ...summary, cases: grades }, null, 2) + "\n");
process.exitCode = summary.passed === summary.total ? 0 : 1;
