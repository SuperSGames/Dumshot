# Stage authoring and verification

- Draft: node tools/design-stage.cjs 2-2 crossfire data/draft-2-2.json
- Patterns: crossfire, corridor, ambush, mixed. Deterministic candidate data, not published stages.
- Check draft: node tools/verify-stages.cjs --draft data/draft-2-2.json
- Check published stages: node tools/verify-stages.cjs
- Add --strict to reject idle-clearable or single-solution-search stages.
- Baseline: starter dual Lv1 pistols, no purchased skills. Upgrade affordability is not implemented.
- The search tests static positions, sweeping routes and reactive avoidance. Saves exact ordinary waypoint inputs, replays with three seeds, and checks two timing/position perturbations. Requires all enemies killed, no escapes, no player/enemy obstacle overlap and at least 25 HP. Does not prove every possible route works.
- New drafts require review and certification before publishing. Add definition and verified fingerprint to index.html only after review. Changed stage definitions fail the runtime entry gate. Fingerprints guard accidental edits, not malicious changes or engine edits. Re-run verification after engine changes.
- The three pilot spawn coordinates were adjusted to fix invalid obstacle overlaps. Pilot idle-clear warnings are retained, not a final difficulty approval. Browser/device testing and human playtesting remain necessary.
