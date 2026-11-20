// The EXACT browser-scratch ACL facts of the offline harness.
//
// The facts are the SHAPE that the production Windows host returns: the
// access rules with their type, rights, inheritance and propagation flags,
// the owner, the protection flags, the canonical flag and the reparse flag.
//
// They are the facts of a SYNTHETIC Windows identity. No Windows host is
// contacted and no ACL is ever changed.

export const SCRATCH_TEST_USER = "WIN-TEST\\User";
export const SCRATCH_TEST_SYSTEM = "NT AUTHORITY\\SYSTEM";

/** The EXACT expected access rules of the synthetic identity. */
export function scratchAccessEntries(principal = SCRATCH_TEST_USER) {
  return [
    {
      principal,
      type: "Allow",
      rights: "FullControl",
      inheritanceFlags: "ContainerInherit,ObjectInherit",
      propagationFlags: "None",
      isInherited: false,
    },
    {
      principal: SCRATCH_TEST_SYSTEM,
      type: "Allow",
      rights: "FullControl",
      inheritanceFlags: "ContainerInherit,ObjectInherit",
      propagationFlags: "None",
      isInherited: false,
    },
  ];
}

/**
 * The EXACT ACL facts of the synthetic identity.
 *
 * A mutation changes ONE fact: the caller owns the mutation, never this
 * helper.
 */
export function scratchAclFacts(overrides = {}) {
  const base = {
    owner: SCRATCH_TEST_USER,
    currentUser: SCRATCH_TEST_USER,
    inheritanceProtected: true,
    canonical: true,
    access: scratchAccessEntries(),
    reparse: false,
  };
  const merged = { ...base, ...overrides };
  if (overrides.access) merged.access = overrides.access;
  return merged;
}
