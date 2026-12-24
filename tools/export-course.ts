// Emit only the reviewed runtime payload. The source is never edited.
import { selectPublished } from "../src/course/catalog.ts";
import { assets, read, runtimeCatalog } from "./course-catalog.ts";
const source = process.argv[2];
if (!source) throw Error("Expected a private source path");
const data = read(source);
const { accepted, excluded } = selectPublished(
  data.cards,
  data.standards,
  assets("public"),
);
const result = runtimeCatalog(accepted, data.standards);
// Keep activation a separate, explicit release decision.
result.enabled = false;
console.error(accepted.length + " eligible, " + excluded.length + " excluded");
for (const item of excluded)
  console.error(item.id + " v" + item.version + " " + item.reason);
console.log(JSON.stringify(result, null, 2));
