# Opening variety probe (v5.44; not a win or fun certification)

    node tools/stage-lab/test-opening-variety.cjs
    node tools/stage-lab/test-opening-timeline.cjs
    node tools/stage-lab/opening-variety.cjs /tmp/openings.json 1 2
    node tools/stage-lab/opening-variety.cjs /tmp/openings.json --html EXACT_V544.html --assets CATALOG_ROOT 1 2

The opening is exactly the first 600 engine ticks, or earlier death/end. Replay takes the authored route and the same mirrored two practice movements on every board. The measurements include actual visible arrivals by nearest screen edge, nearby enemies, native projectile launches and contacts, actual barrel kills, and terminal HP. Ambient bullets, health, geometry, and progression are not changed. Inputs are intentionally simple and deterministic; failure is diagnostic, not player-skill or weapon-growth certification.

Neighbor pairs first require close ten-second totals across all three traces. Among those, the report separates a pair only if the same difference appears on both identical practice routes. Six 100-tick cells record first visible arrivals by direction, time with at least two nearby enemies, actual launches, and credited blast kills. Entry timing is normalized to shared enemy volume so a handful of extra enemies is not treated as a rhythm change. 'Pairs' are candidates for review, not duplicates; 'separated' pairs have a specific counterexample to the coarse similarity. Neither certifies the player's experience or the rest of a stage.

The HTML pin is exact v5.44. Six catalog hashes, loader, both analysis source hashes, and seed protect resumable per-stage atomic writes. This adds a recording dimension, so use a new output path instead of reusing a totals-only checkpoint. Repeating a matching completed run starts zero replays.

In Regions 1–2 the new probe left 1-6/1-7 and 2-22/2-23 in the review queue while keeping 2-18/2-19 separate. On the right-hand practice path, two or more enemies were nearby for 308 ticks in 2-18 and zero in 2-19; on the left path the direction was reversed (zero vs 102). Old aggregate metrics matched exactly on 52 boards. No gameplay, difficulty, rewards or test site files are changed.
