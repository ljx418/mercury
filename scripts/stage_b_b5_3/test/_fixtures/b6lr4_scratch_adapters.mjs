// The GC-B6L-R4 browser-scratch boundary doubles.
//
// The production preflight and the operator entrypoint read this module when
// the environment names it. It replaces the Windows ACL application, the
// Windows ACL inspection and the Windows path conversion — and nothing else.
//
// The MUTATION is selected by the environment, so one seam covers every
// composition case:
//
//   NAVIA_B6_TEST_ACL_MUTATION=reparse   the inspected path is a reparse point
//   NAVIA_B6_TEST_ACL_MUTATION=deny      the inspected path carries a deny ACE
//   NAVIA_B6_TEST_ACL_MUTATION=inherited the inspected path carries inherited
//                                       entries, except the path that names
//                                       NAVIA_B6_TEST_ACL_DIRECT_PATH
//   NAVIA_B6_TEST_ACL_MUTATION=null      the inspection returns nothing
//
// No Windows host is contacted and no ACL is ever changed.

import { scratchAclFacts, scratchAccessEntries } from "./b6lr3_scratch_facts.mjs";

export const scratchAdapters = {
  applyAcl: () => true,
  inspectAcl: (facts) => {
    const mutation = process.env.NAVIA_B6_TEST_ACL_MUTATION ?? "";
    const root = String(facts?.root ?? "");
    if (mutation === "null") return null;
    if (mutation === "reparse") return scratchAclFacts({ reparse: true });
    if (mutation === "deny") {
      return scratchAclFacts({
        access: [
          ...scratchAccessEntries(),
          {
            principal: "Everyone",
            type: "Deny",
            rights: "FullControl",
            inheritanceFlags: "ContainerInherit,ObjectInherit",
            propagationFlags: "None",
            isInherited: false,
          },
        ],
      });
    }
    if (mutation === "inherited") {
      // The PARENT-ONLY apply: the parent keeps its direct rules and every
      // other path carries the inherited entries that Windows would report.
      const direct = process.env.NAVIA_B6_TEST_ACL_DIRECT_PATH ?? "";
      if (direct && root.endsWith(direct)) return scratchAclFacts();
      return scratchAclFacts({
        access: scratchAccessEntries().map((entry) => ({ ...entry, isInherited: true })),
      });
    }
    return scratchAclFacts();
  },
  toWindowsPath: (value) => `C:/navia${String(value).replace(/^\/tmp/, "")}`,
};
