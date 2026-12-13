# 백로그

매일 새벽 작업은 위에서부터 하나씩 가져가요. 끝나면 줄을 지우고 PR 링크를 남겨요.

## 클라우드에서 할 수 있는 것 (가짜 데이터만)
2026-12-12 사용자 확정: 공개 홍보는 하지 않고 포트폴리오용으로 둬요.
- 올린 PR: MCP 서버 #25, 프롬프트 주입 평가 #26, 영어 README #27. 공유용 미리보기는 #24에서 끝남.
- 올린 PR (2026-12-13): 질문 창 평가 세트 #30, 기간 필터 #31, `vault-agent init` #32, 주간 회고 #33, 사례 글 #34.
- 올린 PR (2026-12-13 두 번째): pipx 설치 #35, frontmatter 빈칸 점검 `gaps` #37, 질문 창·MCP 주간 회고 도구 `get_week` #38, 기록 알림 `nudge`와 맥미니 launchd 템플릿 #39, 데모 GIF·주간 카드 CSS 고침(이 PR).
- [ ] 데모 GIF 다시 녹화 (대시보드 '지금 할 일' 카드 #36 머지 뒤)
- [ ] 도메인 연결 (GitHub Pages 배포 뒤, 원하면)

## 맥미니가 필요한 것 (로컬 세션)
2026-12-12 저녁에 첫 실제 실행과 API 키 확인을 함께 하기로 함(사용자 확정). 2026-12-13 질문 창 모델을 Gemini API로 바꾸기로 함(사용자 확정). Gemini 키 설정과 샘플 통계 질문 확인 끝남(#28). MCP 서버를 Claude Code(사용자 범위)에 등록하고 실제 통계로 질문 확인 끝남.
- [ ] 실제 보관함으로 `check-rules --vault` 실행 후 `rules.local.toml` 정리
- [ ] 실제 보관함 첫 통계와 `npm run dev:local`로 화면 확인
- [ ] Ollama 설치 후 `stats --llm`으로 확인 필요 노트 줄이기
- [ ] `vault-agent attack --llm <모델>`로 실제 Ollama 모델이 몇 개를 요약 단계로 올리는지 재기 (#26 머지 뒤)
- [ ] 질문 창 평가 세트 실제 점수: `npm run ask:eval` (샘플), 필요하면 `--local` (#30 머지 뒤)
- [ ] `vault-agent init`으로 초안을 만들어 지금 `rules.local.toml`과 비교 (#32 머지 뒤, 결과는 화면에만)
- [ ] 주간 회고: `weekly --out ../private/weekly.local.json` 후 `npm run dev:local`에서 이번 주 카드 확인 (#33 머지 뒤)
- [ ] `pipx install` 로 맥미니에 `vault-agent` 명령 설치 후 `vault-agent --version` 확인 (#35 머지 뒤)
- [ ] `gaps`로 frontmatter 빈칸 확인, 결과는 화면에만 (#37 머지 뒤)
- [ ] 질문 창·MCP에서 "이번 주 어땠어?"로 `get_week` 확인 (#38 머지 뒤, weekly.local.json 필요)
- [ ] `scripts/macmini/run-daily.sh`를 손으로 한 번 돌린 뒤 launchd 등록 (#39 머지 뒤, 가이드 4-3)
- [ ] drive-export 스킬 코드를 `agent/`로 옮기기 (개인 경로와 규칙은 빼고)
