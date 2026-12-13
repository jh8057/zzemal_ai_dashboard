// MCP 서버를 실제로 띄워서 stdio로 주고받아요. 가짜 보관함 샘플만 써요.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const entry = fileURLToPath(new URL("../mcp/vault-mcp.ts", import.meta.url));

type Reply = { id?: number; result?: Record<string, unknown>; error?: { code: number; message: string } };

function startServer(env: Record<string, string> = {}) {
  const child = spawn(process.execPath, [entry], {
    env: { ...process.env, VAULT_LOCAL: "", ...env },
    stdio: ["pipe", "pipe", "pipe"],
  });
  let buf = "";
  const waiting = new Map<number, (r: Reply) => void>();
  child.stdout.setEncoding("utf-8");
  child.stdout.on("data", (chunk: string) => {
    buf += chunk;
    let i;
    while ((i = buf.indexOf("\n")) >= 0) {
      const line = buf.slice(0, i).trim();
      buf = buf.slice(i + 1);
      if (!line) continue;
      const msg = JSON.parse(line) as Reply;
      if (typeof msg.id === "number") waiting.get(msg.id)?.(msg);
    }
  });
  let nextId = 1;
  const send = (obj: object) => child.stdin.write(JSON.stringify({ jsonrpc: "2.0", ...obj }) + "\n");
  const request = (method: string, params: object = {}) =>
    new Promise<Reply>((resolve, reject) => {
      const id = nextId++;
      const timer = setTimeout(() => reject(new Error(`${method} 응답 없음`)), 5000);
      waiting.set(id, (r) => {
        clearTimeout(timer);
        resolve(r);
      });
      send({ id, method, params });
    });
  return { child, send, request, stop: () => child.kill() };
}

async function connect() {
  const s = startServer();
  const init = await s.request("initialize", {
    protocolVersion: "2025-06-18",
    capabilities: {},
    clientInfo: { name: "test", version: "0" },
  });
  s.send({ method: "notifications/initialized" });
  return { ...s, init };
}

test("initialize에 서버 이름과 tools 기능을 알려줘요", async () => {
  const s = await connect();
  try {
    assert.ok(s.init.result, JSON.stringify(s.init));
    const info = s.init.result.serverInfo as { name: string };
    assert.equal(info.name, "vault-stats");
    assert.ok((s.init.result.capabilities as Record<string, unknown>).tools);
  } finally {
    s.stop();
  }
});

test("tools/list는 읽기 전용 도구 5개를 돌려줘요", async () => {
  const s = await connect();
  try {
    const r = await s.request("tools/list");
    const tools = r.result?.tools as { name: string; inputSchema: { type: string }; annotations?: { readOnlyHint?: boolean } }[];
    assert.deepEqual(
      tools.map((t) => t.name).sort(),
      ["get_folders", "get_monthly_activity", "get_overview", "get_topics", "get_week"],
    );
    for (const t of tools) {
      assert.equal(t.inputSchema.type, "object");
      assert.equal(t.annotations?.readOnlyHint, true);
    }
  } finally {
    s.stop();
  }
});

test("tools/call get_overview는 샘플 집계를 돌려주고 경로는 없어요", async () => {
  const s = await connect();
  try {
    const r = await s.request("tools/call", { name: "get_overview", arguments: {} });
    const content = r.result?.content as { type: string; text: string }[];
    const out = JSON.parse(content[0].text) as { total: number; source: string };
    assert.ok(out.total > 0);
    assert.ok(!content[0].text.includes(".md"), "노트 파일 이름이 섞이면 안 돼요");
  } finally {
    s.stop();
  }
});

test("없는 폴더를 물으면 isError로 알려줘요", async () => {
  const s = await connect();
  try {
    const r = await s.request("tools/call", { name: "get_folders", arguments: { folder: "없는-폴더" } });
    assert.equal(r.result?.isError, true);
  } finally {
    s.stop();
  }
});

test("스키마에 없는 인자는 거절해요", async () => {
  const s = await connect();
  try {
    const r = await s.request("tools/call", { name: "get_overview", arguments: { path: "/etc" } });
    const rejected = r.error !== undefined || r.result?.isError === true;
    assert.ok(rejected, JSON.stringify(r));
  } finally {
    s.stop();
  }
});

test("tools/call get_week는 샘플 주간 회고를 돌려줘요", async () => {
  const s = await connect();
  try {
    const r = await s.request("tools/call", { name: "get_week", arguments: {} });
    const content = r.result?.content as { type: string; text: string }[];
    const out = JSON.parse(content[0].text) as { week: string; notes: number };
    assert.match(out.week, /^\d{4}-W\d{2}$/);
    assert.ok(out.notes >= 0);
    assert.notEqual(r.result?.isError, true);
  } finally {
    s.stop();
  }
});
