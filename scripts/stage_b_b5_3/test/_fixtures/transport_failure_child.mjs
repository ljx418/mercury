// The CHILD of the bounded transport regression.
//
// The child performs ONE bounded request against a fetch double that
// refuses, prints the settled fact and EXITS ON ITS OWN.  A transport that
// leaves its deadline timer or its body behind keeps the event loop alive:
// the child would print the fact and then hang, and the parent would have
// to kill it.  The regression proves the natural exit.

import { fetchBounded } from "../../lib/display_v2.mjs";

const code = await (async () => {
  try {
    await fetchBounded({
      url: "http://127.0.0.1:1/never",
      deadlineAt: Date.now() + 5000,
      maxBytes: 1024,
      fetchImpl: async () => {
        throw new Error("the route refused");
      },
    });
    return "NO_FAILURE";
  } catch (error) {
    return error?.code ?? "NO_CODE";
  }
})();

process.stdout.write(`${JSON.stringify({ settled: true, code })}\n`);
