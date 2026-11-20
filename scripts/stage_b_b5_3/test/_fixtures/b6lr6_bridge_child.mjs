// The GC-B6L-R6 bridge CHILD.
//
// It observes the environment that the WSL-to-Windows bridge owner built and
// it drives the PRODUCTION ACL helpers with a controlled environment.
//
// Usage:
//   node test/_fixtures/b6lr6_bridge_child.mjs env
//   node test/_fixtures/b6lr6_bridge_child.mjs apply <windowsRoot>
//   node test/_fixtures/b6lr6_bridge_child.mjs inspect <windowsRoot>

import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const libDir = path.resolve(here, "..", "..", "lib");

const mode = process.argv[2] ?? "env";

if (mode === "env") {
  process.stdout.write(`${JSON.stringify({
    target: process.env.NAVIA_B6_SCRATCH_ACL_TARGET ?? null,
    wslenv: process.env.WSLENV ?? null,
  })}\n`);
  process.exit(0);
}

const { defaultAclApplier, defaultAclInspector } = await import(
  path.join(libDir, "browser_scratch.mjs")
);
const root = process.argv[3] ?? "";

if (mode === "apply") {
  const applied = defaultAclApplier({ root });
  process.stdout.write(`${JSON.stringify({ applied })}\n`);
  process.exit(applied === true ? 0 : 1);
}

if (mode === "inspect") {
  const facts = defaultAclInspector({ root });
  process.stdout.write(`${JSON.stringify({ facts })}\n`);
  process.exit(facts ? 0 : 1);
}

process.stdout.write(`${JSON.stringify({ error: "UNKNOWN_MODE" })}\n`);
process.exit(2);
