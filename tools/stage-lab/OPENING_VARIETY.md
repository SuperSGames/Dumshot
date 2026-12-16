# Opening variety probe (v5.44; not a win or fun certification)

    node tools/stage-lab/test-opening-variety.cjs
    node tools/stage-lab/opening-variety.cjs /tmp/openings.json 1 2
    node tools/stage-lab/opening-variety.cjs /tmp/openings.json --html EXACT_V544.html --assets CATALOG_ROOT 1 2

The opening is exactly the first 600 engine ticks, or earlier death/end. Replay takes the authored route and the same mirrored two practice movements on every board. The measurements include actual visible arrivals by nearest screen edge, nearby enemies, native projectile launches and contacts, actual barrel kills, and terminal HP. Ambient bullets, health, geometry, and progression are not changed. Inputs are intentionally simple and deterministic; failure is diagnostic, not player-skill or weapon-growth certification.

Neighbor pairs are flagged only when all three traces finish that window and have close signature buckets, identical direction/feature flags. An apparent overlap can still play differently later. Lack of a flag says nothing about uniqueness. The HTML pin is the exact published v5.44 before later modifications. Six catalog hash pins, loader, algorithm and seed protect resume; completed boards are saved atomically, mismatches refuse reuse, and no replay data are pushed into the game.

On the original test release, Region 1's 24 and Region 2's 28 boards took 156 partial replays in about 13 seconds in one local run. Three neighbor pairs were flagged: 1-6/1-7, 2-18/2-19, 2-22/2-23. On 17 of 24 Region 1 openings, three simulated inputs all ended the shortened window without losing HP. This is not a reason to make introductory boards harder. It helps pick which rhythm or movement choices to work on next.
