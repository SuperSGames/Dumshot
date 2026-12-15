# GEN-002 independent generation test (baseline)
- Baseline commit 751b81f, engine 5.34; source pinned from tracked index, Node source/config, and one witness fixture JSON via git archive. Use a separate checkout at the pinned baseline as BASELINE_REPO.
- Replay command: timeout -s KILL 30s node tools/stage-lab/diagnostics/camera-entry-baseline.cjs "$BASELINE_REPO" baseline > /tmp/dumshot-gen002-baseline.jsonl
- Local command: GEN002_ONLY_LOCAL=1 timeout -s KILL 24s node tools/stage-lab/diagnostics/camera-entry-baseline.cjs "$BASELINE_REPO" baseline-local > /tmp/dumshot-gen002-baseline-local.jsonl
- Both bounded runs exited successfully, total measured in-script ~14.0 s CPU-wall, no production checkpoint read or writes requested; included baseline code hash.
- Map seed 50, generated candidates v0 with design-prior transfer; fixed fixtures use recorded d and scenario. All six preflight pass.
- Independent trace uses live g.distance, same C.step + targets + monitor, stops on idle termination / stuck; first overlap and terminal stuck recorded separately. Fixed fixtures and failures use same exact reproduction seed and mode; controls also pass all three official previewIdle inputs.

| Case | Draft seed | Scenario seed | First actual overlap | Terminal | HP | Full local |
|---|---:|---:|---|---|---:|---|
| fixture 1-3 | 120617 | 50 | t680 newborn walker, barrel (4,-14); actual 400.8 nominal 544 (nominal clear) | runner stuck t1005 | 196 | MONSTER_STUCK |
| fixture 1-8 | 264941 | 50 | none (drift 583.2 by stuck) | runner stuck t1125, not blocked at actual distance | 197.9375 | MONSTER_STUCK |
| generated 1-3 v0 | 15888 | 1 | t1102 newborn walker, crate (0,-18); actual 729.6 nominal 881.6 (nominal clear) | walker stuck t1170 | 200 | MONSTER_STUCK (seed50) |
| generated 1-8 v0 | 55483 | 1 | t2134 newborn runner, crate (4,-24); actual 1228.8 nominal 1707.2 (nominal clear) | walker stuck t2280 entry complete | 194.225 | MONSTER_STUCK (seed50) |
| generated 1-14 v0 | 102997 | 1 | none before lost | lost t983 | 0 | ALL_KILLS_PLAYTEST_FAILED, PLAYTEST_HP_MARGIN |
| generated 1-16 v0 | 118835 | 1 | none before lost | lost t1636 | 0 | ALL_KILLS_PLAYTEST_FAILED, PLAYTEST_HP_MARGIN |

The last two are idle controls only (all primary/minimum idle gate passes); not local or regional passing controls. Local used original route.
An idle death before original collision tick is censored, not proof of same entry clearance. No certification claims.

# Frozen GEN-002 experimental proposal result
- Candidate snapshot (baseline + frozen lab-core.cjs); SHA256 lab-core 679341ca937a8fc3a3eabebdde1775a8ec8f6f600b963c9f0d37e4d45df8c3f9.
- Command: timeout -s KILL 35s node tools/stage-lab/diagnostics/camera-entry-experiment.cjs "$CANDIDATE_REPO" patch > /tmp/dumshot-gen002-post.jsonl
- Exit 0, elapsed 32.143 seconds from in-script monotonic wall timer. Rounds=2 case; no overlapping performance benchmark. Same six baseline case identities confirmed; before replay outputs 6/6 matched independent old exact trace (pass/result/HP/tick/overlap).
- 4 failing cases yielded 8 unique candidate proposals (2 per case); 8/8 preflight pass and 8/8 preserve shape invariants (compiled spawn time/type/behavior, obstacle/turret properties/populations, authored route/loadout/progression/duration); independent C.step trace and patched camera trace pass/result/HP/tick/overlap parity 8/8. 0/8 passes same exact idle; therefore no local verification launched (0 tested, not 0/8 certified). Controls both unchanged, exact old seed and all preview inputs pass, zero proposals.
- Both proposals per case had identical listed outcomes despite distinct entry coordinates. Terminal witnesses are distinct from first overlap.

| Case | Changed entries per proposal | Old→new actual colliding birth count | New first overlap | New terminal (both proposals) | New HP |
|---|---:|---:|---|---|---:|
| fixture 1-3 | 5 | 4→8 | walker t1031 (actual 400.8, nominal 824.8, blocked vs nominal clear) | walker t2190 stuck (entry incomplete) | 187.4275 |
| fixture 1-8 | 1 | 0→0 | none | walker t1275 stuck (entry complete) | 195.875 |
| generated 1-3 v0 | 2 | 1→4 | walker t1177 (actual 729.6, nominal 941.6, blocked vs nominal clear) | walker t1365 stuck (entry incomplete) | 200 |
| generated 1-8 v0 | 1 | 1→0 | none | same walker t2280 stuck (entry complete) | 194.225 |

All observed baseline collision horizons reached; no earlier idle death/right-censoring in candidate comparisons.
Actual birth count includes newly reached post-baseline-termination events (different horizon); these counts cannot be treated as a directly proportional degradation. Later overlaps are real, however, and prevent exact idle pass. Generated 1-8 reaches same horizon and old collision is removed in exact trace. Both1-3 cases reached longer horizons, newly observed later collisions defeat the geometry-only repair. Fixture 1-8 illustrates drift/entry-stuck without a birth-mask collision and a different post-entry chase failure after relocation.
**Decision:** no default activation. Evidence supports retaining opt-in runtime diagnostic subject to reviewer integrity; neither local nor regional proof established. No production files/checkpoints touched by independent test.
Common-horizon comparison from raw recorded birth-event identities: all 8/8 proposals have zero colliding births by original terminal tick. Fixture 1-3 original indices [39,45,47,55] all cleared through t1005; new colliding events [63,65,83,84,86,90,101,107] occur strictly later. Generated 1-3 original index [64] cleared through t1170; new indices [69,74,75,81] occur later. Generated 1-8 index [126] cleared through equal t2280 horizon. Each original first-overlap birth index no longer appears in the changed actual collision list. This is a measurable partial ingress correction, but not whole-run quality acceptance.
