# Late arena blockage replay (v5.44)
This is a short comparison for an observed run after scrolling has already stopped, not a level certification. It leaves the normal combat loop, obstacles, drops, player stats and saved progression unchanged. Use it before removing cover: continued drag blocked in one direction need not imply the stage is impossible.

    node tools/stage-lab/test-late-detour.cjs
    node tools/stage-lab/late-detour.cjs EXACT_HTML ASSET_ROOT PRIVATE_WITNESS.json NEW_RECEIPT.json

Use an attained stage save and an exact v5.44 observation. Input fields: source (Git blob), catalog (the six path/SHA-256 pairs), fingerprint (compiled definition), id (internal node), seed, state (saved progression, never publish), split (first tick branching from the same prior replay), exit (detour sample tick), end (hard stop), start (observed position/tick/camera/HP/kill subset), and prefix/direct/detour arrays of [tick,x,y]. Get camera/position/accepted touch targets from a captured replay. HUD, account details, and save contents are not printed. Input stays untouched and an existing output is refused. Record suffix control timings rather than editing the starting position.

A label of detour requires the same checkpoint, locked distance, direct drag that asks to go farther up while the player stays at the bottom, and the actual paired escape moving laterally and back up alive. Unresolved does not prove hard lock. Win and state are reported separately. If the source or observed prefix differs, do not merge an old result.

Example: stage 2-7 under the exact public v5.44, two attained growth snapshots. The direct path stays bottom with 134/138 kills; a short leftward drag then rise clears 138/138 and earns 140 combat coins in both. An unfixed recorded fast approach can still lose. Five attempts at moving the implicated sandbag failed to preserve both paths; no layout change accepted.
