# Stage Lab v5.31

The region blueprint supplies the encounter role and tuning. Candidate policy 2
ranks three proposals by spawn rhythm, direction diversity, layout similarity,
repair evidence and outcomes for the same failure context. These are design
heuristics only. One winner enters the local screen. Local results cannot
replace growth, strict or curve proofs. The coordinator owns checkpoint writes.

Combat slices yield at replay boundaries after 12 seconds. A worker is
terminated at 30 seconds and its last acknowledged slice is retried once.
Partial replay data lives in the coordinator and expires on process exit.
The collision audit revision changed, so old local proofs require rechecking.

## Reproduce from tools/stage-lab

Run each command separately. The benchmark pins the drafts and loads the
older game engine for the baseline, keeping the screening harness constant.
Rechecks write isolated temporary files and never certify production data.

```sh
node benchmark-screen.cjs 50834c9 1-5 1-8 1-21 --baseline
node benchmark-screen.cjs 50834c9 1-5 1-8 1-21
node recheck-failed.cjs 1 42 1 1-5,1-8,1-21 50834c9
node recheck-failed.cjs 1 42 3 1-5,1-8,1-21 50834c9
```

One cold process per command, one observation per stage, milliseconds.

| Stage | 5.30 | 5.31 | Full report SHA-256 comparison |
|---|---:|---:|---|
| 1-5 | 20081 | 15770 | equal |
| 1-8 | 14353 | 11541 | equal |
| 1-21 | 9097 | 6234 | equal |

All three failed. Coordinator elapsed time for the three rechecks was
32601 ms with one worker and 21229 ms with three. These measurements
do not predict time to certify a region or establish optimal concurrency.
