/**
 * 로컬 모드에서 private/ (커밋 제외)의 *.local.json 을 읽는 한 곳.
 * 로컬 모드가 아니면(배포·CI 포함) 파일이 있어도 열지 않아요.
 */
import fs from "node:fs";
import path from "node:path";

import { isLocalMode, type Env } from "./mode.ts";

export type PrivateRead<T> = { ok: true; value: T } | { ok: false; reason: "off" | "missing" };

/** 읽어도 되는 파일 이름: 폴더 없이 `이름.local.json` 하나 */
const SAFE_NAME = /^[a-z0-9-]+\.local\.json$/;

export function privateDir(env: Env = process.env): string {
  return env.VAULT_PRIVATE_DIR ?? path.join(process.cwd(), "..", "private");
}

export function readPrivateJson<T>(name: string, env: Env = process.env): PrivateRead<T> {
  if (!SAFE_NAME.test(name)) throw new Error(`private 파일 이름이 올바르지 않아요: ${name}`);
  if (!isLocalMode(env)) return { ok: false, reason: "off" };
  try {
    return { ok: true, value: JSON.parse(fs.readFileSync(path.join(privateDir(env), name), "utf-8")) as T };
  } catch {
    return { ok: false, reason: "missing" };
  }
}
