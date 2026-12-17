# Region 1 combat choreography, v5.74

The 1-1 benchmark remains byte-identical at the stage-definition level. Region 1’s other 23 stages use authored changes to movement, directions, launch patterns, or supports. Terrain art, collision boxes, enemy totals, links, coins and rewards remain unchanged. The 482 other stages are unchanged.

| Style | Visible stages | Play decision |
| --- | --- | --- |
| Pincer | 1-2, 1-5, 1-9, 1-17, 1-22 | Move into the available gap before flankers overlap. |
| Charged rush | 1-3, 1-8, 1-16, 1-20 | Read the warning and turn sideways before the committed dash. |
| Alternating battery | 1-4, 1-14, 1-21 | Read differently timed tracking and fan guns rather than dodging one stream. |
| Local electric pulse | 1-6, 1-12, 1-15 | See the radius, step outside, or use real cover; move in while the coil recovers. |
| Heavy-led group | 1-7, 1-11, 1-13, 1-19 | Separate weaker escorts from the front instead of waiting for the whole group. |
| Spread barrage | 1-10, 1-18, 1-23 | Find gaps in a lateral fan; movement timing differs from single-shot fire. |
| Support waves | 1-24 | Keep an eye on opposite-side support arrival between boss volleys. |

Run: `node tools/stage-lab/test-region1-encounters-v574.cjs`. The test checks 24 basic active clears, 24 idle defeats, actual scheduled attacks/moves on every changed stage, and three connected purchased/persisted growth paths. These are playtest observations, not strict certification or a claim about human difficulty.
