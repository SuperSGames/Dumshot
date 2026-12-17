# Region 1 playtest balance pass (v5.72)
Scope: region 1's visible stages 1-1 through 1-24; map seed 50, baseline v5.71. The benchmark stage 1-1 is unchanged (90d7e6b4). The other 23 keep their existing enemies-per-stage totals, map links, terrain, and rewards. No v5.72 changes to stages outside Region 1.

- The lighter and faster units stay clearable in short bursts. Select bulky walkers have 158–182 HP and the bigger existing sprite; no blanket HP multiplier. Only some light walkers are lowered to 23–29 HP. Selected clowns use visible single aimed shots; a front lookout replaces one 1-2 walker. Existing windows and props are preserved. The turret damage adjustment is restricted to one selected cannon on qualifying layouts, with some layouts deliberately left alone.
- 1-15: clearer clown windup and less punishing damage in the narrow corridor. 1-21: compensate the overlap between the ranged enemies and the mid-wave heavy. 1-23: late walker enters from the front rather than remaining stuck in the lower-right corner. 1-24: alternate a readable split and aimed volley, modest recover-time movement, reserve escorts, clearly separated boss phase.
- Base equipment on owned hands: active route clears 24/24; same base loadout without input loses 24/24. This is a playtest check and does not certify other equipment combinations, player skill levels, or animation quality.
- Progression: actual payout, power upgrade, pistol purchase, and saved-state round trip tested on three connected branches. 1-1 still opens 1-2, 1-3, 1-5 and 1-8; tested one branch that opens Region 2 and another that reaches the region boss.
- Browser smoke: real touch entry and battle playback on mobile-sized viewports, including 1-2, 1-15, 1-23 and 1-24. The scripted input replays are distinct from human playtesting.

Run from the repository root:

```sh
node tools/stage-lab/test-region1-playtest-v572.cjs
# Optional: supply a baseline index to check changes outside the intended cohort.
node tools/stage-lab/test-region1-playtest-v572.cjs . /path/to/v5.71-index.html
```
