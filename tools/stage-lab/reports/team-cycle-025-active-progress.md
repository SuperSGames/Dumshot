# Cycle 025 — measure active combat progress in the 506-stage Lab

Cycle 024 ended with 76/506 synthetic development combat passes. The most common active failures had zero HP and incomplete kills. The Lab previously treated every failed active repair as equally unproductive, even when it killed more enemies.

The repair trial now records kills and compiled spawn count. A failed active candidate counts as partial progress only when its idle gate still passes, its failure remains in the active family, its encounter has the same spawn count, and it kills more enemies than the prior draft. This preserves the candidate for the next repair and adds bounded credit to recipe ranking. Partial progress never counts as a battle pass or a regional certificate. Legacy rows get their spawn count from the compiled saved draft when screened.

## Measured outcome

- A 72-job, seven-worker continuation from the same cycle 024 archive ended at **78/506 passes** under both the previous and revised policies (68.3 s versus 71.0 s). The broad queue reached few already-active failures, so this wave does not show a pass-rate gain from the new rule.
- A separate one-step probe screened 40 active failures from the cycle 024 archive. It found **2 full passes** and **2 partial active gains**. Stage 2-1 went from 52 to 58 kills against 179 spawns; 2-28 went from 20 to 26 against 134. Both still fail the active gate. Stage 3-4 and 6-2 passed the full synthetic battle. The probe results are in `team-cycle-025-active-pilot.json`; the four useful rows were independently replayed before saving.
- After the 72-job continuation and the four independently replayed rows, the saved checkpoint contains **80 passes, 426 failures, and zero certifications** across 506 stage records. There are 164 `MONSTER_STUCK`, 44 `MONSTER_OVERLAP`, 214 `ALL_KILLS_PLAYTEST_FAILED`, 214 `PLAYTEST_HP_MARGIN`, and 4 `IDLE_SURVIVED` flags; flags overlap.

The archive `team-cycle-025-batch-001.json.gz` contains the revised checkpoint. Restoring it into a new directory produced an identical 506-row snapshot. These screens use synthetic loadouts for inaccessible regions, so the normal local, growth, strict, and curve proofs remain necessary. Region 1 saved local proofs also remain stale under both the baseline and current proof revision and need independent recheck.

The active metric is deliberately narrow. It does not score extra kills obtained by adding spawns, and it does not measure player HP improvements when kills stay flat. Future cycles should focus on the 214 active failures and the persistent geometry failures without weakening the combat gates.

Resume with:
```sh
node tools/stage-lab/mass-factory.cjs restore tools/stage-lab/reports/team-cycle-025-batch-001.json.gz /path/to/new-batch
node tools/stage-lab/mass-supervisor.cjs /path/to/new-batch 30 7 72
```
