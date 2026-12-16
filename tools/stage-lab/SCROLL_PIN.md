# Moving-camera bottom-pin witness

Use the same 5.44 stage definition, attained save and upward drag that a tester
actually used, not a fresh character or a static screenshot. Run:

```sh
node tools/stage-lab/scroll-pin.cjs index.html . witness.json new-receipt.json
node tools/stage-lab/test-scroll-pin.cjs
```

The witness supplies `source` (HTML Git blob), `catalog` (six ordered
relative-path/SHA256 pairs), `seed`, `id`, `state`, compiled
`fingerprint`, and `tape` of `[pre-step tick, targetX, targetY]` rows.
Replay stops at the last recorded input, arena lock, game over, or first
qualified pin. Keep unattached or player-private saves outside source control.

A pin needs 60 uninterrupted bottom-edge samples with an upward command and
stopped pre-arena distance, at least 20 direction reversals, at most 12 px
total horizontal range, and at least 48 ticks using the full movement budget.
A stopped camera without that oscillation is a hold, not the same issue.
A result of 'not-observed' is not comprehensive clearance. Post-lock
workarounds use the separate late-detour witness.

On 5.44 stage 2-11 (13-1), the same attained no-buy and weapon-power routes
showed the pin at ticks 913–972: 59 left/right reversals, 3 px span, 60 full
budget ticks, and zero camera progress. Stage 2-7 under its separately
attained no-buy control tape showed a pre-lock hold but not this pin; its
post-lock detour is separate. This checks the failing behavior; it does not
change collision, award rewards, infer idle intent, or certify a layout.
