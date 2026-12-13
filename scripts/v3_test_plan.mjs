import fs from "node:fs";
import path from "node:path";
import { buildInventory, discoverTests, inventoryDefects, loadPolicy, REPO_ROOT, INVENTORY_FILE, selectTests } from "./lib/v3_test_policy.mjs";

try {
  const args = process.argv.slice(2);
  const phaseArg = args.find((arg) => arg.startsWith("--phase="));
  const changed = args.filter(arg => arg.startsWith("--changed=")).map(arg => arg.slice("--changed=".length));
  if (args.some((arg) => !["--inventory", "--check"].includes(arg) && !arg.startsWith("--phase=") && !arg.startsWith("--changed="))) {
    throw new Error("Usage: node scripts/v3_test_plan.mjs [--inventory | --check | --phase=development|preview|release [--changed=<path>]]");
  }
  if (args.length - changed.length > 1 || changed.length && !phaseArg) throw new Error("Choose one mode only");
  const policy = loadPolicy();
  const files = discoverTests();
  for (const file of Object.keys(policy.overrides)) {
    if (!files.includes(file)) throw new Error(`Classified test module missing: ${file}`);
  }
  const inventory = buildInventory(files, policy);
  if (args.includes("--inventory")) {
    console.log(JSON.stringify(inventory, null, 2));
  } else if (args.includes("--check")) {
    const recorded = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, INVENTORY_FILE), "utf8"));
    const defects = inventoryDefects(recorded, inventory);
    if (defects.length) throw new Error(defects.join("\n"));
    console.log(`Test inventory OK: ${files.length} modules; ${JSON.stringify(inventory.counts)}; no target execution`);
  } else {
    console.log(JSON.stringify(selectTests(files, policy, phaseArg?.slice("--phase=".length) ?? "development", changed), null, 2));
  }
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
