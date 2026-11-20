# Case To Production Owner

| Obligation | Production owner | Executable proof |
| --- | --- | --- |
| One interaction rule | `stage_a_activation.mjs::activateStageAControl` | runner imports the owner and contains no enable-control click or press |
| Exact observed failure class | same owner | process fixture defines a pointer click that times out; production owner never invokes it and performs one Enter activation |
| No retry or bypass | same owner | call trace contains one press and zero click/force/evaluate/dispatch calls |
| Hidden control | same owner | returns implicit with zero attempts |
| Disabled control | same owner | returns `B6_STAGE_A_ACTIVATION_CONTROL_DISABLED` with zero attempts |
| Unknown visibility/enabled state | same owner | returns `B6_STAGE_A_ACTIVATION_STATE_INVALID` |
| Root absence | same owner | returns `B6_STAGE_A_ACTIVATION_ROOT_UNAVAILABLE` |
| Keyboard timeout/failure | same owner | returns the allowlisted timeout/failure code after one attempt |
| Privacy-safe result | same owner | exact four-key frozen object: method, code, control state and attempt count |
| Product authority remains authoritative | `run_one_bvid.mjs` Stage A observation flow | activation only supplies `controlState`; permission, policy, capability and authority still come from product facts |

All negative cases drive the production owner in a separate Node process. The
fixture is a boundary double, not an alternate acceptance oracle.
