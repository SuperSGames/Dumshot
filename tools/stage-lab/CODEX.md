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

## 진행 기록과 재현

게임용 정적 서버의 `/region-status.html`에서 로컬 시드 42의 작업별 진행과 마지막 체크포인트를 확인한다. 다른 지도는 쿼리 `?seed=43`처럼 지정한다. 15초 간격으로 작업자가 상태를 갱신하며 45초 이상 갱신이 없으면 실행 여부를 추가 확인한다. 기존 5판 현황판과 별개다.

- `node tools/stage-lab/diagnostics/worker-speed.cjs`로 1~4개 워커의 같은 12회 전투 처리량과 결과 일치를 확인한다.
- `node tools/stage-lab/diagnostics/region-replay.cjs tools/stage-lab/region-batches/region-1-seed-42.json 3`은 기초 진단이다. 마지막에 `full`을 붙이면 두 성장 상태와 여러 시드에서 실제 무입력, 중앙 고정, 지정 경로를 실행한다. 진단 결과로 인증을 대체하지 않는다.
- `node tools/stage-lab/test-pressure-reach.cjs`는 짧은 탄막 사거리로 발생한 무조작 생존 사례를 재현하고 변경한 후보로 반복 시험한다.

2026-12-13 add911a의 후보 24개로 v5.28과 v5.29를 비교했다. 워커 2개와 시드 42에서 72회 결과와 184,069틱이 일치했다. 병행 작업이 있는 환경에서 각각 187.31초와 97.00초가 걸렸다. 별도 실험으로 같은 45,429틱에서 워커 1~4개의 초당 틱은 3,639 / 5,922 / 6,647 / 6,623이었다. 이 측정치는 현재 작업의 실시간 속도를 의미하지 않는다.
