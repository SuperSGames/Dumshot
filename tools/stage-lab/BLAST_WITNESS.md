# Representative blast witness (opt-in; not difficulty or certification)

    node tools/stage-lab/representative-blast-witness.cjs PACK_DIR EXACT_GAME_BRIDGE OUTPUT_JSON
    node --test tools/stage-lab/test-blast-witness.cjs

PACK_DIR contains report.json and the five original exported packs (horde,
formation, blast, barrage, boss). EXACT_GAME_BRIDGE must be the game-bridge.cjs
matching those packs' source revision, not the newest installed bridge by
default. It resolves pack, digest, source, compiled definition and build before
replay. The tool compares the previously recorded best input against itself
with and without read-only hooks. Current proof is for the 5.39 Lab research packs
only, not for public 5.44, a public save, every input or an approval.

The earlier native profile counters are reused for formation, barrage and boss.
A cause-scoped record joins each barrel/profile ignition to the central FX id and
direct enemy HP changes. The two implementations are kept separate. Overkill
above remaining HP is not read as additional damage. Incidental direct bullets,
other death pops, other objects on the same tick, and a second offscreen or
transparent FX are not proof of blast damage. Node JSON has painted:null because
headless engine replay emits an FX object but cannot show it. An optional
instrument(...,{render:true}) caller can use a real generated preview's exact
renderer: it only inspects the central FX's real image-ready paint branch,
alpha and canvas bounds, without adding a separate animation.
