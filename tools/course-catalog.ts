import { readFileSync, existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import assert from "node:assert/strict";
import {
  selectPublished,
  isElective,
  pictures,
  assetPath,
  unique,
  type Card,
  type Rule,
  type Catalog,
} from "../src/course/catalog.ts";

export const read = (file: string) => JSON.parse(readFileSync(file, "utf8"));
function safeFields(source, keys: string) {
  return Object.fromEntries(
    keys
      .split(" ")
      .filter((k) => Object.hasOwn(source, k))
      .map((k) => [k, source[k]]),
  );
}
const sceneFields = new Map([
  ["clock", "hour minute"],
  ["calendar", "year month day weeks"],
  ["pattern", "cycle shown"],
  ["trio", "motif amounts"],
  ["array", "motif across down"],
  ["passage", "heading lines keyLine"],
]);
export function runtimeCatalog(cards: Card[], rules: Rule[]): Catalog {
  const used = new Set(cards.map((c) => c.code));
  const standards = unique(rules, (r) => r.code);
  const content = cards.map((c) => {
    const card = safeFields(
      c,
      "id version status approvedVersion placementApprovedVersion code subject grade term skillId context usage phase task prompt hint feedback followUp route kind",
    );
    const standard = standards.get(c.code);
    if (standard && isElective(standard)) card.elective = true;
    const scene = safeFields(
      c.scene,
      "type needs total moved unit perGroup groups capacity text adultOnly",
    );
    if ("objects" in c.scene)
      scene.objects = c.scene.objects.map((o) =>
        safeFields(o, "id text color pattern shape"),
      );
    if (c.scene.type === "graph")
      scene.rows = c.scene.rows.map((row) => safeFields(row, "day icons"));
    const fields = sceneFields.get(c.scene.type);
    if (fields) Object.assign(scene, safeFields(c.scene, fields));
    card.scene = scene;
    if (c.kind === "choice") {
      card.options = c.options.map((o) => safeFields(o, "id text"));
      card.answer = c.answer;
    }
    if (c.kind === "observe") card.rubric = c.rubric;
    if (c.kind === "split") {
      card.rule = c.rule;
      card.bins = c.bins;
    }
    if (c.kind === "sort")
      card.passes = c.passes.map((p) => safeFields(p, "by bins expected"));
    return card as Card;
  });
  return {
    enabled: content.length > 0,
    cards: content,
    ...(used.size
      ? {
          rules: rules
            .filter((r) => used.has(r.code))
            .map(
              (r) =>
                safeFields(
                  r,
                  "code subject scope band termExamples schoolExamples supplement",
                ) as Rule,
            ),
        }
      : {}),
  };
}
export function assets(root: string) {
  return new Set(
    Object.entries(pictures)
      .filter(([, names]) =>
        names.every((name) => existsSync(join(root, assetPath(name)))),
      )
      .map(([k]) => k),
  );
}
export function checkBuild(root: string) {
  const raw: Catalog = read(join(root, "course/catalog.json"));
  assert.equal(typeof raw.enabled, "boolean");
  const { accepted, excluded } = selectPublished(
    raw.cards,
    raw.rules ?? [],
    assets(root),
  );
  assert.deepEqual(
    excluded,
    [],
    "Catalog contains ineligible activities: " + JSON.stringify(excluded),
  );
  assert.deepEqual(
    raw,
    { ...runtimeCatalog(accepted, raw.rules ?? []), enabled: raw.enabled },
    "Only approved runtime fields may ship",
  );
  assert(!raw.enabled || accepted.length > 0);
  unique(accepted, (c) => c.id);
  for (const entry of readdirSync(root, {
    recursive: true,
    encoding: "utf8",
  })) {
    const file = entry.replaceAll("\\", "/");
    assert(
      !/curriculum\.v\d+\.json$|^course\/.*\.(docx|pdf|xlsx)$|교육과정.*\.(docx|pdf|xlsx)$/i.test(
        file,
      ),
      "Private source in build: " + file,
    );
    if (
      file.startsWith("course/") &&
      file !== "course/catalog.json" &&
      file !== "course/art"
    ) {
      assert(
        Object.values(pictures)
          .flat()
          .some((name) => assetPath(name) === file),
        "Unexpected course file: " + file,
      );
    }
    if (!/\.(json|js|html|ts)$/i.test(file)) continue;
    const s = readFileSync(join(root, file), "utf8");
    if (
      /["']legacyLinks["']\s*:|["']designOnly["']\s*:\s*true|["']examples["']\s*:\s*\[\s*\{\s*["']cardId["']/.test(
        s,
      )
    )
      throw Error("Source material in build: " + file);
  }
  console.log(
    root +
      " • " +
      (raw.enabled ? accepted.length : 0) +
      " active, " +
      accepted.length +
      " approved",
  );
}
