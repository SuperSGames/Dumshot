# Fast counterplay candidate producer (v5.43 test engine)

Synthetic combat evidence, not a certification or a claim that a board is fun. No game file, existing Lab checkpoint, save, or export is modified. Use a **new** JSON output path. Display IDs are the player-facing labels on seed 50, not internal atlas node IDs.

```sh
node tools/stage-lab/test-lure-batch.cjs
node tools/stage-lab/lure-batch.cjs /tmp/lure-review.json 1-3 1-6 1-7 1-9 1-10 1-16 1-24
# A release snapshot outside the repository:
node tools/stage-lab/lure-batch.cjs /tmp/release-lure-review.json --html /path/index.html --assets /path/release 1-3 1-7
```

1. Inspect the catalog's 506 preview boards for an existing tracked aimed/fan turret. Keep authored spawn, terrain, turret, route and economy data unchanged. Never opt existing authored lure stages into the producer.
2. For each chosen eligible board, use a short actual-engine replay to measure warning timings. An opt-in window around one measured warning is the only proposed content change. A short sweep looks for a readable dodge followed by a real crowd pulse; it does not resize the map or force anyone to dodge to finish.
3. Reuse the exact resulting input points in patched and stock battles. Keep only two **distinct** input paths with a causal tell/fire/dodge/pulse, paired wins, same kills, escapes, boss appearance and coins, at most 8 HP loss and 120 extra ticks, and no new bonus under no input. One failing profile is retained in evidence; it does not certify robustness or guarantee no input cannot win. A proposed board with no evidence remains untouched.
4. Save results atomically one board at a time. The checkpoint pins HTML, all six catalog files, the native loader, tool bytes and seed; a mismatch refuses resume without rewriting the old file. A matching checkpoint reuses finished board diagnostics; pass additional display IDs to extend it. Do not run two writers against one checkpoint.

On the first 22 untouched Region 1 boards, the prototype found 11 comparison candidates, held 8, and found 3 inapplicable. It took 27.3 seconds of measured stage work (180 actual replays, some deliberately partial). The packaged CLI reuses the no-input replay once per proposal, additionally rejects identical candidate inputs as separate evidence, and was rechecked against 7 samples. None of these results publishes a board. Compare on a real phone before adopting or spacing a common mechanic out across a region. Do not mistake the catalog's static eligibility flag for a tested stage.
