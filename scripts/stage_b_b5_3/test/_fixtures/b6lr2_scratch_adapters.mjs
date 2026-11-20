// The TEST-ONLY browser-scratch boundary doubles.
//
// The runner, the production preflight and the operator entrypoint read this
// module when the environment names it. It replaces the Windows ACL
// application, the Windows ACL inspection and the Windows path conversion —
// and nothing else: the binding, the shape, the marker, the ownership and
// the lifecycle checks stay the production ones.
//
// No Windows host is contacted and no ACL is ever changed.

import { scratchAclFacts } from "./b6lr3_scratch_facts.mjs";

export const scratchAdapters = {
  applyAcl: () => true,
  inspectAcl: () => scratchAclFacts(),
  toWindowsPath: (value) => `C:/navia${String(value).replace(/^\/tmp/, "")}`,
};
