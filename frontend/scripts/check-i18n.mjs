// Checks that the Indonesian and English dictionaries have the same keys and the same {placeholders}.
import { dictionaries } from "../src/dictionaries.js";

const { id, en } = dictionaries;
const problems = [];
for (const k of Object.keys(id)) if (!(k in en)) problems.push(`missing in en: ${k}`);
for (const k of Object.keys(en)) if (!(k in id)) problems.push(`missing in id: ${k}`);
const vars = (s) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(",");
for (const k of Object.keys(id)) if (k in en && vars(id[k]) !== vars(en[k])) problems.push(`placeholders differ: ${k}`);
if (problems.length) {
  console.error(problems.join("\n"));
  process.exit(1);
}
console.log(`i18n ok: ${Object.keys(id).length} keys in both languages`);
