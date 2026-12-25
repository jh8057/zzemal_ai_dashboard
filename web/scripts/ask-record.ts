/**
 * 공개 데모용 실행 기록을 만들어요. 결과는 src/data/ask-runs.sample.json (커밋해요).
 *   npm run demo:record   실제 Gemini로 질문하고 기록 (web/.env.local 의 GEMINI_API_KEY 필요, 호출 약 10번)
 *   npm run demo:script   API 없이 대본으로 만들기
 * 커밋되는 파일이라 가짜 보관함 샘플만 읽어요. 실제 통계를 읽는 옵션은 일부러 두지 않았어요.
 */
import fs from "node:fs";

import { askVault, createGeminiClient, SCRIPT_RETRY } from "../src/lib/ask-agent.ts";
import { DEMO_CASES, scriptedClient, toDemoRun, type DemoRun, type DemoRuns } from "../src/lib/ask-demo.ts";
import type { VaultStats, WeeklyReport } from "../src/lib/stats.ts";

const read = (name: string) => JSON.parse(fs.readFileSync(new URL(`../src/data/${name}`, import.meta.url), "utf-8"));
const stats = read("stats.sample.json") as VaultStats;
const weekly = read("weekly.sample.json") as WeeklyReport;
if (stats.source !== "sample") throw new Error("stats.sample.json 이 가짜 보관함 통계가 아니에요.");

const scripted = process.argv.includes("--scripted");
const runs: DemoRun[] = [];
let model = "";
for (const c of DEMO_CASES) {
  if (!scripted) console.log(`\n${c.id}: Gemini의 답을 기다리는 중이에요.`);
  const client = scripted ? scriptedClient(c, stats, weekly) : createGeminiClient(process.env, fetch, SCRIPT_RETRY);
  const result = await askVault(client, stats, c.question, weekly);
  // 중간에 끊긴 답은 데모로 남기지 않아요. 파일은 모두 끝난 뒤에만 써요.
  if (result.stopReason !== "STOP") throw new Error(`${c.id}: 답이 끝나지 않았어요 (${result.stopReason})`);
  model = result.model;
  runs.push(toDemoRun(c, result));
  console.log(`\n[${c.id}] ${c.question}\n  도구: ${result.trace.map((t) => t.name).join(", ") || "없음"}\n  답: ${result.answer}`);
}

const data: DemoRuns = scripted
  ? { kind: "scripted", runs }
  : { kind: "recorded", model, recordedAt: new Date().toISOString(), runs };
fs.writeFileSync(new URL("../src/data/ask-runs.sample.json", import.meta.url), JSON.stringify(data, null, 2) + "\n");
console.log(`\n${scripted ? "대본" : `실제 실행 (${model})`} ${runs.length}개를 저장했어요.`);
