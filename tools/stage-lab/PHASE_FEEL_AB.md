# Stage Lab 빠른 재미 진단

이 도구는 저장/체크포인트/게임/CI를 읽기 전용으로 두고 전환·타격·발사 근거를 확인한다. 재미 점수, 난이도 승인, 엄격 검사, 최종 인증이 아니다. KO나 제한시간도 계측 완료에는 들어가지만 통과는 아니다.

## 원본 판본 A/B

    node tools/stage-lab/phase-feel-ab.cjs OLD_HTML NEW_HTML --assets CATALOG_ROOT --verify --json

공개 1-1 계약은 seed 50·양쪽 같은 고정 목표좌표 추적이다. 각 원본 HTML·외부 카탈로그·입력·스테이지 지문을 명시하고 나머지 스테이지와 공용 경제가 그대로인지 검사한다. --fixed-side는 동일 틱에 옆으로 이동하는 두 번째 고정 좌표 추적이다. --verify는 원래 코어를 같은 입력으로 다시 돌려 최종·120틱 간격 상태와 적탄 trace 해시가 관찰 켠 쪽과 같은지 검사한다. 평소 생략 가능하다. 코어 구조가 바뀌면 알아볼 수 있도록 실패한다.

## 기존 Lab 대표 다섯 유형

    node tools/stage-lab/phase-feel-ab.cjs --packs PACK_DIR --bridge EXACT_LAB/tools/stage-lab/game-bridge.cjs --verify --json

horde/formation/blast/barrage/boss JSON을 읽는다. 해당 Lab의 원래 resolve가 팩·엔진·장비·정의 지문을 검증하고 원래 buildRuntime/공용 스텝으로 진행한다. 다른 버전의 특수 수치로 마스킹하지 않는다. --verify는 계측이 없던 기존 런타임과 프로필 자료까지 동일한지 확인한다. 공통 함수 measureReplay를 독립 확정 Lab 리플레이에도 사용할 수 있다.

## 신호 구분

- **전환:** 등록된 1-1 보스 전환의 코드 안쪽에서 양쪽을 읽는다. 전체/화면 속 물체, 살아 있는 포탑/시간·뷰포트 조건을 만족하는 포탑, 남은 탄을 따로 기록. 다른 종류의 전환은 해당 여부를 구분하고 지원하지 않는 전환을 ‘문제 없음’으로 바꾸지 않는다.
- **파괴와 탄 수명:** 술통/포탑 실제 피해 코드와 전환 삭제를 분리한다. 적탄 ID는 피격, 벽 차단, 수명 만료, 화면 이탈, 단계 삭제, 전투 종료 시 생존, 미분류에 서로 배타적으로 대응한다. Lab 특수 오브젝트의 폭발은 원래 프로필 이벤트로 읽어 네이티브 술통과 중복 세지 않는다.
- **탄막과 회피:** 실제 발사 틱·발수·각도·적중을 읽는다. 1-1에서 네이티브 경고선이 있을 때만 벽과 발사 전 이동 시간을 고려한 한 가로선에서 후보 좌표를 샘플링한다. 이후 이동·방향변화·가속에 대한 보장이 아니므로 실제 피격과 구분한다.
- **피격과 처치:** 살아남은 적 타격, 실제 처치, 비치명 피격 효과, 유형별 죽음/폭발 효과를 별도로 기록한다. 생성된 피해 숫자와 렌더 여부도 다르다. 추천 시점은 피격·처치·술통·전환 직전/직후·경고·발사 각각이며, 틱은 60Hz 원본 기준이다.
- **5유형 공통:** 근접 적/적탄 압력 피크, 실제 발사·결과, 비치명 효과와 처치를 같은 기준으로 읽고 편대/오브제/탄막/보스 원래 신호를 덧붙인다. 자동 샘플 수치는 다음 사람 플레이를 어디서 볼지 결정하는 데 쓴다.

기본 테스트: node --test tools/stage-lab/test-phase-feel-ab.cjs. 실제 판본·팩 테스트는 DUMSHOT_FEEL_FIXTURES=path/to/fixture.json 환경 변수로 files(2경로), assets(경로 배열), packs, bridge를 전달한다. 외부 판본이나 승인 데이터를 리포지토리에 저장할 필요는 없다.

## 5.43 예약선·회피 창·후속 연쇄 (1-1과 1-2 별도)

먼저 5.43을 원래 웹의 홈/지도/전투 UI로 열어 입력이 실제 채택된 트레이스를 기록한다. 캡처 명령은 Playwright와 Chromium이 있을 때만 필요하며, 아래 빠른 비교는 Node만 필요하다. `--assets`는 실제 HTML에 연결된 카탈로그·그림 파일 루트(여러 개 가능). 저장은 새 테스트 브라우저 문맥의 seed 50 초기 장비만 쓴다. 정식 사용자 저장은 가져오지 않는다.

    node tools/stage-lab/capture-native-lure.cjs --html EXACT_V543.html --assets CATALOG_ROOT --plan TOUCH_PLAN.json --out NEW_RECEIPT.json [--chrome CHROMIUM] [--shots NEW_SCREENSHOT_DIR]

`TOUCH_PLAN.json` 형식: `{"captureIdle":true,"cases":[{"stage":"1-1","width":414,"height":896,"targets":[[0,207,460],[45,249,270]],"observeTicks":[174],"expectedPulses":2}]}`. `targets`는 캔버스 414×680의 목표 좌표를 시뮬레이션 틱마다 실제 터치 이벤트로 보내는 **재현 계획**이다. 이 짧은 예시는 구조만 설명하며 두 번 연쇄를 검증할 입력 경로는 전체 계획을 사용한다. 320×568도 같은 좌표계. `observeTicks`는 캔버스가 실제 점선 렌더를 호출한 틱과 화면 PNG(`--shots`가 지정된 경우)를 기록하기 위한 정지점. 입력 경로와 창은 특정 장면을 반복 확인하는 실험이며 인간의 즉흥 반응 측정은 아니다. `expectedPulses`는 필요 시 넣는 별도 시험 기대값이다. `captureIdle:true`는 1-1/1-2 화면 진입 이후 전투 터치를 전혀 하지 않는 대조를 둘 다 수집한다.

    node tools/stage-lab/phase-feel-lure.cjs V542.html V543.html --assets CATALOG_ROOT --native NATIVE_RECEIPT.json --verify --json

비교는 입력 좌표, 엔진 HTML/카탈로그 및 판 지문을 고정하고, 1-1/1-2만 허용한 결과를 판별로 분리한다. 나머지 자료·공용 경제 변경, 잘못된 증표 또는 계측으로 원래 전투가 달라지면 실패한다. `--verify`는 관측 켜기/끄기의 120틱 및 최종 엔진 상태 해시를 비교한다.

- 예약선은 실제 동일 포탑/발사 틱/각도·발사점의 탄 ID에 1대1로 연결한다. 벽에 가린 방향, 근처의 다른 포탑, 수명이 아직 끝나지 않은 탄을 ‘잘 피했다’로 세지 않는다.
- 화면에서 수락된 목표 이동, 실제 회피 창, 같은 탄의 피격 여부, 실제 연쇄 피해·새 처치 및 시각 결과를 각각 기록한다. 조합된 신호도 해당 포탄에 한정된다. 다른 적 피격 여부나 무조건 사람이 경고를 봤다는 뜻은 아니다.
- 완전 무입력은 목표 좌표를 한 번도 쓰지 않는다. 무입력 승리 자체는 정상 결과로 출력한다. 해당 조건에서 신규 연쇄 이벤트가 실제 생기면 경고하되, 일반 술통/기존 자동 폭발 이펙트를 새 연쇄로 세지 않는다. 새 라인은 게임 코어의 승패/보상/엄격 검증을 바꾸지 않는다.

빠른 단위 테스트: `node --test tools/stage-lab/test-phase-feel-lure.cjs`. 실제 판본/기기 4경로 확인은 위 캡처와 비교 명령, 이미 검증된 증표에 대한 통합 테스트는 `DUMSHOT_LURE_FIXTURES=... node --test tools/stage-lab/test-phase-feel-lure.cjs`로 `files`, `assets`, `native` 경로를 받는다.
