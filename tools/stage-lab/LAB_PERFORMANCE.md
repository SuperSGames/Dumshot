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

## 5.34 Lab-first throughput and proof integrity

- BUILD fills worker slots as each stage finishes; no region-wide barrier before
  dispatching the next generation. A candidate wave keeps a fixed input snapshot.
  Growth/strict/curve proofs keep cohort checks and diversity rejection.
- Exact, complete deterministic combat replays survive worker/process restarts.
  The journal checks engine, audit, code and runtime revision, argument values,
  repeated occurrence number and checksum. Partial or conflicting results cannot
  become passes. The journal is bounded by pruning at pool startup.
- Local screening cache keys include the allowed simple-route win rate. Export
  requires current audit and production revision, not a historical pass count.
- Live status includes the replay type, completed samples, cache hits and worker
  utilization; production workflow restores matching replay evidence and runs
  regression checks first.

Measured with three fixed real 5.34 candidates in fresh processes: cold local
screening 16,542 ms; restart screening 114 ms, with all three complete reports
identical (one local pass and two actual failures). See
`reports/lab-replay-cache-534.json`. This is exact-repeat evidence reuse, **not**
a claim of 145x fresh generation or region certification. The scheduler
regression uses intentionally uneven synthetic jobs to verify that a retry can
start before an unrelated straggler and that every stage retains its proof.
The cold real-generation benchmark runs both schedulers over a fixed four-stage
subset and bounded attempt count, with disk replay disabled. It does not certify
any stages for production.

```sh
node tools/stage-lab/test-streaming-lab.cjs
node tools/stage-lab/test-replay-journal.cjs
node tools/stage-lab/benchmark-replay-journal.cjs /tmp/replay-report.json
node tools/stage-lab/benchmark-streaming-lab.cjs /tmp/streaming-report.json
```
