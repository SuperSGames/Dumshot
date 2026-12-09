# CLI 스테이지 초안 검사

- 초안: `node tools/design-stage.cjs 2-2 crossfire data/draft-2-2.json` (crossfire/corridor/ambush/mixed).
- 검사: `node tools/verify-stages.cjs --draft data/draft-2-2.json`, 정식 정의 검사: `node tools/verify-stages.cjs`. `--strict`는 무조작 또는 단일 검색 해법 품질 문제 차단.
- 이 CLI의 기본 장비는 양손 Lv1 권총, 스킬 없음. 구형 CLI 검사와 랩의 최신 성장 검증을 혼동하지 않는다.
- 정의 및 검증 fingerprint의 변경은 입장 게이트에 영향. 엔진 변경 후 재검사 필요. 파일럿의 이전 무조작 경고는 최종 승인 아님.
- 최신 제작·검증 정책: [랩 명세](stage-lab/STAGE_DESIGN_SPEC.md). 기존 CLI 세부 기록: [정리 전 원문](https://github.com/SuperSGames/Dumshot/blob/7a615c1819ee7fd5ee06f8083e5a7f55e8dfa133/tools/STAGE_PIPELINE.md).
