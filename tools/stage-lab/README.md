# DUMSHOT LAB

게임 본체와 독립된 로컬 개발 도구. Node.js 20 이상, 외부 패키지 설치 불필요.

저장소 루트에서:
```bat
node tools/stage-lab/server.cjs
```
브라우저 http://127.0.0.1:8787/ 열기. Windows는 `tools/stage-lab/start-windows.cmd` 실행 가능.

작업: 정답 선행 설정 → 초안 생성 → 웨이브/장애물/포탑/경로/경제 편집 → 실제 엔진 검증·실패 분석 → 후보 수정·재검증 → 새 리비전/JSON 저장. 정식 판 자동 변경 없음.

- [현행 설계·검증 기준](STAGE_DESIGN_SPEC.md)
- [게임 기획](../../GAME_DESIGN.md)
- `examples/qualified-2-2*.json`은 과거 자동 통과 초안/리포트이며 최신 인증·정식 판이 아니다.
- 실제 브라우저/모바일/사람 검수 미완.

버전별 구현 기록: [정리 전 원문](https://github.com/SuperSGames/Dumshot/blob/7a615c1819ee7fd5ee06f8083e5a7f55e8dfa133/tools/stage-lab/README.md).
