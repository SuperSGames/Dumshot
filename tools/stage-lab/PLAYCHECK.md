# Focused Stage Lab playcheck

Use this quick, resumable check for a few stages on the game's actual saved build. It uses the current game's `C.start` and normal combat; it doesn't unlock levels, alter saved coins/equipment, run strict checks, or certify a stage. The CLI treats supplied saves as inputs; only the caller can attest how a save was earned.

```sh
node tools/stage-lab/playcheck.cjs path/to/plan.json path/to/checkpoint.json 1
node tools/stage-lab/playcheck.cjs path/to/plan.json path/to/checkpoint.json 4
```

Relative save paths are relative to the plan. Use a private or ignored directory for plans, saves and checkpoints. The checkpoint directory must already exist. Example plan:

```json
{
  "schema": 1,
  "saves": {"bank": "earned-save.json"},
  "jobs": [
    {"stage": "2-1", "save": "bank", "input": "arc", "maxTicks": 3600},
    {"stage": "2-1", "save": "bank", "input": "idle", "maxTicks": 3600}
  ]
}
```

- Save file: raw game JSON or a handoff object with `state`. The map seed, purchases and prior clears come from the save. A stage that the game won't start (including a pending shop that blocks start) reports `not-reachable`. Don't edit the save to make a stage appear open.
- `authored`: the stage's current designed drag inputs. `idle`: no input. `arc`: the existing Lab's small observed-threat movement sampler, not a human playtest. `route`: supply ordered `"route":[[0,207,460],[120,249,355],…]` with your own tick/x/y points. This starts at tick zero, as a real game drag does.
- One tick is 1/60 second. A trial stops at its first result or its tick cap (1–5400), and `bounded-open` means it did not finish. This is **not** a clear or a no-input failure. Reports include remaining HP, kills, and brief stall/damage evidence. No rewards are settled or persisted.
- The optional final argument is the cap on **new jobs** (default 4, range 0–30). The same plan can be resumed with a different cap. Existing results do not count against it. Summary fields distinguish `reused`, `ran`, `simulated`, and `remaining`; inaccessible jobs are recorded but not simulated.
- A complete row is saved with a checksum after each job via a flushed temp file and an atomic rename. The checkpoint includes no save body, routes or paths. Base game HTML/engine, loaded catalog assets, controller, exact compiled definition, stage node, ordered job list, save bytes, route and tick cap must all match to reuse results. A legacy scratch journal is not automatically trusted or imported. Pick a **new checkpoint** for different inputs. If an unclean exit leaves a `.lock` file, verify no writer is still running before removing that lock; leave the checkpoint itself in place. A job interrupted before its atomic save may need rerunning once.
- Reproducible test fixture: `node tools/stage-lab/test-playcheck.cjs`. It tests the real CLI with a generated save and never touches user files.
