# DUMSHOT STAGE LAB

게임 본체와 독립된 로컬 스테이지 제작/검증 도구. 게임 본체 v0.3.5 유지.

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
