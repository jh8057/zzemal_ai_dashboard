import assert from "node:assert/strict";
import { test } from "node:test";

import { THEME_BOOT_SCRIPT, nextTheme, parseTheme } from "../src/lib/theme.ts";

test("parseTheme: 모르는 값은 시스템", () => {
  assert.equal(parseTheme("dark"), "dark");
  assert.equal(parseTheme("light"), "light");
  assert.equal(parseTheme(null), "system");
  assert.equal(parseTheme("purple"), "system");
});

test("nextTheme: 시스템 → 밝게 → 어둡게 → 시스템", () => {
  assert.equal(nextTheme("system"), "light");
  assert.equal(nextTheme("light"), "dark");
  assert.equal(nextTheme("dark"), "system");
});

test("부트 스크립트는 저장된 light/dark 만 붙여요", () => {
  const run = (stored: string | null) => {
    const dataset: Record<string, string> = {};
    const localStorage = { getItem: () => stored };
    new Function("localStorage", "document", THEME_BOOT_SCRIPT)(localStorage, { documentElement: { dataset } });
    return dataset.theme;
  };
  assert.equal(run("dark"), "dark");
  assert.equal(run("light"), "light");
  assert.equal(run("evil"), undefined);
  assert.equal(run(null), undefined);
});
