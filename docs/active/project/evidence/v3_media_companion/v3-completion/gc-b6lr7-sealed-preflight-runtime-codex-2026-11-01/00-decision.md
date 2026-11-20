# GC-B6B Preflight Codex Decision

## Verdict

`GC-B6B BLOCKED BEFORE MACHINE GATE / GC-B6L-R7 OFFLINE CORRECTIVE AWAITING CLAUDECODE`

R6 is proven on the real host: preparation created and verified the complete
browser-scratch batch. The production preflight then crashed before writing a
receipt because the sealed snapshot does not contain
`services/local-runtime/.venv`, while preflight resolves its interpreter below
its own snapshot root.

Two adjacent ownership defects are part of the same failure boundary: Runtime
`spawn` has no asynchronous error owner, and preflight early exits bypass
cleanup/final receipt. They must be closed together before another candidate
entry.

No sequencer or source ran. The candidate authorization remains unconsumed and
has no run id. Public contract change: **none**.
