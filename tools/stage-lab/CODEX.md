# Codex에서 지역 1 이어서 제작하기

기본 제작 지도는 시드 42다. 같은 지도에서 Actions와 Codex가 동시에 후보를 제작하지 않도록 GitHub의 Stage Lab regional production 워크플로를 중지하고 기존 실행이 체크포인트를 저장한 뒤 종료됐는지 확인한다. 다른 워크플로는 그대로 둔다.

저장소 루트에서 Node 22, Git, 인증된 GitHub CLI, Bash, flock, tar를 사용한다. 먼저 최신 main의 체크포인트를 통합하고 작업할 엔진 변경을 로컬 커밋한다. 실행기는 HEAD의 파일만 사용한다.

```bash
node tools/stage-lab/test-region-batch.cjs
node tools/stage-lab/lab-repair-gate.cjs
node tools/stage-lab/adaptive-review.cjs
bash tools/stage-lab/codex-produce.sh 42 6
```

첫 인수는 지도 시드, 두 번째 인수는 이번 실행의 최대 처리 단계 수다. 워커 3개를 사용한다. 같은 커밋과 시드로 다시 실행하면 기존 결과에서 이어진다. 다른 시드는 독립 실험이며 기본 지도의 성과에 합산하지 않는다.

결과는 `.cache/codex-lab/<HEAD>/<시드>/source/tools/stage-lab/region-batches/`에 남는다. 새 커밋에서는 해당 커밋의 체크포인트로 시작한다. 변경 전후의 엔진과 지도, 감사 리비전 및 진행 기록을 비교해 필요한 결과를 보존한다. 캐시는 Git에 포함되지 않는다. 다른 머신에서 이어가려면 검토한 체크포인트를 별도로 보존해야 한다.

실행기는 원격으로 쓰지 않는다. 체크포인트 반영 전에는 원격 main과 Actions 실행 상태를 다시 확인한다. 다른 제작자가 진행한 경우 로컬 파일로 덮어쓰지 않는다. PAUSED는 이번 실행 한도에 도달한 상태이고 BLOCKED는 원인을 점검해야 하는 상태다. 지역 전체의 성장·정밀·난이도 곡선 검증을 모두 통과한 COMPLETE만 인증 결과로 취급한다.
