# 화면·원화·애니메이션

## 화면
414×896 세로 고정, 전체만 균일 스케일, 펀치홀 5px. 각지고 투박한 저채도 래스터 만화풍. 도현체(assets/fonts/DoHyeon-Regular.ttf, OFL): 일반 20px, 메인 버튼 32px, 제목 26px, 보조 14~18px.

**공통 글자 외곽선:** 게임 내 모든 글자의 외곽선 두께는 해당 글자 크기의 30%로 통일한다. 고정 px 두께를 사용하지 않고 글자 크기에 비례시킨다(CSS `-webkit-text-stroke: 0.3em var(--art-ink)`, `paint-order: stroke fill`). 외곽선 색상은 원화와 동일한 `#201810`으로 통일한다. 버튼, 제목, 본문, 숫자, HUD, 팝업, 보조 글자 등 모든 텍스트에 적용한다.

| 화면 | 상단 | 중앙 | 하단 |
|---|---|---|---|
| 메인 | 코인·설정 | 로고·캐릭터 | 스테이지·무한·강화 |
| 지도 | 뒤로·지역·코인 | 중심에서 사방으로 확장되는 방사형·10단계마다 보스 | 적·난이도·보상·입장 |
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
- 지도 노드: stage_icons_3x3.png (미개방도 보상 아이콘(어둡게), 완료 체크, 무기/스킬/코인 보상, 지역 보스, 선택 화살표, 뒤로, 코인).
- 지도: dumshot_stage_map_828x1792.png, 고정 배경·나침반·불도장, 노드·선만 이동. dumshot_stage_result_icons_approved_1x3.png+JSON: 빈 팔각형·금별 월계수·금 간 방패 해골.
- 메인 배경 원본 assets/source/ui/dumshot_main_background_original.png(941×1672, 각진 붉은 드럼통), 검수용 dumshot_main_background.webp, 실제 합성 preview/dumshot-main-actual.png.
- 공용 슬롯 원본 assets/source/ui/dumshot_common_slot_original.png(얇은 금속 테두리·작은 볼트, 캐릭터/무기/스킬 공용, 상태는 테두리 색만). 런타임 마스크·적용 미완. 게이지 채움 assets/ui/dumshot_gauge_fill.png 존재, HP/진행 바 적합성 미검수. PSD 참고 원본 미등록.
- 지형 assets/terrain/dumshot_terrain_72_runtime.png(768×864, 96px 셀), 표시 69px, 좌우 반전만.

## 문서 통합 기준 v0.3.62
- 지도 최신 기준은 방사형·희소 그래프다. 세로 일렬 5열·고정 경로 문장은 과거 기록으로 취급한다.
- 지역 대표 보스는 1개이며, 연결선은 인접 노드 간에 표시한다. 물음표 없이 미개방 보상 아이콘을 어둡게 보여준다.
- 결과 화면의 슬롯 3개는 스킬 잭팟 결과를 결정한다. 추천 무기 2개는 선택 구매이며, 하단의 다음 진행과 분리한다.
- 별도 상점·무기고는 보유 무기 강화와 장비 교체만 담당한다. 결과 화면과 동일 보상을 중복 지급하지 않는다.
- 지도·결과·상점의 역할을 섞지 않는다.
