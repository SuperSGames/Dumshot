# Stage Lab: reuse verified stage replays
Run the unit checks: node tools/stage-lab/test-replay-cache.cjs

Set LAB_ROWS to the JSONL proof of actual saved growth paths (each row needs a policy, ledger and build) and LAB_REPLAY_CACHE to a local output directory. Then run node tools/stage-lab/compare-preview-cached.cjs path/to/index.html --all. Set DUMSHOT_ASSET_ROOT if catalog assets are not adjacent to the preview. Keep the directory between consecutive candidate builds; omit LAB_REPLAY_CACHE for an independent cold run.

The cache uses a complete initial simulated combat state, the actual catalog bytes, and engine/recipe hashes. A schema-checked candidate overlay can reuse unaffected stages only. An altered stage, kit, seed, engine, replay code, or catalog does not reuse an inapplicable result; a corrupt entry is ignored. No game files, player saves, or deployment data are written. Output keeps all pairwise judgments, and stderr reports real replays and disk hits.

Observed comparison: 174 pair judgments in each result; with only the Lab-generated 1-24 repair changed, 75 cold engine replays versus 3 real replays and 72 disk hits, and byte-identical comparison JSON to the independent cold run. This is one incremental benchmark, not the speed of an initial scan or a certification of fun.
