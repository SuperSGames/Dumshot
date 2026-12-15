# Cycle 026 — correct the 506-stage Lab diagnosis and resume legal progression

The cycle 025 checkpoint has 506 screened stages, 80 synthetic battle passes and 426 failures. Its mass screen deliberately equips two pistols with no skills. The pass count is a zero-skill stress result, so it cannot be read as a later-region playability or certification rate. Among the failures, 208 are geometry, 214 are active combat, and 4 are idle survival. All 214 active failures ended at zero HP.

## Build sensitivity on all 214 active failures

`mass-build-sensitivity.cjs` replayed each saved authored route with the same pistol levels and hypothetical tiers 1–3 in power, rapid, multi, health and armor. Each active pass was checked again with the idle-death gate at the same build. These builds are **not** claimed to be purchased or legally reachable.

| Outcome within tiers 1–3 | Stages |
| --- | ---: |
| Active and idle gates both pass at one tier | 45 |
| Active passes, but idle gate conflicts | 113 |
| Active never passes | 56 |
| **Total active failures diagnosed** | **214** |

The active-only pass tiers are 22 at tier 1, 70 at tier 2, and 66 at tier 3. The joint active-and-idle pass tiers are 16, 17, and 12. For example, 10-1 went from 57/150 kills and zero HP at the original build to a complete authored-route clear at tier 3; 18-1 went from 59/178 to a clear at tier 2. Stage 2-1 also clears active combat at tier 2 but violates idle death. Thus raising the synthetic build alone would hide a real design conflict. The full per-stage results are in `team-cycle-026-build-sensitivity.json`, based on cycle 025 archive SHA-256 `2356496e7f5d2d17ed13db021ebc3df7564f34a716a43d8de408f2e88cc672a6`.

The mass screen now labels its baseline explicitly as a synthetic zero-skill pistol stress screen. `mass-import-local.cjs` independently rechecks a passed mass draft against regional local gates. It tries the saved solver route and a bounded local route repair when needed. When a regional failure contains an attained build, the importer additionally requires that exact build to clear combat on the same draft and route that passes the local screen. It never imports a mass battle pass as a regional certificate.

## Region 1 legal path

The saved region 1 checkpoint began with 23 stale local proof records. All 23 passed independent recheck. The remaining 1-4 had an archived mass battle pass that used a different `pack-aware` route. Its authored route failed local combat; the saved route cleared combat but was input sensitive. The ordinary local route repair found a robust route, and the regional adoption gate independently passed it. This produced 24/24 current local proofs.

Growth then exposed an attained-build idle failure on 1-3. A policy-level growth failure with flags but no per-row failure object had discarded the locally valid draft. `region-batch.cjs` now retains it as `seedCandidate` for the next repair. Because this code changes the proof revision, all 24 local drafts were independently rechecked under the new revision before growth resumed.

The first pressure-only repair left 1-3's attained pistol 3/2 build idle-clear. Moving the last turret to column 3, row -11 made both the base pistol build and that attained pistol 3/2 build die when idle, while the full local screen still passed. A subsequent growth audit advanced past that failure and exposed a shotgun 3/3 active failure on predecessor 1-7. The archived 1-7 mass draft's saved route killed 129/137 enemies before death with that exact attained state; asking the existing growth solver for a route on the same draft and state produced 137/137 kills at 136 HP. That route also passed the full regional local screen. The independently adopted 1-3 and 1-7 drafts are saved in `team-cycle-026-region-1-routes24.json.gz` with 24/24 current local proofs at that point.

The next growth audit found an acquired shotgun 5/5 failure on predecessor 1-11. The growth solver found a route that cleared this exact build, but it failed the local input-stability screen. A local refinement passed that screen but failed the exact build; adopting it as a local draft exposed an even earlier acquired shotgun 2/2 failure. A small route shift on the mass draft passes both local and shotgun 5/5 checks, but the shotgun 2/2 build still dies before clearing its 136 enemies. The importer now rejects this low-build draft instead of promoting a route that only works at a stronger build. Five bounded production repair passes, each with three candidate previews, also failed the combat gate. The current region 1 checkpoint therefore has **23/24 current local proofs and zero growth, strict, or curve certificates**, with 1-11 in BUILD and the exact shotgun 2/2 failure recorded for the next repair. The 24-local archives are intermediate snapshots, not certified regions.

An encounter-capacity probe narrowed the 1-11 design conflict. Halving the authored wave counts produced 73 spawns and a complete acquired-build clear at 25 HP, still below the active HP margin; reducing the tank's damage factor from 0.55 to 0.30 raised the finish to 95 HP. Both layouts fail `DENSITY_TOO_FEW_ENEMIES`. Of the tested wave scales, 88 spawns still failed preflight and 98 passed, but the acquired build died at 98 and the growth route search did not rescue it. On the original 136-spawn encounter, hypothetical shotgun damage 18 instead of 10, or delay 0.6 instead of 0.8, also failed to prevent death. These probes were diagnostic only and were not adopted as proofs or policy changes.

The new sensitivity, mass-to-regional import, exact-build rejection, growth-candidate retention, and two-build idle regression tests pass. No gameplay or deployment files changed. The next design task is to make 1-11 clearable with its attained shotgun 2/2 state while meeting the structural density gate, preserving idle death and stable input, then rerun the growth audit before strict and curve certification.
