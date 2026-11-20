# GC-B6Y implementation

The immutable run exposed two independent paths.

1. Order 4 kept the correct conflict-limited semantic result, but its published
   receipt described five requests while the durable journal and Runtime
   diagnostic proved six. The service now retains the original candidate and
   quality result while rebuilding the derivative with the latest Provider
   receipt after a non-complete conflict-resolution attempt. A failed bounded
   resolution uses the adapter's current receipt only when the adapter can
   prove a newer count; no count is inferred.
2. Order 5 repeatedly returned evidence identifiers outside the active
   catalog. Structural shape alone no longer authorizes a candidate as repair
   context when the active catalog is available. Every nested evidence ID must
   be non-empty and belong to that catalog; otherwise regeneration falls back
   to the trusted extraction context.

The task-wide request cap remains eight. No quality threshold, failure code,
public schema, registry row, denominator, Provider policy or review protocol
changed.
