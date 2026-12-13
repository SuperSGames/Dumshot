# Stage Lab V3 추가 연구: 무기 성장, 탄막 회피, 플레이 경험
2026-12-13. 기존 COMBAT_RESEARCH_AND_LAB_V3.md 및 COMBAT_RESEARCH_WAVE_CENSUS.md의 보완 문서. 설계 초안만 추가. 게임 코드, 스테이지, 배포, 기존 필수 인증 정책 수정 없음.

## 1. 실제 열람 기록
이번에는 기존 웨이브/적 표 전수조사를 반복하지 않았다. 무기 reference 1452줄 중 17개 중심 위치(77,110,142,190,265,335,410,485,570,680,790,890,1000,1110,1220,1330,1430) 주변 공개 본문을 검토했다. 기본 무기/레벨 업/진화/합체/특수/한계 강화의 전 범주를 표본으로 비교했으나 모든 행을 읽었다고 주장하지 않는다. 페이지 제목의 394 entries와 기사 375는 집계 기준이 다르다.
- https://teemo.dev/game-design/vampire-survivors/systems/weapons-and-evolutions-reference/ : 위 범위. 원자료 수치/누락값/패치 혼합 주의.
- https://teemo.dev/game-design/vampire-survivors/systems/combat-and-stats-system/ : 본문 45–166줄, 자동 사격 독립 타이머, 스탯, 조합, 드롭.
- https://teemo.dev/game-design/vampire-survivors/systems/spawn-director/ : 본문 42–69줄, 스폰 시간표, 유지수, 특수 이벤트, 성능.
- https://teemo.dev/game-design/vampire-survivors/systems/replayability-and-randomness/ : 41–49줄, 선택 풀 및 거절 정책.
- https://teemo.dev/game-design/vampire-survivors/systems/technical-systems-and-architecture/ : 73–116줄 주변, 성능 상한과 엔진 전환.
- https://teemo.dev/game-design/vampire-survivors/systems/telemetry-analytics-and-balance-method/ : 67–99줄, 지표 예시. 해당 이벤트는 분석가 제안이지 원작 내부 telemetry의 확인 자료가 아니다.
- https://teemo.dev/game-design/vampire-survivors/systems/audio-design-and-feedback/ : 69–80줄 주변, 믹싱.
- https://teemo.dev/game-design/vampire-survivors/systems/failure-modes-and-exploits/ : 65–81줄, 불명확한 규칙과 정답 빌드.
- https://shmuplations.com/galaga/ : 22–34,64–94,124–145,176–214줄 주변, 보너스판, 조작, 실전 테스트, 설계 태도.
- https://www.pcgamer.com/vampire-survivors-creator-didnt-have-a-vision-when-he-started-making-the-game-that-allowed-him-to-quit-his-job/ : 535–575줄 핵심 인터뷰.
- https://www.gamespot.com/articles/how-vampire-survivors-went-from-hobby-project-to-game-of-the-year/1100-6511980/ : 7–38줄 기사 본문.
- https://www.shmups.wiki/library/Dodging_strategy : 66–147줄, 탄막 분류와 회피.
- https://www.shmupcreator.com/doc/?docs=shmupcreator/getting-started/gameplay-best-practices : 77–105줄 본문.
- https://www.gamedeveloper.com/design/designing-smart-meaningful-shmups : 31–94줄, 레벨의 주제와 전투 리듬.
공개 리뷰 검색 발췌: reddit /r/VampireSurvivors/comments/1iry6b9, /sels1l, /1auoz0d, /1lemcnh, /1jktspb, /1m87j7s, /1x9w4xx; Steam https://steamcommunity.com/app/1794680/negativereviews/ 및 상점 리뷰. 긍정/부정 사례는 정성적 가설만. reddit 1m87j7s,1x9w4xx 및 StrategyWiki Galaga/Gameplay 본문 접근 실패, 재시도하지 않음. 접근 불가 본문은 정독 범위 제외. 모든 사용자 리뷰나 공개 인터넷 전수 완료 아님. 2차 자료 간 300 일반 스폰 제한과 500 절대 제한 서술 불일치가 있으므로 덤샷 상한 수치의 근거로 사용하지 않는다.

## 2. 설계의 핵심 수정
갤러그 개발자의 실제 조작 테스트와 뱀서 개발자의 인터뷰는 숫자 균형 자체보다 개별 기능이 즐거운지 직접 반복 시험하는 것이 중요함을 보여준다. 덤샷 랩은 정답을 하나 만드는 도구가 아니라 서로 다른 좋은 공략을 찾는 도구다. 일부 조합이 강한 것은 허용하고, 약한 장비의 역할/사용처가 없어지는 것과 혼동하지 않는다. 기존 무조작 사망 정책은 유지하되 낮은 부담의 구간, 이전 판 재도전 성장 체감과 충돌하는 고성장 사례가 발견되면 별도 의사결정 기록. 난이도 자동 상향으로 해결 금지.
원작의 카메라 추격, 화면 밖 소멸은 덤샷의 고정 화면 및 전원 처치 규칙에 직접 이식하지 않는다. 순수 무공격 도전판은 기존 규칙과 충돌하므로 보류. 일반 전투의 해소 구간에서 약한 적 다수를 제공한다.

## 3. 무기 행동/시너지 연구실
양손 각각에 cooldownTicks, burstCount, burstIntervalTicks, muzzleOffset, targetingMode, targetLockTicks, rangePx, damage, projectileSpeed, lifetimeTicks, spreadDeg, pierceCount, hitIntervalTicks, knockback, wallRule, crit, activeCap, attackTags를 편집 가능하게 설계. 기존 지원 기능과 제안 기능 구별. 공격 타이머는 서로 독립이며 발사 순서/피격/사망 결정론 유지. 기존 실제 권총/산탄총/기관단총 및 상점 가격 변경 없음.
측정: 발사 수, 명중 수, 유효 피해(남은 HP까지만), 과잉 피해, 벽 충돌, 대상별 피해, 동시 타격 개체수, 투사체 cap에 의한 발사 누락, 재타격 억제, 처치/초, 첫 처치 시간, 전방 공간 확보 면적. nominal DPS와 실전 DPS 구분.
실험 W01 관통: 동일 HP 대군을 가로/세로로 배치, 관통 수만 변경. W02 산탄: 거리별 명중 탄 수와 다중 처치. W03 연사: 빠른 적에 대한 첫 저지 시간. W04 밀어내기: 안전 공간 변화와 다른 손의 사거리 밖으로 밀어내는 역효과. W05 양손 시간차: 같은 총의 동시/반주기 분산, 피해 예산 동일. W06 표적 선택: 가까운 적/방향/포탑 경쟁, 자동조준이 실제 고른 표적 검사. W07 성장: 공격력만 증가 vs 공격 방식의 차별화(관통/탄 수/범위). W08 조합: 3×3 양손 방향별 실제 장비, 낮은/표준/높은 실제 구매 성장.
시너지 지표: 동일 적 구성/입력/시드에서 혼합 조합의 생존/처치시간/안전 공간이 각 단일 계열과 어떻게 달라지는지 표시. 피해만 더해져도 정상이며 항상 초과 시너지를 강제하지 않음. 공략별 장단점 프로파일을 별도로 저장. 초반에 좋은 무기와 대형전에 좋은 무기의 역할 분리. 기존 스킬 변경은 실험 후 사용자 승인.

## 4. 갤러그형 탄막의 회피 문법
고정 패턴, 현재 위치 조준 패턴, 움직이는 출발점, 제한적 유도 패턴을 분리. 홀수 조준 부채꼴은 중앙 탄이 이동을 유도하고, 짝수 부채꼴은 중앙 틈을 읽는 선택을 만든다(단독 패턴일 때만). 모든 탄막이 동일한 회피 방법이면 조합 의미가 없다. 무조작 사망 검사는 전체 전투 조건이며 개별 패턴마다 정지 플레이어를 반드시 맞힐 필요 없음.
G11 고정 본체 탄막 + 측면 조준 포탑: 고정 위험 영역을 피해 조준탄을 유도. G12 홀수→짝수 교대: 크게 이동할 때와 작게 이동할 때 구분. G13 조준 연사: 천천히 위치를 바꾸며 위험을 한곳에 모으고 방향 전환할 공간 확보. G14 두 포탑 잠금 시간 차: 현재 위치를 기억하는 시점과 실제 발사 분리. G15 느린 큰 탄 + 빠른 작은 탄: 비행시간이 다른 위협 조합. G16 포탑 파괴: 이후 공격 예약 취소, 기존 탄 유지 정책 및 공간 확보 측정. G17 호위 소진: 단독 보스 변주, 총 위험은 복합전보다 과도하게 증가하지 않음.
기본 보스 상단 고정/왕복/곡선과 추격 금지 유지. 좌우 공격 오브제와 일반 좀비는 각각 다른 위험을 만들며 모두 최고 밀도로 겹치지 않는다. 화면 상단 보스와 포탑의 출발 좌표, 예고, 조준 잠금, 발사, 비행, 소멸 시각을 타임라인에 각각 표시. playerRadius+bulletRadius를 반영한 위험 영역; 60Hz 실제 충돌 및 도달 가능한 연속 경로 확인. 고정 경로만 가능한 판 금지. 반응 지연과 작은 입력 오차에 대한 검사를 기존 인증과 함께 수행. 랜덤 탄막은 초반 사용 최소화, 고정된 seed 재생 및 다른 seed 검증 필요.

## 5. 성장 선택/슬롯머신 연구
기존 3개 스킬 후보 및 잭팟 규칙 변경 없이 실측부터 한다. 후보 생성과 실제 선택 모두 기록(offerIds, eligibleIds, duplicates, selectedId, levelBefore/After, cost, seed, jackpot, actualEffect). 선택율=선택 횟수/실제 노출 횟수. 자주 제시되어 높은 선택 횟수를 인기라고 오해하지 않는다. 중복은 일반 선택과 잭팟 규칙에 맞춰 별도 분류. 최대 레벨/사용 불가능 선택/구매 실패의 처리 확인. 현재 장착 무기에 유용한 선택을 주는 실험은 기존 확률과 분리한 후보 정책으로만. 이용자에게 유리한 성장 선택을 제공하되 잭팟 효과/확률/가격 임의 수정 금지. 같은 보유 코인과 장비에서 시드별 선택 가능성/실구매 이후 전투를 연결. 랜덤 선택의 나쁜 경우도 정상 경로 진출 가능한지 검사.

## 6. 대량 처치의 연출과 사운드 연구
기존 사용자의 팡팡 터지는 피격/사망 이펙트 요구 유지. 뱀서의 사운드 절제 원리를 활용해 모든 잡몹 효과음이 동시에 최고 볼륨으로 재생되지 않게 한다. 우선순위: 플레이어 피격/위험 경고 > 보스·포탑 파괴 > 무기 발사/군집 처치 > 배경 장식. 같은 사운드 짧은 시간 중복을 합성/제한하는 방식 실험(40/70/100ms, 확정 아님). 별도 BGM/SFX 토글 유지. 개별 피격과 사망의 시각적 구분은 보존하며, 동시에 죽는 적의 효과를 하나로 뭉개지 않는다. 적탄 가독성을 모든 플레이어 폭발보다 우선. 기존 래스터 에셋만 사용, 새로운 도형 조립 금지.
측정: SFX 동시 voice 수, 피크 clipping, 경고가 다른 효과음에 묻히는지, FX 개체수 및 frame ms, 동시 사망 그룹 크기, 원화 가림 면적. 20/40/60/80 적 스트레스에서 실제 기기 확인. 랩 오디오/시각 재생은 사용자가 켜고 끌 수 있게 한다.

## 7. 판별 연구 목표와 평가 로그
기존 클리어/무조작 사망/끼임/경제/지역 성장 규칙 유지. 신규 experimental encounter마다 핵심 재미 1개와 보조 1~2개만 명시. 여러 신기능을 한 판에 처음부터 몰아 넣지 않음. 지역 보스는 이전에 소개한 탄막과 적 행동의 새로운 결합이어야 함. 판마다 압박 방향과 해소 방식이 달라야 하며 단순 체력/배경 변경은 신규 유형 아님.
로그 추가: phaseEntered, attackWarned, aimLocked, shotFired, shotTerminated, effectiveDamage, targetChanged, skillOffered, skillSelected, turretDestroyed, killBurst, perfSample, result. 기존 0.25초 샘플과 필요시 tick 이벤트. p50/p95 프레임, 유효 DPS, 첫 처치, 대량 처치 peak, 보스 공격 노출 횟수, 무의미 공백, 조작으로 확보한 안전 공간. 자동 지표는 재미의 대리지표로만.
사용자 유형별로 같은 입력 강제를 하지 않는다: 편하게 플레이하는 사람, 성장/수집 선호, 회피 숙련, 무기 실험 선호, 빠른 클리어 선호. 재도전 의향·피격 이유 이해·성장 체감·연출·피로·패턴 인지의 실제 의견과 관측을 비교. 특정 시각 표시 및 자유 의견. 이용자 리뷰의 주제는 연구 가설로만 사용.
실험 순서: 5.23 1-1 일반 전투 기준 측정→무기 단독→양손→탄막 단독→포탑+본체→잡몹+복합전→시각/사운드→사용자 테스트. 스테이지 양산은 별도 승인 전 보류. 이번 문서는 실측 결과가 아니라 연구를 통해 도출한 구체적 구현/실험 사양이다.
