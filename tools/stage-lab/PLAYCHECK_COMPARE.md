# Compare a private candidate with the live stage
Use the same focused playcheck plan and saved builds on both sides. This command does not publish, edit the current stage, enable a locked stage, settle rewards, or certify either side.

```sh
node tools/stage-lab/playcheck-compare.cjs PLAN.json CANDIDATE.json LIVE-CHECKPOINT.json CANDIDATE-CHECKPOINT.json 0 2
```

Use the ordinary `playcheck.cjs` plan format. Every job in the plan must target the same displayed stage. The two numbers are independent caps on new live / candidate jobs (0–10 each, default 2/2). Use `0` on the live side to read an existing checkpoint without rerunning it. Both inputs must have exactly the original jobs, saved data, input limits and current game revision. Candidate-only work can proceed and be saved even if the live side isn't finished; no comparison is printed until both complete the same job.

A candidate JSON has this shape:

```json
{
  "schema": 1,
  "stage": "2-3",
  "id": "15-0",
  "beforeSha256": "<SHA-256 of JSON.stringify(current catalog definition)>",
  "candidateSha256": "<SHA-256 of JSON.stringify(candidate definition)>",
  "definition": { "...": "compiled candidate definition" }
}
```

Get the current definition from the checked-in published catalog row `[id, fingerprint, definition]`, and the candidate definition from the Lab compiler. Shape/eligibility checks here do not substitute for design validation. This comparison supports only already published external catalog stages (Region 2 onward). Only `spawns`, `obstacles`, and `turrets` can differ; stage number, boss objective count, difficulty tier, duration, policies, authored input, rules, and rewards stay fixed. The full SHA-256s above are distinct from displayed short fingerprints. For either definition object in Node: `require("node:crypto").createHash("sha256").update(JSON.stringify(definition)).digest("hex")`.

- Both battles use the real game's launch checks. Original saves are read once and used unchanged; a stage that isn't playable is still `not-reachable` rather than unlocked by this tool.
- Both sides use the same fixed inputs for `route`, `authored`, and `idle`. With `arc`, both use the same adaptive policy; actual coordinates may differ as they respond to changed combat. The output makes this distinction.
- `delta` is candidate minus live in the same units, including actual end/limit time, HP, kills and observed jam samples. `bounded-open` is an unfinished sample; it is not a clear or a death. No numeric delta is reported if either side couldn't start.
- Candidate and live checkpoints are separate. The live side uses the unmodified native runner, so a live checkpoint created by `playcheck.cjs` remains usable. The candidate side runs in a private temporary copy where just the selected definition is replaced; it has its own fingerprint including the exact candidate file. When switching candidates, keep the compatible live checkpoint and choose a fresh candidate checkpoint. Never reuse a checkpoint against changed engine, input, stage data, or save.
- Keep candidate files, plans, private saves and checkpoints out of version control. Use the same lock-recovery precautions as [PLAYCHECK.md](PLAYCHECK.md). Local regression: `node tools/stage-lab/test-playcheck-compare.cjs`.
