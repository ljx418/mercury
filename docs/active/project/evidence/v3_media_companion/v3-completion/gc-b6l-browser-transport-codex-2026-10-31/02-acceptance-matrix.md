# GC-B6L Acceptance Matrix

| ID | Requirement | Required oracle |
|---|---|---|
| L1 | One launch-plan owner | Runner and preflight import the same resolver; mutation tests reject divergence |
| L2 | Windows Chrome uses CDP | Process-level adapter test proves explicit spawn, CDP poll/connect and `Extensions.loadUnpacked`; no pipe launch |
| L3 | Linux Chromium remains supported | Process-level test proves its declared transport and owned cleanup |
| L4 | No silent fallback | Configured executable failure remains terminal; Playwright Chromium is not substituted |
| L5 | Zero-action preflight parity | Unsupported/mismatched transport is rejected before grant, Cookie or process action |
| L6 | Exact accounting | Failed process spawn/early exit increments attempt count; live Chrome/window facts remain separate |
| L7 | Mute and ownership | Launch plan and live argv both require `--mute-audio`; only owned process trees are terminated |
| L8 | Stable diagnostics | Browser selection/start/CDP failures map to allowlisted B6 codes without paths or raw stderr |
| L9 | Default behavior protected | Existing candidate, aggregate, publisher and B6K regressions remain green |
| L10 | Consolidated gate | Full Stage B offline suite passes once; external action counters remain zero |

No fresh six-source run belongs to this workpack. A later run requires a new
explicit authorization after Codex accepts GC-B6L.
