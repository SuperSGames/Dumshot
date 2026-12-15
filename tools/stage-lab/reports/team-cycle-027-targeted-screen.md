# Cycle 027 — target the measured 506-stage failures

The starting cycle 025 archive contains 506 stage drafts and 80 synthetic zero-skill pistol battle passes. It is a development stress screen, not an attained-build or regional certification result. Its 426 failures comprise 208 geometry failures (164 stuck, 44 overlap), 214 active combat failures, and 4 idle failures.

`mass-battle.cjs` now accepts a failure family (`active`, `geometry`, `idle`, or `other`) and selects only records with that measured family while preserving its existing regional queue and unchanged battle gates. The new queue test checks family isolation, round-robin order, and invalid input. This lets the Lab spend a bounded run on the failure type being studied.

From an exact restore of the cycle 025 archive, a 60-job active pilot produced **zero new passes and zero same-spawn kill gains**. All 60 learned proposals were rejected and their original drafts retained. Repeating that route under the zero-skill loadout has no measured benefit.

Two geometry-focused runs then screened 60 and 120 distinct failed drafts. The final checkpoint has **82/506 synthetic passes**, 424 failures, and zero certifications. Geometry failures fell from 208 to 180: 164 to 144 `MONSTER_STUCK`, and 44 to 36 `MONSTER_OVERLAP`. Among the 180 examined geometry records, 128 still fail geometry, 25 now reach an active combat failure, 1 reaches an idle failure, and 2 pass the synthetic battle. The new passes are 1-15 (108/108 kills) and 3-18 (147/147 kills); each passed a separate replay from its saved draft with the idle gate and complete active combat. Active failures increased to 240 because the fixed geometry exposed their next failing gate. This is an honest stage-by-stage progression, not 28 new battle passes.

The complete 506-record checkpoint is `team-cycle-027-batch-001.json.gz`. The mass screen remains a synthetic development test. Region 1's current local checkpoint remains at 23/24; growth, strict, and curve certifications remain at zero. The next useful design work is to resolve attained-build failures, starting with region 1 stage 1-11, and to continue geometry repair with a measured improvement rate rather than treating all 506 failures as one queue.

Reproduce the targeted screen from a fresh directory:

```sh
node tools/stage-lab/mass-factory.cjs restore tools/stage-lab/reports/team-cycle-025-batch-001.json.gz /tmp/cycle-027
node tools/stage-lab/mass-battle.cjs /tmp/cycle-027 60 7 2 120000 repair active
node tools/stage-lab/mass-battle.cjs /tmp/cycle-027 60 7 2 120000 repair geometry
node tools/stage-lab/mass-battle.cjs /tmp/cycle-027 120 7 2 180000 repair geometry
node tools/stage-lab/mass-factory.cjs pack /tmp/cycle-027 /tmp/cycle-027.json.gz
```
