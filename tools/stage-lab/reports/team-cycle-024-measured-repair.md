# Cycle 024 — use the 506-stage failures to improve Lab repair

The starting point was the cycle 023 archive: 506 drafts screened, 68 synthetic development combat passes, 438 failures, and zero actual growth, strict, or curve certificates. No game or deployment files changed.

## Root cause and repair

- The mass screen used an explicit hypothetical state for later regions. Its camera entry diagnostic called `proven(d)`, which requires a certified predecessor. Replaying the recorded 10-2 failure raised `uncertified stage 10-2` before the Lab could inspect the observed entry jam. The screen also discarded the failing seed and input mode.
- The camera trace now accepts that exact state as an explicit diagnostic input; the existing certified-state path remains the default. The mass screen saves the failing seed/mode and compares up to two camera entry proposals on the same seed, input and hypothetical build. It selects a candidate only if the observed first jam disappears or occurs later. The complete development battle still runs independently, and a partial diagnostic improvement cannot count as a pass.
- Previously, every failed repair overwrote the last candidate, even when the failure moved earlier. The Lab now retains the previous draft after a learned candidate fails without measured progress, while recording the rejected signature and result so the next attempt can explore a different candidate. A recent progress streak receives a bounded follow-up ahead of fresh repairs in that region; after three consecutive progress trials, breadth-first order resumes.
- Recorded 8-13 reproduced the loss: the camera moved the first observed stuck tick from 1530 to 2715 and then 2790, but the next non-improving recipe discarded that draft. The regression test failed on the old behavior and passes with retention. The existing camera fixture tests also pass.

## Controlled outcome

Two isolated worktrees restored the same cycle 023 archive. Both ran three waves of 72 repair jobs with seven workers. The earlier policy was commit `3c8f570`; the revised policy includes the measured camera repair, retention, and bounded follow-up. Because the queue adapts after each wave, later waves use different stage orders; this compares equal starting checkpoints and work budgets, not identical later per-stage candidates.

| Development metric after 216 jobs | Earlier Lab | Revised Lab |
| --- | ---: | ---: |
| Full synthetic combat passes | 73 / 506 | 76 / 506 |
| `MONSTER_STUCK` | 180 | 169 |
| `MONSTER_OVERLAP` | 53 | 47 |
| `ALL_KILLS_PLAYTEST_FAILED` | 199 | 210 |
| `PLAYTEST_HP_MARGIN` | 197 | 210 |
| `IDLE_SURVIVED` | 3 | 4 |
| Sum of wave elapsed times | 206.2 s | 248.3 s |

The revised policy gained three complete development passes and exposed more active combat failures after clearing geometry. It costs about 42 seconds more over these three waves. The counts are development diagnostics with overlapping flags; neither policy has certified regional progression.

`lab-core.cjs` changed, so the Lab proof revision hashes changed. The region 1 checkpoint contains 23 saved local pass records, but none matched the current local proof revision in either the earlier or revised worktree (0/23 in both). This cycle adds no newly stale local proof records. Those records require the normal independent recheck before any certification claim; the 506-stage archive remains a synthetic development checkpoint.

The revised checkpoint is `team-cycle-024-batch-001.json.gz` (1,356,918 bytes). All 506 battle records have unique signatures. Restoring it into a fresh directory produced an identical snapshot. The new camera regression tests, existing camera entry fixtures, and mass production, factory, learning, and reuse tests passed. The remaining 430 development failures, especially active HP and kill failures, are the next measured bottleneck.

Resume from the saved checkpoint:
```sh
node tools/stage-lab/mass-factory.cjs restore tools/stage-lab/reports/team-cycle-024-batch-001.json.gz /path/to/new-batch
node tools/stage-lab/mass-supervisor.cjs /path/to/new-batch 30 7 72
```
