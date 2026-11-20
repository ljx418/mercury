# GC-B6AA oracle map

| Obligation | Production owner | Executable oracle |
| --- | --- | --- |
| Same task has one in-flight operation | `createTaskSingleFlight()` | Concurrent calls return the identical Promise and call the operation once |
| Failure does not permanently lock a task | `createTaskSingleFlight()` settle handler | A rejected operation is followed by one successful explicit operation |
| Different tasks do not block each other | Task-id keyed map | Two task ids start and settle independently |
| Sidepanel uses the owner | `materializeCurrentMediaTask` | Typecheck and E2E build resolve the import and the generic Promise contract |
| Existing Stage B behavior remains closed | Stage B production owners | Consolidated offline suite passes 988/988 |

The machine-negative child-04 row remains failed. GC-B6AA does not manufacture
a frame, bundle, completion or review fact for that historical run.
