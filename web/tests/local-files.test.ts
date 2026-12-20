import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";

import { privateDir, readPrivateJson } from "../src/lib/local-files.ts";

// 가짜 private 폴더. 실제 보관함 결과는 쓰지 않아요.
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "vault-private-"));
fs.writeFileSync(path.join(dir, "stats.local.json"), JSON.stringify({ total: 3 }));
fs.writeFileSync(path.join(dir, "broken.local.json"), "{ not json");
const local = { VAULT_LOCAL: "1", VAULT_PRIVATE_DIR: dir };

test("로컬 모드에서만 private 파일을 읽어요", () => {
  assert.deepEqual(readPrivateJson("stats.local.json", local), { ok: true, value: { total: 3 } });
  assert.deepEqual(readPrivateJson("stats.local.json", { VAULT_PRIVATE_DIR: dir }), { ok: false, reason: "off" });
});

test("배포·CI 환경에서는 VAULT_LOCAL=1 이어도 열지 않아요", () => {
  assert.deepEqual(readPrivateJson("stats.local.json", { ...local, CI: "true" }), { ok: false, reason: "off" });
  assert.deepEqual(readPrivateJson("stats.local.json", { ...local, VERCEL: "1" }), { ok: false, reason: "off" });
});

test("없거나 깨진 파일은 missing 이에요", () => {
  assert.deepEqual(readPrivateJson("weekly.local.json", local), { ok: false, reason: "missing" });
  assert.deepEqual(readPrivateJson("broken.local.json", local), { ok: false, reason: "missing" });
});

test("폴더를 벗어나거나 .local.json 이 아닌 이름은 거부해요", () => {
  for (const bad of ["../stats.local.json", "sub/stats.local.json", "stats.json", "stats.local.json.bak", ""]) {
    assert.throws(() => readPrivateJson(bad, local), /올바르지 않아요/, bad);
  }
});

test("private 폴더 기본값은 web 옆의 private/ 예요", () => {
  assert.equal(privateDir({}), path.join(process.cwd(), "..", "private"));
  assert.equal(privateDir({ VAULT_PRIVATE_DIR: dir }), dir);
});
