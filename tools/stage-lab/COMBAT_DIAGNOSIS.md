# Stage Lab: explain a failed combat gate
The cross-region verifier reports failure evidence per real earned growth policy. It differentiates HP depletion, escaped targets, unfinished waves, a living boss, and absent terminal results. Reports include endpoint HP/minimum HP, escaping/unspawned/alive counts, the largest observed net-HP-loss frames and coordinates, and the number of sampled movement destinations obstructed. Net HP deltas do not attribute damage or establish that the movement route was blocked continuously.

The movement-only gate labels any clear without input as requiring an encounter change. Editing a player-input route cannot fix an idle victory. An unproved idle outcome likewise does not qualify for active path search. No recorded failure is secretly converted to a passing stage.

On the pinned private 5.96 preview, the two actual earned paths both reached 2-1. The save-only player with 435 coins died with input at tick 2730 (5 unspawned, 17 alive, no escape). The skill-and-weapon purchase path with 222 coins won with input **and** without input; idle finished with 41% HP. The CLI exited 1 with TARGET_GATE_FAILED. No candidate selected, game source unchanged, and no claim about the user's live test build.

Run: node --test tools/stage-lab/test-combat-diagnose.cjs.

Use --movement-witnesses optionally to generate and replay up to eight changes to the input route when all mandatory idle losses are already proven. These are recorded as non-installable witness diagnostics even if all recorded growth policies win under the new input. Keep gameplay data and the original target gate unchanged. Unit tests include bounded path generation and a CLI test double covering simulation replay and the idle veto. The 2-1 result is an idle-veto example, not an in-game successful movement proof.
