# Stage Lab adaptive development loop

Goal: increase real qualified stage yield per unit time without weakening any
combat, variety, growth, strict or regional certification gate. Do not focus
production on one stage ID. A local pass is not a certified stage.

## Roles (select as needed)

Roles are responsibilities, not a required headcount. The coordinator may
work alone for a small, low-risk fix or expand the team when independent
quality checks, parallel analysis or implementation ownership justify it.
Choose the smallest effective team; adapt the workflow from measured
qualified yield and test cost. For high-risk proof and generation changes,
use genuinely independent verification where possible. Do not force six
agents, duplicate work, or contend for CPU during measured benchmarks.

| Role | Responsibility | Authority |
|---|---|---|
| Planner | Prioritize lab-wide root causes and design measurable fixes. | Defines experiment and acceptance criteria. |
| Programmer | Implement the approved minimal change; add regression tests. | Sole production-code editor during the cycle. |
| Test A: generation | Real diverse stage samples, candidate quality, witnessed failures, pass yield. | Read-only source; isolated test checkpoints. |
| Test B: integrity | Exact evidence, idle/collision/route/HP/diversity/growth/strict gates; adversarial cases. | Read-only source; isolated regression fixtures. |
| Test C: performance | Cold and restart timings, worker utilization, retries, throughput and resource contention. | Read-only source; controlled benchmark runs. |
| Reviewer | Independently reconcile tests, inspect diff, reject unsupported claims and recommend next changes. | May reject a patch; cannot certify stages on synthetic tests alone. |

The coordinator dispatches the roles, keeps the baseline revision fixed, gives
write ownership to one programmer and merges only reviewed, independently
verified changes. The reviewer returns defect reports to the planner, not just
approval to the programmer.

## Cycle

1. Pin code revision, engine, audit revision, seeds, stage sample, worker count
   and attempt budget. Testers run on isolated directories; never overwrite
   production checkpoints. Do not run competing CPU-heavy timing benchmarks.
2. Planner proposes one system-wide improvement from measured failures. Define
   specific unchanged invariants and a success criterion before modification.
3. Programmer implements it and runs targeted regressions.
4. Select the necessary independent checks of the same new revision; distinguish evidence
   from inference and report adverse or inconclusive results without masking them.
5. Reviewer checks reproduction, safety gates, regressions and measurement scope.
   On rejection, return evidence to the planner; do not approve a mere faster failure.
6. Coordinator commits verified code, report and remaining limitations to the
   work branch. Production promotion is a separate decision and requires the
   actual regional certification gate. Repeat the cycle with the next measured cause.

## Required test return

- Code/engine/audit revision, seed(s), sample and budget, command, duration.
- Attempts, complete local passes, growth and strict passes, certified stages
  (clearly distinguish not run from zero passes), flags and failure witnesses.
- Cold attempt rate and local/certified yield per hour separately; restart-cache
  speed is not new-generation speed. Compare like-for-like measurements.
- Evidence integrity and preserved gates; exact regression or improvement.
- Remaining blockers and highest-priority proposal for the next cycle.

Only a real autonomous runner or an active team session can continue this loop;
this document itself is not an always-on service.

## Triage and promotion

- P0: fail-open certification, stale/incorrect evidence, wrong input, impossible
  stage accepted. Pause promotion; reproduce the counterexample and fix it before
  optimizing yield. A final export must be recomputed against the actual plan.
- P1: repeated genuine inability to generate a playable/valid candidate. Group
  witnessed failures by mechanism, not stage number. Test a causal alternative
  against the exact original scenario, reject new regressions, then test full
  local gates and diverse fresh candidates. An improved intermediate metric is
  not a pass. If the same operator repeatedly fails, retire it or redesign it.
- P2: throughput, worker scheduling, duplicate computation, telemetry. Optimize
  only after correctness, with identical inputs and independent proof checks.
  Fast failures are not production success. Performance testers must not share
  CPU time with other heavy test runs during timing comparisons.

Keep a pinned baseline and a frozen candidate snapshot for independent tests.
If tests run while the programmer continues editing, test the frozen snapshot,
not live working files. The reviewer can reject a candidate experiment and
return its evidence to the planner without merging the experiment. A failing
quality experiment must not be promoted merely because its unit tests are green.

## First-cycle reproducible quality diagnostics

From the repository root (use the same pinned baseline and candidate source
snapshots for comparisons):

```sh
DUMSHOT_REPO="$BASELINE_REPO" node tools/stage-lab/diagnostics/fresh-raw-audit.cjs
DUMSHOT_REPO="$CANDIDATE_REPO" DUMSHOT_BASELINE_REPO="$BASELINE_REPO" \
  node tools/stage-lab/diagnostics/exact-geometry-audit.cjs
```

The generation test returns real preflight/idle/geometry evidence and optionally
local screening, never a region certificate. The first-cycle measured evidence
is `reports/team-cycle-001-generation.json`.

## Shared work queue

`LAB_TEAM_QUEUE.json` is the handoff between team sessions. A planner takes the
highest-priority open item and records an experiment; the coordinator alone
moves items through `planned`, `implementing`, `testing`, `review`,
`accepted`, `rejected`, or `blocked`. Record a pinned baseline/candidate
revision and report references. A rejected experiment must remain distinguishable
from the next improved hypothesis; do not keep repeating it blindly. An
`accepted` software fix is not equivalent to a certified game stage.

Independent regression commands (from the repo root):

```sh
node tools/stage-lab/diagnostics/proof-binding-regression.cjs
node tools/stage-lab/diagnostics/proof-cache-regression.cjs
node tools/stage-lab/diagnostics/worker-utilization-regression.cjs
node tools/stage-lab/diagnostics/camera-drift-audit.cjs
```

The two initial synthetic proof regressions and the newer proof-dependency regression also run as part of the production
workflow preflight when the reviewed branch is promoted. The utilization
regression measures an independently timed synthetic workload, not combat
yield. The camera drift diagnostic is an experiment, not a certification gate.

## Second-cycle diagnostic reproducibility

From the repository root (independent from production checkpoints):

```sh
node tools/stage-lab/diagnostics/proof-dependencies-regression.cjs
node tools/stage-lab/test-camera-entrances.cjs
node tools/stage-lab/diagnostics/camera-trace-integrity.cjs
node tools/stage-lab/diagnostics/camera-entry-baseline.cjs "$BASELINE_REPO" \
  > /tmp/dumshot-gen002-baseline.jsonl
node tools/stage-lab/diagnostics/camera-entry-experiment.cjs "$CANDIDATE_REPO"
```

The last two scripts are comparison tools, not production gates. The baseline
and candidate must use matching plan/settings and engine. See
`reports/team-cycle-002-generation.md` and `reports/team-cycle-002-review.json`.
The experimental entry-relocation strategy remains disabled: do not mistake
partial ingress correction for a successful whole-run repair. Proof revision
includes the experience and variety-audit source; stale proof must be replayed.

## Measured pin-safe fresh generation (cycle 4)

The optional cover-selection prior is considered for exactly one fresh
candidate only when an exact no-input geometry failure also has measured
camera drift (>=24px). It preserves the seed/profile and existing stage
settings, generates entrances only after cover, and keeps all placement,
diversity, exact idle, route and full verification gates. A rejected
alternative falls back to the original repair. It is not a universal rule
or an existing-stage repair operator. A local proof is not a region proof.

Reproduce the real local pass using
`node tools/stage-lab/diagnostics/pin-safe-policy-proof.cjs`.
For the exploratory boundary and layout diagnostics, run
`node tools/stage-lab/diagnostics/chase-boundary-audit.cjs > /tmp/dumshot-chase-boundary.jsonl`,
`node tools/stage-lab/diagnostics/pin-corridor-pilot.cjs`, and
`node tools/stage-lab/diagnostics/pin-safe-generation-pilot.cjs`.
The diagnostic scripts never modify checkpoints. See
`reports/team-cycle-004-review.json` for the compared seeds, failures,
scope and limits. Do not promote rejected engine experiments.

## Foreground local repair and exact replay reuse (cycle 7)

Use a new scratch directory for each bounded run. These commands produce
candidates and normal local proofs, not a certified region. No scheduled
execution is introduced.

```sh
node tools/stage-lab/local-stream-produce.cjs CHECKPOINT SCRATCH 4 12
node tools/stage-lab/input-recovery-pilot.cjs CHECKPOINT SCRATCH 3
node tools/stage-lab/pin-pressure-recovery-pilot.cjs CHECKPOINT SCRATCH 3
```

The first streams independent local jobs; the other two require measured
input or camera/idle failures and submit passing previews to the unchanged
production recheck. Cache transfer uses only exact complete checksummed
replays with the current revision; never import pilot proof flags. Compare
current draft fingerprints, independently verify cohort diversity and keep
growth/strict gates separate. A cold run is not equivalent to warm replay
reuse. See cycle 7 review for evidence and unresolved collision optimization.

For measured entry/blocker witnesses with pack burst enabled, an additional
foreground candidate lane preflights relocated geometry, exact idle checks
when a seed witness exists, default idle and a bounded tighter pack route:
`node tools/stage-lab/corridor-pack-recovery-pilot.cjs CHECKPOINT SCRATCH 3`.
The successful region checkpoint is now 24/24 current local, at GROWTH;
continue with the production growth and strict phases before certification.

The shadow-only row index experiment is reproducible with
`node tools/stage-lab/diagnostics/row-index-ab.cjs 1-4 both`.
No production engine changes are made by the diagnostic.

## Growth-first triage and collision acceleration (cycle 8)

The lab-only conservative obstacle row filter is now in the engine. It
never changes the narrow-phase masks or iteration order, and the live game
path still visits the original array. All 24 original drafts were screened
from scratch under the new proof revision before adoption. Compare
`diagnostics/row-index-full-state-ab.cjs` using
`ROW_INDEX_BASELINE_HTML` and `ROW_INDEX_SHADOW_HTML`; the exact pre-adoption
patch is retained in `diagnostics/row-index-engine.patch`. Old proof rows
remain isolated by revision.

Run bounded foreground proof checks and shortest-path diagnostic triage
before spending on full extended-path proofs:

```sh
node tools/stage-lab/proof-phase-produce.cjs CHECKPOINT SCRATCH 4 4 120000
node tools/stage-lab/growth-shortest-cohort.cjs CHECKPOINT EVIDENCE_DIR 3 6 6
node tools/stage-lab/growth-evidence-probe.cjs CHECKPOINT 1-5 EVIDENCE.json 6 shortest
node tools/stage-lab/growth-idle-recovery-pilot.cjs CHECKPOINT EVIDENCE.json CANDIDATE.json
```

The bounded proof runner verifies source and proof-revision identity when
resuming. Stale growth/strict jobs stop at the current slice rather than
continuing obsolete replays. The shortest-path triage never grants a growth
pass; it retains real upgraded state, witness, route, ledger and exact
predecessor errors. A passing candidate must still undergo full local,
growth, strict and curve checks. Do not promote a failed or incomplete
diagnostic, or replay prior-revision evidence as a current proof.
