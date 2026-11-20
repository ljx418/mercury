// The GC-B6L-R4 lifecycle RACE helper.
//
// It performs ONE lifecycle transition in its OWN process, so two of them
// can compete for the SAME child of the SAME batch. The exclusive lock and
// the exact current state make exactly one of them succeed.
//
// Usage:
//   node test/_fixtures/b6lr4_transition_race.mjs <batchRoot> <childId> <runId> <registrySha256>

import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const libDir = path.resolve(here, "..", "..", "lib");

const { beginScratchChildConsumption } = await import(path.join(libDir, "browser_scratch.mjs"));

const [batchRoot, childId, runId, registrySha256] = process.argv.slice(2);
const result = beginScratchChildConsumption({
  batchRoot,
  childId,
  runId,
  registrySha256,
});
process.stdout.write(`${JSON.stringify({ ok: result.ok === true, codes: result.codes ?? [] })}\n`);
process.exit(result.ok === true ? 0 : 1);
