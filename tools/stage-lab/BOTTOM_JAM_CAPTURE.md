# Capture a bottom-camera witness during a focused playcheck

Use this opt-in companion to [PLAYCHECK.md](PLAYCHECK.md) when an active attempt may be pinned near the viewport bottom. It runs **one** requested job against the game's real start checks. Ordinary playcheck results and checkpoints are not changed, and old summaries are not converted to witnesses.

```sh
node tools/stage-lab/bottom-jam-capture.cjs \
  --plan private/plan.json --job 1 --max-ticks 1500 \
  --base-root . --candidate-root /path/to/candidate \
  --out private/witness.json

node tools/stage-lab/bottom-jam-check.cjs \
  --base-root . --candidate-root /path/to/candidate \
  --sample private/witness.json
```

The plan has the same format as ordinary playcheck. `--job` is 1-based (default 1). Active `authored`, `route`, and `arc` inputs are supported; idle is intentionally not analyzed. The smaller of the plan's cap and `--max-ticks` wins (up to 5400). The run stops at a result, camera lock, first verified witness, or after checking four eligible clips in its cap. A save that cannot actually start stays `not-reachable`.

The recorder watches for 60 consecutive ticks of unchanged camera distance near the bottom with an actual driven drag pulling upward. It stores the pre-window player position, camera displacement, speed, all 60 effective targets and the exact final frame. The original [bottom-jam checker](BOTTOM_JAM_CHECK.md) must reproduce the same final frame and a static blocker **before** the file is created. No idle, arena-lock, interrupted, or dynamically uncertain clip is recorded as confirmed.

- `captured`: a compatible private witness was written without replacing an existing file. It contains source/definition fingerprints and replay identities but no save JSON, balance, progression, or full run.
- `no-verified-witness`: no verified matching clip was captured in the limited sample. It is not a pass or evidence of universal playability.
- `--candidate-root` is optional; if absent the witness compares to its own source as a control. Pair a compiled candidate JSON with `--candidate-definition` both when capturing and when checking. The capture step does not claim the candidate escaped; use the checker for that.
- Keep the source checkout and its loaded assets matching the observed hash. If an engine or stage changed, use a new run instead of copying old evidence. No stage access, save writes, settlement, publishing or certification.
- Local controls and window regression: `node tools/stage-lab/test-bottom-jam-capture.cjs`.
