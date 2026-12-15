# Cycle 021 — 500-stage autonomous production wave
- New foreground generator, combat repair queue, restartable per-stage checkpoints, compressed archive/restore and handoff to existing actual acquisition/strict regional verifier. No LLM invocation from these programs. This does not measure chat/model token consumption.
- First wave seed 50, regions 1–18, 506 unique map nodes. Keep the final region intact rather than cutting its graph at 500. The next wave starts at region 19. Actual final run: 506/506 initial drafts passed static compile, background, density, spawn and required-composition checks in **21.231 seconds**, 7 workers, 506 attempts, no exact/mirrored signature duplicates. These are NOT cleared or certified stages; static signatures do not guarantee human-perceived variety.
- Actual first 24 representative-development combat screens across regions: 2 passed, 22 failed (42.383s). Automated repair of 12 failures: 2 total passes remained, 22 failures (33.554s). Cause counts after repair: 6 stuck, 4 overlap, 11 kill/HP margin, 1 idle survived. This is insufficient; do not publish. Synthetic starting build levels are deliberately labeled and cannot certify growth. Existing strict gate is unchanged.
- Earlier real local-screen attempt on first 42 candidates: 24 battle failures, 18 blocked by missing certified predecessor. No final local pass. Classify missing predecessor as WAIT_GROWTH instead of ordinary repair. Do not make all later-region drafts depend on completing 1-4 even for development combat; use representative screening first, then actual progression proof for approval.
- Targeted cause-based repair uses existing measured witness operators, structural recheck, and fallback to bounded settings repair. Failed stages remain separate; new stages continue screening. Program saves every completed result automatically. Round limits/budget are explicit. In-flight combat may exceed the dispatch deadline; no background promise.
- Real archive contains all 506 drafts and 24 development battle records (676213 bytes); verified extract/restore equality. Tests: real static/duplicate/repair, 506 map count, archive restore identity, synthetic scope, inter-region queue. Handoff test creates 24-stage region 1 recheck, zero proof; prior regions must be actual current certified checkpoints with same map/policy.
- **No live deployment, no game/default policy modifications, no claim of 506 completed stages.** Next bottleneck is automated combat quality, particularly dynamic entry jams, not generating 500 files. Use batch failure counts and reusable measured corrections rather than AI intervention per stage.

Run autonomous production (foreground):
```sh
node tools/stage-lab/mass-factory.cjs run /path/to/batch-001 500 7 15 50 1
```
Resume the same directory with the same settings; 15 is a dispatch budget in minutes. Program runs a finite number of waves per invocation. To resume the saved real wave:
```sh
node tools/stage-lab/mass-factory.cjs restore tools/stage-lab/reports/team-cycle-021-batch-001.json.gz /path/to/batch-001
node tools/stage-lab/mass-factory.cjs run /path/to/batch-001 500 7 15 50 1
```
For a real regional proof import (not publish):
```sh
node tools/stage-lab/mass-factory.cjs handoff /path/to/batch-001 1 /path/to/region-1-seed-50.json
```
Use existing regional verifier for growth, strict and curve phases. Subsequent regions require current certified predecessor files as additional arguments.
