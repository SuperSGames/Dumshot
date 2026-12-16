# 하단 끼임 빠른 재확인
이 실험은 이미 잡은 하단 카메라 끼임 하나가 수정판에서도 재현되는지 봅니다. 해당 60틱의 드래그와 기존 게임의 이동·스크롤·마스크만 사용합니다. 전체 스테이지 승패, 밸런스, 엄격 검증은 따로 봅니다.

```sh
node tools/stage-lab/bottom-jam-check.cjs --describe 15-0 --candidate-root path/to/checkout
node tools/stage-lab/bottom-jam-check.cjs --base-root path/to/before --candidate-root path/to/after --sample path/to/private-witness.json
```

- 해시가 일치하는 신뢰된 게임 체크아웃만 입력합니다. 원판과 수정판 모두 게임 HTML과 506판 데이터가 필요합니다. 후보 컴파일 정의만 따로 넣을 때는 `--candidate-definition`도 지정합니다.
- 증인 JSON은 스키마 1: `node`, `baseline`/ `candidate`은 양쪽 `--describe` 출력, `start`에는 tick/x/y/distance/slideSide/speed, `knownEnd`에는 같은 플레이어 상태에서 speed 없이 실제 종료 위치, `targets`에는 관측한 60개 [x,y]. 파일에 게임 저장 원문을 넣지 않습니다.
- `escape`: 같은 드래그에서 스크롤이 12px 이상 전진하고 12틱 이상 연속 진행했습니다. `fail`: 정적 장애물로 60틱 동안 이전처럼 멈췄습니다. `indeterminate`: 원판 증인이 다르거나, 근처 동적 장애물 또는 카메라 가둠 등으로 이 빠른 검사만으로는 알 수 없습니다.
- 고정 좌표를 전판에 뿌린 결과로 탈락시키지 않습니다. 실제 전투에서 그 위치에 도달하는 조건은 별개입니다.
