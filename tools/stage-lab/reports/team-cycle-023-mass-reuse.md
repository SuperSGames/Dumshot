# Cycle 023 — complete first mass battle screen and reuse measured region 1 designs

- Continued the 506-stage, seed-50, regions-1–18 archive from cycle 021 in a separate worktree. The cycle 022 report recorded 121 screens on the PC, but those later checkpoints were not in the committed archive. This run restored the committed 24-screen archive and independently screened all 506 drafts. No recorded PC result was claimed or overwritten.
- A bounded 3-minute supervisor run and a 5-minute continuation completed the first screen. A separate 200-job, 7-worker repair wave then raised synthetic development combat passes to **53/506**. Existing passing stages were left alone. The screen uses the explicit hypothetical pistol loadout, so none of these passes is actual acquired-growth, strict, curve, regional certification, or deployment.
- An isolated 36-repair pilot of the existing learned policy added 1 pass. A proposed simple entry relocation was compared on the same 36 failures and added 0 passes; that experimental code was discarded. The retained policy is the cycle 022 policy.
- The earlier seed-50 region 1 checkpoint has 23 locally passing designs. All 23 matched this wave's map, policy, pattern, terrain, and duration. The new `mass-reuse.cjs` independently reruns static preflight and synthetic battle, checks the signature against all 506 rows, and imports only new full development passes. It imported **15** passing designs, preserved **6** already passing records, and rejected **2** for `MIXED_PRESSURE_REQUIRED`. Stage 1-4 was not eligible. Final result: **68 passed, 438 failed, 0 certified**. The manifest and acceptance rules were unchanged.
- Current failure flags: 200 `ALL_KILLS_PLAYTEST_FAILED` with 200 `PLAYTEST_HP_MARGIN`, 182 `MONSTER_STUCK`, 53 `MONSTER_OVERLAP`, and 3 `IDLE_SURVIVED`. Flags can overlap. A 340-record interim diagnostic found 91 of 141 observed stuck enemies had not completed entry, 67 were near turret bases, and all 137 HP-margin failures had HP 0. Those interim proportions are not final-cohort estimates.
- Saved the complete 506-design and 506-battle checkpoint as `team-cycle-023-batch-001.json.gz` (1,337,326 bytes). Every stage signature is unique. Restoring the archive into a fresh directory produced a snapshot exactly equal to the source. `test-mass-reuse.cjs` checked map identity rejection, independent 1-1 replay, existing pass preservation, no certificate import, and repeated import stability.
- Next bottlenecks are the 438 failed development battles and full actual acquisition, strict, and curve proof. Reusing a synthetic pass can seed a regional recheck; it cannot certify the region. Repair methods should be compared on the exact same failed stages before adoption.

Resume the saved development battle checkpoint:
```sh
node tools/stage-lab/mass-factory.cjs restore tools/stage-lab/reports/team-cycle-023-batch-001.json.gz /path/to/new-batch
node tools/stage-lab/mass-supervisor.cjs /path/to/new-batch 30 7 72
```
