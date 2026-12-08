# Terrain assets — 2026-12-08 checkpoint

The lightweight 72-tile game atlas and approved brick preview are saved in Git. The full-resolution original PNG is not yet in Git (10.44 MB upload timed out).

- Source atlas: `dumshot_72_brick_variation.png`, RGBA, 3072×3456, 8 columns × 9 rows, 384×384 source cells; preserve unchanged.
- SHA-256: `365dbdcaaaf75b400fba61642a9785db46d0dfb5737a6f9e8da0844d1417eccd`.
- Latest visual reference: `dumshot_brick_scale_132_test.png` (414×680, SHA-256 `12de6dcb84ce9516b8d4965a74fcc60beb7b03b96f77e0485ffaaf782fd7f96f`).
- Comparison: `dumshot_brick_scale_132_compare.png` (840×680).
- Six tiles across a 414px combat viewport; display each at 69×69px. Horizontal mirroring only; no rotation or vertical mirroring.
- Brick pavement: red-brown and muted purplish red only; exclude gray-brown in placement. Keep varied grass accents without repeating the same top-corner tuft. Increase individual brick size by 32% (visual reference only; not baked into the atlas). Boundary cropping still needs review.
- Terrain: keep the main material dominant; arrange compatible transitions from dense to medium to sparse. Mix dirt tones irregularly with intermediate shades. Asphalt blends only into stone, using gradual stone coverage; intermittent vertical center markings.
- No game code changes or deployment in this checkpoint.

- Game atlas: `dumshot_terrain_72_runtime.png` (768×864, 96×96 source cells, 72 tiles; downscaled from the preserved original).
- Approved brick-scale preview: `dumshot_brick_scale_132_test.png` (414×680). The +32% brick enlargement is still a preview, not baked into the game atlas.
