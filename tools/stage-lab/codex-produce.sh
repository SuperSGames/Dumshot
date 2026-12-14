#!/usr/bin/env bash
# Run the committed Lab in a private checkpoint directory. Never publish from here.
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"
seed=${1:-42}
steps=${2:-6}
[[ $seed =~ ^(0|[1-9][0-9]{0,9})$ && $seed -le 2147483647 && $steps =~ ^[1-9][0-9]{0,5}$ ]] || exit 2
NODE22=${NODE22:-/workspace/.dumshot-tools/node_modules/node/bin/node}
[[ -x $NODE22 ]] || NODE22=$(command -v node)
[[ $($NODE22 -p 'process.versions.node.split(".")[0]') == 22 ]] || { echo 'Use Node 22' >&2; exit 1; }
rev=$(git rev-parse HEAD)
base=".cache/codex-lab/$rev/$seed"
mkdir -p "$base"
exec 9>".cache/codex-lab/$seed.lock"
flock -n 9 || { echo "Seed $seed already running" >&2; exit 1; }
if [[ $seed == 42 ]]; then
  repo=repos/SuperSGames/Dumshot
  workflow=$repo/actions/workflows/stage-lab-production.yml
  [[ $(gh api "$workflow" --jq .state) == disabled_manually ]] || { echo 'Pause Actions production first' >&2; exit 1; }
  for status in in_progress queued pending waiting requested; do
    count=$(gh api "$workflow/runs?status=$status&per_page=1" --jq .total_count)
    [[ $count == 0 ]] || { echo "Actions production $status" >&2; exit 1; }
  done
  git fetch origin main
  git merge-base --is-ancestor FETCH_HEAD "$rev" || { echo 'Integrate latest main checkpoint first' >&2; exit 1; }
fi
if [[ ! -d $base/source ]]; then
  tmp=$(mktemp -d "$base/init.XXXXXXXX")
  git archive "$rev" tools data index.html | tar -x -C "$tmp"
  mv "$tmp" "$base/source"
fi
export LAB_COMMIT="$rev" LAB_LIVE_PATH="$PWD/.cache/codex-lab/$seed.json"
cd "$base/source"
echo "Lab output: $PWD/tools/stage-lab/region-batches"
"$NODE22" tools/stage-lab/produce.cjs --from 1 --to 1 --seed "$seed" --workers 3 --maxSteps "$steps"
