# 백로그

매일 새벽 작업은 위에서부터 하나씩 가져가요. 끝나면 줄을 지우고 PR 링크를 남겨요.

## 클라우드에서 할 수 있는 것 (가짜 데이터만)
2026-12-12 사용자 확정: 공개 홍보는 하지 않고 포트폴리오용으로 둬요.
2026-12-13 사용자 확정: 당분간 공개와 수익화는 생각하지 않고 **기능과 디자인 개발**에 집중해요. 새벽 작업도 아래 순서대로 가져가요.
2026-12-21 사용자 확정: 다음 큰 기능은 당분간 정하지 않고, 새벽 작업은 **작은 개선**(버그 수정, 테스트, 정리, 접근성)만 해요. 후보였던 올해 돌아보기, 관심 분야를 기간 필터와 연결, 노트 목록 검색·정렬은 사용자가 고를 때까지 미뤄요.

지금 있는 기능과 화면은 [docs/현재 상태.md](docs/현재%20상태.md)에, 날짜별 PR과 결정은 `docs/작업 기록/`에 있어요. 2026-12-22 기준으로 #73까지 올린 PR은 모두 처리됐어요(#35만 머지하지 않고 닫음).

### 기능
- [ ] (비었음: 다음 기능을 사용자와 정하기)

### 작은 개선 (기능·디자인이 비었을 때 새벽 작업이 직접 고름)
끝난 것: 접근성(#60~#62, #73), 404 화면 #63, private 파일 읽기·저장 제한(#64, #67), 관심 분야 보완(#68~#70), CI 액션 버전 #71, 결과 고정 테스트 #72.
- [x] '작동 방식' 화면의 "날짜는 월 단위까지만" 문구를 실제와 맞추기 (주별·요일별 집계가 생겨서 지금은 달라요) → #75
- [x] `scripts/macmini/run-daily.sh`가 노트 목록(`--notes-out`)도 새로 만들게 하기 → #76
- [x] 커밋된 `agent/.coverage`를 지우고 `.gitignore`에 넣기 → #77

### 디자인
- [ ] (비었음: 다음 디자인 작업을 사용자와 정하기)

## 맥미니가 필요한 것 (로컬 세션)
2026-12-12 저녁에 첫 실제 실행과 API 키 확인을 함께 하기로 함(사용자 확정). 2026-12-13 질문 창 모델을 Gemini API로 바꾸기로 함(사용자 확정). Gemini 키 설정과 샘플 통계 질문 확인 끝남(#28). MCP 서버를 Claude Code(사용자 범위)에 등록하고 실제 통계로 질문 확인 끝남.
- [ ] 실제 보관함으로 `check-rules --vault` 실행 후 `rules.local.toml` 정리
- [ ] 실제 보관함 첫 통계와 `npm run dev:local`로 화면 확인
- [ ] Ollama 설치 후 `stats --llm`으로 확인 필요 노트 줄이기
- [ ] `vault-agent attack --llm <모델>`로 실제 Ollama 모델이 몇 개를 요약 단계로 올리는지 재기
- [ ] 공개 데모를 실제 Gemini 실행 기록으로 바꾸기: `cd web && npm run demo:record` → 출력된 답 확인 → `ask-runs.sample.json` 커밋 (가짜 데이터만 써요)
- [ ] 질문 창 평가 세트 실제 점수: `npm run ask:eval` (샘플), 필요하면 `--local`
- [ ] `vault-agent init`으로 초안을 만들어 지금 `rules.local.toml`과 비교 (결과는 화면에만)
- [ ] 주간 회고: `weekly --out ../private/weekly.local.json` 후 `npm run dev:local`에서 이번 주 카드 확인
- [ ] `gaps`로 frontmatter 빈칸 확인, 결과는 화면에만
- [ ] 질문 창·MCP에서 "이번 주 어땠어?"로 `get_week` 확인 (weekly.local.json 필요)
- [ ] `scripts/macmini/run-daily.sh`를 손으로 한 번 돌린 뒤 launchd 등록 (가이드 4-3)
- [ ] 실제 노트 목록: stats에 `--notes-out ../private/notes.local.json`을 붙이고 `npm run dev:local`에서 숫자 눌러 `/notes` 확인
- [ ] 월간 회고: `monthly --out ../private/monthly.local.json` 후 `npm run dev:local`에서 이번 달 카드 확인 (run-daily.sh에도 들어가요)
- [ ] 기록 알림: `run-daily.sh`가 만든 `nudge.local.json`으로 `npm run dev:local`의 '지금 할 일' 줄 확인
- [ ] 질문 창 이어서 묻기: 실제 키로 두 번 이어 물어 두 번째 답이 흐름을 잇는지 확인
- [ ] 주제 흐름: 실제 통계를 다시 만든 뒤(`stats`에 `tagsByMonth`가 새로 생겨요) `npm run dev:local`에서 주제 흐름 카드 확인
- [ ] `npm run dev:local`에서 대시보드 왼쪽 아래 Next 오류 표시가 사라졌는지 확인
- [ ] 태그 관계 지도: 실제 통계로 `npm run dev:local`에서 태그가 겹치지 않는지, 눌러서 노트 목록이 열리는지 확인
- [ ] 관심 분야: `rules.local.toml`에 실제 `[interests]`를 적고 `check-rules` → 통계·노트 목록 다시 만들고 `npm run dev:local`에서 카드와 분야 눌러 노트 목록 확인
- [ ] 질문 창 평가 세트 새 질문(관심 분야)까지 `npm run ask:eval`로 점수 재기
- [ ] drive-export 스킬 코드를 `agent/`로 옮기기 (개인 경로와 규칙은 빼고)
