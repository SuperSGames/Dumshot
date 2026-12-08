# DUMSHOT LAB

게임 본체와 독립된 로컬 스테이지 제작/검증 도구. 현재 게임 본체 v0.3.9. 아래 과거 버전 기록의 제약은 최신 절의 내용을 우선한다.

## 실행

저장소 전체를 PC에 내려받고 Node.js 20 이상 환경에서 저장소 루트에서 실행:

```bat
node tools/stage-lab/server.cjs
````

브라우저에서 http://127.0.0.1:8787/ 열기. Windows에서는 tools/stage-lab/start-windows.cmd 실행 가능. 외부 패키지 설치 불필요. 개발 전용 로컬 서버.

## 작업 순서

1. 설정으로 고정 초안 생성.
2. 타임라인·웨이브·장애물·포탑·경로·지형 편집.
3. 고정 출현 좌표 확인 및 실제 엔진 검증.
4. 실패 이유에 따라 재설계 탐색(최대 8후보).
5. 정답/대체 경로 재생 및 리포트 확인.
6. 초안·검증 JSON 내보내기 또는 새 리비전 저장. 출시 데이터 자동 변경 금지.

## 제한

- 기본 추적 및 기본 공격만 실제 엔진 지원. 포탑·특수 이동·탄막은 설계 필드이고 인증 차단. 편대 이름은 출현 대형과 시간차를 뜻하며 이동 대형 유지와 구분한다.
- 기본 양손 Lv1 권총·스킬 없음만 인증 지원. 장비 경제 미구현.
- 게임 엔진 60Hz, 리플레이 표시 샘플 10Hz. 몬스터·탄환은 진단 표시.
- 기본 품질 기준: 무조작 실패, 단순 표본 경로 성공률 35% 이하, 체력 25 이상, 반복 및 오차 시험 통과.
- 중복은 로컬 저장 초안의 정규화 서명 일치 및 좌우 반전 비교. 전체 정식 판 및 근접 유사도는 미지원.
- 재설계는 압력 변경과 새 후보 생성 방식. 특정 실패 구간의 국소 역설계는 미지원.
- 실제 브라우저·모바일 성능·사람의 재미는 아직 검증하지 않음.

상세 명세 STAGE_DESIGN_SPEC.md. examples/qualified-2-2.json, qualified-2-2-report.json, qualified-2-2-compiled.json은 자동 기준 통과 초안이다. 정식 판 아님.

## Route-first revision (v0.3.6)
The intended route is chosen before encounter placement and remains fixed across retry candidates. The verifier accepts only that authored route as the primary answer; alternate successes cannot rescue a failed primary. No idle clears, including depth 1. The probability slider measures independent completion of authored movement decisions, not the literal percentage of incoming bullets dodged. Missing a decision retains the previous target. 0% and 100% are deterministic; up to 8 actions enumerate all subsets, more use 100 deterministic Monte Carlo trials per level. Optional target probability is an acceptance constraint, never an artificial output adjustment. Current prototype pressures rear interception before escape; new turret and bullet-dodge logic remains unimplemented. Old examples and historical reports are not current certifications.

## v0.3.7 projectile audit

Gun/dual/fortified stationary invulnerable turrets: aimed, fan, radial, cross, spiral, sweep. Other turret types, destructible turrets and special motion remain blocked. A visible turret locks its angle before a timed warning; projectiles track actual muzzle coordinates, angle, velocity, radius, lifetime, and collision. Hostile collision uses a swept relative segment and expanded obstacle boxes (conservative corners). Trace shows per projectile launch/end and closest player edge clearance up to termination. Preview is diagnostic, not final turret art. Optional automatic turret mode retains the route, and requires no projectile hit, minimum 8 px edge clearance, and at least one idle projectile hit. Candidate search may fail; no automatic approval. The execution probability model still measures completion of authored decisions, not human statistics.

## v0.3.8 코인 및 성장 경로

- 지역 내 인증된 일반판과 보스는 선택 가능, 이전 지역 보스를 모두 클리어해야 다음 지역 입장. 지도 배치는 기존 계정 시드를 유지한다.
- 초안의 rewards: clearCoins, reward, discount, killCoins(적 6종). 컴파일된 economy 필드가 실제 전투 처치 보상과 정식 노드 보상을 결정한다.
- progression: mapSeed, shopSeed, path, purchases. 실제 게임의 최초 클리어·정산·상점 가격·구매·장착으로 장비를 증명한다. 상점 랜덤 제안은 지정 시드 표본이다. 실패 보상 및 무한 모드 파밍은 현재 성장 검증에서 제외한다.
- 보스 직행/선택/전체 공략과 저축/무기/스킬/혼합의 12가지 표본 경로를 비교한다. 각 경로마다 정답·무조작·수행률별 성공률을 실제 엔진으로 계산한다. 미제작 판이 있는 경로는 불완전으로 표시하고 품질 승인을 차단한다. 전 장비 조합/모든 상점 난수의 완전 탐색은 아님.
- 무기 레벨 및 실제 피해에 따라 기존 총구 이펙트 크기를, 무기 레벨에 따라 피격 이펙트 크기를 제한적으로 확장한다. 나머지 스킬별 전용 연출은 별도 구현 필요.

- 성장 비교 최신: 보스 직행/선택/전체 각각 저축·권총·산탄총·기관단총·양손 혼합·스킬·혼합 구매, 총 21표본. 모든 구매 조합의 완전 탐색은 아님. 선행판에서 강화 장비로 기존 정답 실패 시 해당 경로도 실패로 표시한다.

## v0.3.9 통합 경제 정책 / 무한 모드

- 공통 정책은 실제 엔진의 economyPolicy로 시작. 랩에서 가격, 가격 상승률, 무기 레벨 상한(초기 20), 무기별 피해/연사/탄수/확산/강화율, 8개 스킬 효과, 적별 처치 보상, 스테이지 보상 공식, 실패 보상 비율, 무한 모드 기록 보상과 체크포인트를 수정·검증한다.
- 공통 경제 정책 저장은 로컬 drafts/economy-policy.json이며 신규 초안 기본값. 기존 초안은 저장된 정책을 보존한다. 라이브 정책은 검토 후 별도 반영; 정책이 달라지면 기존 검증 결과도 다시 계산해야 한다.
- 무한 모드 기본: 100m(현재 1m/s), 기존 구간 5%, 신규 100%, 최초 체크포인트 100코인. 전부 임시 초기값. 1/100 코인 단위 누적, 저장 및 정산 중복 방지. 1초마다 및 체크포인트에서 기록/코인 저장. 신규 구간 보상은 해당 도전 시작 시의 최고 기록을 넘었을 때 적용. 저장 지점 보너스는 최초 통과에만 지급. 사망/종료 후 저장 지점에서 재시작. 하단 바는 현재 거리·기록·다음 저장 위치 표시. 강제 상점 진입 없음.
- 실제 엔진 시뮬레이션은 1~5회, 각 1~300초, idle/sweep/reactive/route 입력. 무한 모드 코인 및 상점 구매를 스테이지 성장 검증에 적용 가능. 구매 after: endless-1, endless-2 등. 기본 보스 직행 검증은 무한 모드 수익 없이 실시.
- 아직 모든 실패/파밍 경로와 장비 조합을 전수 검증하지 않음. 무한 모드 고정 구간 제작/정답 공략 및 모든 포탑/몬스터 패턴은 후속. 실제 브라우저와 사용자 플레이 테스트 미실시. 기존 3개 파일럿만 유지.

## 정밀 검사 / 국소 수정

정밀 공략 검사 버튼으로 이동별 생략·시간/위치 오차, 복합 오차, 56개 고정 위치, 포탄별 최접근 틱을 확인한다. 정답 유지 수정 후보는 최대 36개 기본(8~64 설정 가능) 실제 위협 변형을 검증하며, 별도 적용 버튼을 누른 뒤 전체 검증이 필요하다. 정답 및 성장 정책은 유지한다. 표본 검사이며 사람의 성공률이나 연속공간 안전 보장은 아니다.

## 랩 공간·성장 정밀 검사

제작 설정에서 정답을 먼저 선택한다: 좌우 차단, 전후 이동, 세 통로, 대각선, 직접 틱·좌표 입력. 이후 위협을 배치하며 재시도 시 같은 정답을 유지한다. 위험 지도는 실제 정답 재생에서 32px 간격 273개 위치의 매 틱 관측을 15틱(0.25초) 단위로 표시한다. 초록은 해당 표본 위치의 관측 위험 없음이지 다른 경로의 안전 보장이 아니다. 주변 좌표·시각 변경은 실제 독립 재생하고, 복합 변경 4가지도 따로 재생한다. 성장 정밀 검사는 보스 무한수익 제외 최저 성장 + 21정책을 실제 구매로 구성, 동일 장착/스킬 조합은 중복 계산을 피한다. 정지 성공, 작은 오차 실패, 정답 실패, 미제작 선행판 모두 표시 및 품질 승인 차단. 현재 샘플 검사이며 브라우저·사람 검수 및 미지원 몬스터/포탑 패턴은 남아 있다.

## 실력과 직접 플레이 검수

실력·전투 리듬 검토는 3종 입력 오차 표본과 초당 전투 강도, 공백, 공격 예고, 기믹 등장 지역을 검사한다. 직접 플레이 검수는 실제 코어를 브라우저에서 실행하고 기록한 입력을 서버에서 재생해 결과를 비교한다. 평가자가 재미/성취감/실력 반영 점수를 직접 입력하고 JSON으로 저장한다. 초안 테스트만 수행하며 정식 게임 세이브는 변경하지 않는다. 최종 게임 원화와 실제 인간 플레이 검수는 별도 필요.
