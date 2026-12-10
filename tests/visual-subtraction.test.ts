import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { Script } from "node:vm";

test("the published picture math game can parse its inline scripts", () => {
  const file = new URL("../public/visual-subtraction/index.html", import.meta.url);
  const html = readFileSync(file, "utf8");
  const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)];

  assert.ok(scripts.length > 0);
  assert.doesNotThrow(() => new Script(scripts.map(([, code]) => code).join("\n"), { filename: file.pathname }));
});
