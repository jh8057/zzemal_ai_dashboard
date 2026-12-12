/**
 * 보관함 통계 MCP 서버 (stdio).
 *   npm run mcp          가짜 보관함 샘플(src/data/stats.sample.json)
 *   npm run mcp:local    맥미니에서 private/stats.local.json (없으면 샘플로 돌아가요)
 * stdout은 MCP 메시지 전용이라 안내는 stderr로만 써요.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { serveStdio } from "@modelcontextprotocol/server/stdio";

import { createVaultMcpServer } from "../src/lib/mcp-server.ts";
import { isLocalMode } from "../src/lib/mode.ts";
import type { VaultStats } from "../src/lib/stats.ts";

const here = path.dirname(fileURLToPath(import.meta.url));
const samplePath = path.join(here, "..", "src", "data", "stats.sample.json");
const privateDir = process.env.VAULT_PRIVATE_DIR ?? path.join(here, "..", "..", "private");

function readStats(file: string): VaultStats {
  return JSON.parse(fs.readFileSync(file, "utf-8")) as VaultStats;
}

function load(): { stats: VaultStats; label: string } {
  if (!isLocalMode(process.env)) return { stats: readStats(samplePath), label: "샘플" };
  try {
    return { stats: readStats(path.join(privateDir, "stats.local.json")), label: "로컬" };
  } catch {
    return { stats: readStats(samplePath), label: "샘플 (private/stats.local.json 을 찾지 못했어요)" };
  }
}

const { stats, label } = load();
serveStdio(() => createVaultMcpServer(stats), {
  onerror: (err) => console.error(`[vault-stats] ${err.message}`),
});
console.error(`[vault-stats] MCP 서버 시작, 데이터: ${label}`);
