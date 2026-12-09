# 화면·원화·애니메이션

## 화면
414×896 세로 고정, 전체만 균일 스케일, 펀치홀 5px. 각지고 투박한 저채도 래스터 만화풍. 도현체(assets/fonts/DoHyeon-Regular.ttf, OFL): 일반 20px, 메인 버튼 32px, 제목 26px, 보조 14~18px.

| 화면 | 상단 | 중앙 | 하단 |
|---|---|---|---|
| 메인 | 코인·설정 | 로고·캐릭터 | 스테이지·무한·강화 |
| 지도 | 뒤로·지역·코인 | 5열 분기·상단 보스 | 적·난이도·보상·입장 |
| 전투 | HP·번호·코인·일시정지 | 680px 필드 | 진행 바 |
| 무기 강화 | 코인·탭 | 양손 슬롯·무기 목록 | 완료 |
| 스킬 강화 | 코인·탭 | 보유 8종(2×4)·제안 3종 | 완료 |
| 무한 | 전투 HUD | 전투 | 현재·저장·보상·기록 |
| 결과 | 성공·실패 | 보상·결과 | 강화·지도·가능 시 재도전 |

전투 HUD 상하 108px, 전투 중 강화창 없음. 상점 현재/다음 효과·가격·할인·장착. 설정 효과음/음악/진동 독립·언어. 버튼 공용 normal/pressed 2원화, 런타임 글자와 색 재사용(입장/구매 황갈색, 확인 녹색, 일반 청회색, 취소 적갈색, 불가 회색). 화살표 반전. 스프라이트 기본 256px, RGBA 투명 배경·셀 외곽 2px alpha=0. 접합 지면은 별개. 원본 보존·무손실 우선.

## 원화
- 보유: 생존자 6·좀비 24·무기 36·장애물 15·포탑 9·지형 72·전투 FX(4~6프레임). 로고 assets/ui/dumbshot_logo.webp. 원본은 assets/source/ui/ 및 각 분야 폴더.
- assets/ui/: common_ui_source.png+JSON(공용 버튼/팝업/패널/HUD/바), dumshot_skill_icons_2x4.png+JSON(공격·연사·이동·최대HP·방어·추가탄·회복·치명타).
- 정보 12·그림 버튼 7: dumshot_info_icons_muted_3x4.png, dumshot_picture_buttons_final_2x4.png, dumshot_ui_atlas.png+JSON(4×5, 128px, 19원화, 마지막 빈 셀). 다음 지역은 back flipX, 하늘색 음표.
- 지도: dumshot_stage_map_828x1792.png, 고정 배경·나침반·불도장, 노드·선만 이동. dumshot_stage_result_icons_approved_1x3.png+JSON: 빈 팔각형·금별 월계수·금 간 방패 해골.
- 메인 배경 원본 assets/source/ui/dumshot_main_background_original.png(941×1672, 각진 붉은 드럼통), 검수용 dumshot_main_background.webp, 실제 합성 preview/dumshot-main-actual.png.
- 공용 슬롯 원본 assets/source/ui/dumshot_common_slot_original.png(얇은 금속 테두리·작은 볼트, 캐릭터/무기/스킬 공용, 상태는 테두리 색만). 런타임 마스크·적용 미완. 게이지 채움 assets/ui/dumshot_gauge_fill.png 존재, HP/진행 바 적합성 미검수. PSD 참고 원본 미등록.
- 지형 assets/terrain/dumshot_terrain_72_runtime.png(768×864, 96px 셀), 승인 미리보기 dumshot_brick_scale_132_test.png. 표시 69px, 좌우 반전만, 접합·줄눈 유지. 흙 70~80% 중심, 돌 밀도 다양, 아스팔트는 돌 계열 전이·불규칙 차선. 벽돌 적갈/자주 2계열, 회갈·헤링본 제외, 큰 벽돌·풀 다양화. +32% 미리보기는 아틀라스 미반영. 초기 콘크리트/모래/눈 제외. 384px 원본 72종 미등록.
- 오브젝트 바닥 접점 그림자는 별도 렌더링(원화에 굽지 않음), 구현 미완.

## 애니메이션·리그
- 플레이어 assets/characters/dumshot_players_v9_6x6.png 및 dumshot_players_rig_v9.json. 기존 v8·개별 파츠 유지. 정지 몸통 Y ±10%, 1.8초, 머리 크기 고정, 머리·어깨 연동, 팔 ±3° 반대 위상. 이동 다리 ±24° 반대 위상, 초당 6주기, 시작 0.12초/정지 0.18초. 정지 다리 고정. 양손 어깨축 독립 조준·발사 반동(권총 작게, 산탄총 강하게, 기관단총 짧고 빠르게). 반동 거리·복귀 미확정, 목·어깨·골반 접합 유지.
- 일반 좀비: 기존 원화 회전·상하 흔들림, 돌진 기울기·가속, 피격 색/흔들림, 사망 측면 쓰러짐·소멸, 원거리 후방 반동. 종류별 차등, 추가 프레임 없음.
- 보스 assets/monsters/: dumshot_boss_torsos_v3_2x3.png(6몸), dumshot_boss_heads_2x4.png(8머리), dumshot_boss_ranged_arms_final_4x3.png(12팔), dumshot_boss_rig_v4.json. 독립 머리/몸/양팔, 한쪽 팔·머리 반전, 피부색 통일·옷색 독립 마스크, 명암 유지. 피부/옷 마스크 실험적, 염색·전체 조합 미검수. 팔 행 순서 로켓/저격/기관, 전기/이빨/독액, 화염/박격/촉수, 냉기/해골/중력. 외형과 성능 분리. 승인 v4 실제 합성 preview/dumshot_boss_actual_v4.png: 몸통 Y 호흡 2.3%, 목 34 원화 px 삽입, 어깨 v3 대비 10px 상향, 팔 길이 1.13배·폭 1.55배, 독립 회전·안쪽 제한. 접점 피부로 덮임. 팔 공격 FX 분리 및 팔레트 확정 미완.

## 구현 상태
v0.3.15 메인 연결(빨간 생존자 v9 호흡·승인 배경/로고/버튼/아이콘). 강화 구매는 전투 후 유지. 설정 토글 로컬 저장, 소리·진동 엔진 및 언어 미연결.
v0.3.16 지도 연결(5열 그래프, 노드 상태/크기, 적·보상 표시, 미검증판 잠금, 지역 이동). 코드·그래프 검사 기록 있음. 모바일/브라우저 시각 검수, 전투 원화·나머지 애니메이션/조준/반동/보스 연결 미완. 배포 변경 없음.
