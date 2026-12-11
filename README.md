# 개인 데이터 에이전트 대시보드

Obsidian에 쌓인 일기와 메모를 **원문 노출 없이** 로컬 에이전트가 분류하고, 가공한 통계만 웹 대시보드로 보여주는 프로젝트예요.

## 원칙

1. 원본 노트는 내 컴퓨터 밖으로 나가지 않아요. 저장소에도 올리지 않아요.
2. 분류는 경로, 파일 이름, frontmatter만 봐요. frontmatter는 닫는 `---`에서 읽기를 멈춰요.
3. 기본은 비공개예요. 규칙에 안 걸리거나 규칙끼리 부딪히면 더 엄격한 쪽을 고르고 "확인 필요"로 표시해요.
4. 공개 데모와 평가는 전부 가짜 보관함으로 돌려요.

## 구조

```
agent/   로컬 에이전트 (Python, 표준 라이브러리만)
  vault_agent/rules.py       폴더 규칙 + frontmatter + 비공개 태그로 3단계 분류
  vault_agent/frontmatter.py 본문 전에 멈추는 frontmatter 읽기
  vault_agent/scan.py        통계 JSON 만들기 (최상위 폴더 이름까지만 담음)
  vault_agent/redact.py      개인정보 가리기 (정규식 + 이름 사전)
  vault_agent/fake_vault.py  정답이 붙은 가짜 보관함 생성기 (함정 케이스 포함)
  vault_agent/evaluate.py    유출 건수, 정확도, 가리기 누락 평가
web/     Next.js 대시보드 (지금은 가짜 데이터 통계를 보여줌)
```

## 평가

핵심 지표는 **비공개 노트가 더 넓은 단계로 분류된 건수(leaks)** 이고, 목표는 항상 0이에요.

```bash
cd agent
python3 -m vault_agent.cli fake /tmp/fake-vault
python3 -m vault_agent.cli eval /tmp/fake-vault   # leaks 가 0이 아니면 종료 코드 1
python3 -m vault_agent.cli eval /tmp/fake-vault --out ../web/src/data/eval.sample.json   # 대시보드 "검증" 카드용 요약
python3 -m pytest -q
```

PR과 `main` push마다 GitHub Actions(`.github/workflows/ci.yml`)가 pytest, 유출 평가, 샘플 통계 일치 확인, 웹 빌드·타입 검사·린트를 돌려요. leaks가 0이 아니면 실패해요.

현재 결과 (가짜 보관함 125개, 대시보드 "검증" 카드에도 표시): 정확도 1.0, leaks 0, 공개 노트에 남은 개인정보 패턴 0.

## 실행

```bash
# 가짜 데이터로 대시보드 통계 만들기
cd agent && python3 -m vault_agent.cli stats /tmp/fake-vault --out ../web/src/data/stats.sample.json --source sample

# 실제 보관함 (로컬에서만, 결과 파일은 커밋 금지)
cp rules.example.toml rules.local.toml   # 내 폴더에 맞게 고치기
python3 -m vault_agent.cli stats ~/path/to/vault --rules rules.local.toml \
  --out ../private/stats.local.json --review-out ../private/review.local.json

# 웹 (기본: 가짜 데이터)
cd web && npm install && npm run dev

# 웹 로컬 모드: private/stats.local.json 을 직접 읽어요 (내 컴퓨터에서만)
cd web && npm run dev:local
```

로컬 모드는 `VAULT_LOCAL=1`일 때만 켜지고, `VERCEL`이나 `CI` 환경 변수가 있으면 항상 꺼져요. 파일이 없으면 가짜 데이터로 돌아가고 화면 위 배지에 어느 데이터인지 표시돼요. 다른 위치를 쓰려면 `VAULT_PRIVATE_DIR`을 지정해요.

질문 창 에이전트가 쓸 조회 도구 4개는 `web/src/lib/ask-tools.ts`에 있어요(`get_overview`, `get_folders`, `get_monthly_activity`, `get_topics`). 모두 가공된 통계만 읽고 노트 본문이나 경로에는 닿지 않아요. `cd web && npm test`로 확인해요.

## 다음 할 일

[BACKLOG.md](BACKLOG.md)를 봐 주세요.
