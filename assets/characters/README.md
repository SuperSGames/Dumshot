# Character art

Approved art direction reference: `characters_concept.webp` (six human survivors, angular outlines, muted colors, no weapons). Original concept sheet; not a production-ready sprite atlas.

## Player v8

- `dumshot_players_v8_6x6.png`: 6 characters × 6 parts, 1536×1536 RGBA, 256px cells, transparent 2px cell borders checked. Row/column order and measured pivots: `dumshot_players_rig_v8.json`.
- Original art retained; local joint repairs and per-character anchors. Red uses approved v7 parts with v8 breathing. Head stays unscaled; body-only 10% Y breathing, head and shoulders follow. Legs swing only during movement and return to rest. All six previewed with actual sprite composition; gameplay integration and full weapon rotation checks pending. Keep previous atlases as source references.
