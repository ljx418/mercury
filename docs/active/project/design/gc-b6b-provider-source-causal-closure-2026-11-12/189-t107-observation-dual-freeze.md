# T107 Observation Design: Dual Actual Freeze

Architecture msg_684c44ea5156 and test msg_71a3347ce7c5 BOTH FREEZE_READY on
COMPLETE188 SHA256 ac445412da418ef68610f3728ac8fb61cad4ec3a879fcc6715f608aba766a7dc. Design-only, not cause or execution proof.
Actual source26/protected9 matched180. Original terminal77f700be/incarnation147d07d4
screen actual178 return/idle reverified; same logical80656c7b, no relaunch/config route.

Choose the narrow thread-local tracing mechanism both reviewers concretely found
feasible. Install inside the actual invoking thread, exact held code object/current
invocation frame; bind descriptor by captured identity (device/inode) and process/
invocation, never FD alone. Refuse observation only when prior tracing is present
rather than overwrite it. Restore trace and delegating wrapper in finally and
release frame/traceback/exception references. Reduce exact finally-caught exception,
not an incidental recovered event; bounded samples/enums/scalars only. No second
read/parser call/native child or OS-wide monkeypatch. Original timing overhead is
disclosed; budgets/clock/result/exceptions unchanged. Non-recurrence leaves old
inner cause UNKNOWN. Preserve exact cache probes/genuine positive/t107 controls.

191 exact TWO existing test paths only, original writer static activation190 next;
all tests/import/native/DATA/live remain OFF. Actual-delta independent HOLD review
must precede separate ONE guarded causal command. Historical negatives/63warnings/
four skips/custody methods/Nov18 cap/NEW429 STOP and no B6/B7/C acceptance retained.
