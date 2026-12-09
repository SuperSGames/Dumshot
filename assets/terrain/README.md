# Terrain assets

- Game atlas: `dumshot_terrain_72_runtime.png` (768×864, 8×9 cells of 96px). Approved preview: `dumshot_brick_scale_132_test.png` (414×680); comparison: `dumshot_brick_scale_132_compare.png` (840×680). Git 저장 기록 있음.
- Full-resolution source `dumshot_72_brick_variation.png` (3072×3456 RGBA, 8×9 cells of 384px): 10.44MB 업로드 시간 초과로 Git 미저장. 원본 보존. +32% 벽돌 크기는 승인 미리보기 기준이며 게임 아틀라스에 미반영.
- 414px 전투 폭 6칸, 표시 69×69px. 기존 16종 원화는 보존, 72종 변형. 흙·잔디·돌·아스팔트·벽돌 계열; 초기 콘크리트/모래/눈 바닥 제외.
- 좌우 반전만 사용(회전/상하 반전 금지). 타일 접합, 줄눈, 그림자·베벨 과다 방지, 연속 스크롤 및 캐릭터 대비를 실제 원화 합성으로 확인. 경계 잘림은 추가 검수.
- 흙은 70~80% 중심, 중간색·모자이크 전이. 돌 밀도는 많음→중간→적음. 아스팔트는 돌 계열과만 자연스러운 전이, 중앙 차선 구간은 불규칙하게 이어짐.
- 벽돌 적갈색/자주빛 적색 2계열, 회갈색·헤링본 제외. 크기 키워 가독성 확보, 풀의 양·형태·위치 다양화, 반복되는 상단 모서리 풀 금지. 같은 테마의 조화 유지.
- 장식 조합 전체의 실제 게임 구현 여부는 별도 확인. 원본 해시·기존 저장 기록: [정리 전 원문](https://github.com/SuperSGames/Dumshot/blob/7a615c1819ee7fd5ee06f8083e5a7f55e8dfa133/assets/terrain/README.md).
