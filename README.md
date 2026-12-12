# 개인 데이터 에이전트 대시보드

[English](README.en.md)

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
python3 -m vault_agent.cli check-rules --rules rules.local.toml --vault <보관함 경로>   # 오타, 빠진 폴더 규칙 확인 (경로만 보고 터미널에만 출력)
python3 -m vault_agent.cli stats ~/path/to/vault --rules rules.local.toml \
  --out ../private/stats.local.json --review-out ../private/review.local.json

# 웹 (기본: 가짜 데이터)
cd web && npm install && npm run dev

# 웹 로컬 모드: private/stats.local.json 을 직접 읽어요 (내 컴퓨터에서만)
cd web && npm run dev:local
```

로컬 모드는 `VAULT_LOCAL=1`일 때만 켜지고, `VERCEL`이나 `CI` 환경 변수가 있으면 항상 꺼져요. 파일이 없으면 가짜 데이터로 돌아가고 화면 위 배지에 어느 데이터인지 표시돼요. 다른 위치를 쓰려면 `VAULT_PRIVATE_DIR`을 지정해요.

## 질문 창 (`/ask`)

Claude(`claude-opus-5-5`)가 가공 통계만 조회하는 도구 4개(`web/src/lib/ask-tools.ts`: `get_overview`, `get_folders`, `get_monthly_activity`, `get_topics`)로 답해요. 노트 본문과 파일 이름은 웹 서버에 없어서 모델도 볼 수 없고, 답 아래에 어떤 도구를 불렀는지 그대로 보여줘요.

API 키는 공개 서버에 두지 않고, 키를 가진 내 컴퓨터(맥미니)에서만 질문 창을 써요.

```bash
cd web
cp .env.example .env.local   # ANTHROPIC_API_KEY 채우기 (.env.local 은 커밋 안 됨)
npm run dev                  # http://localhost:3000/ask
```

| 환경 변수 | 뜻 |
|---|---|
| `ASK_ENABLED=1` | 질문 창 켜기 (없으면 꺼짐) |
| `ANTHROPIC_API_KEY` | Claude API 키. `ant auth login`으로 로그인했다면 없어도 돼요 |
| `VAULT_ASK_LOCAL=1` | 로컬 모드의 실제 통계로 질문하기. 집계 숫자가 Claude API로 전송되니 따로 한 번 더 켜야 해요 |
| `ASK_PUBLIC=1` | localhost가 아닌 주소에서 온 요청도 받기. 기본은 꺼져 있어서 서버가 밖에 열려도 남이 내 키로 질문할 수 없어요 |

GitHub Pages 판은 정적 파일뿐이라 키가 쓰일 곳이 없고, `/ask`는 안내 문구만 보여요.

요청은 클라이언트당 10분에 5번, 서버 인스턴스당 하루 200번으로 제한해요(메모리 카운터라 대략적이에요). 정확한 비용 상한은 Anthropic 콘솔의 사용 한도로 걸어 주세요. 테스트(`cd web && npm test`)는 가짜 클라이언트로만 돌고 실제 API를 부르지 않아요.

## Claude Desktop·Claude Code에서 쓰기 (MCP)

질문 창의 도구 4개를 MCP 서버(`web/mcp/vault-mcp.ts`, stdio)로도 내보내요. 웹 서버나 API 키 없이, 내 컴퓨터의 Claude Desktop이나 Claude Code가 이 서버를 직접 띄워서 "이번 달 기록 어땠어?"처럼 물을 수 있어요. 도구는 가공 통계만 읽기 때문에 노트 본문과 파일 이름은 MCP로도 나가지 않아요. 다만 돌려준 집계 숫자는 그 앱이 쓰는 모델로 전송돼요.

Node 22.18 이상이 필요해요(`.ts`를 바로 실행해요). 먼저 `cd web && npm install`.

```bash
cd web
npm run mcp         # 가짜 보관함 샘플로 서버 실행 (stdin/stdout으로 MCP 메시지를 주고받아요)
npm run mcp:local   # private/stats.local.json 사용, 없으면 샘플로 돌아가요
```

Claude Code에 등록:

```bash
claude mcp add vault-stats --env VAULT_LOCAL=1 -- node <저장소 경로>/web/mcp/vault-mcp.ts
```

Claude Desktop은 설정 파일(`claude_desktop_config.json`)의 `mcpServers`에 추가해요:

```json
{
  "mcpServers": {
    "vault-stats": {
      "command": "node",
      "args": ["<저장소 경로>/web/mcp/vault-mcp.ts"],
      "env": { "VAULT_LOCAL": "1" }
    }
  }
}
```

`VAULT_LOCAL`을 빼면 샘플 통계로만 답해요. 테스트(`npm test`의 `tests/mcp-server.test.ts`)는 서버를 실제로 띄워 샘플로만 주고받아요.

## 배포 (GitHub Pages)

`main`에 머지되면 `.github/workflows/pages.yml`이 샘플 통계(가짜 데이터)로 정적 사이트를 만들어 GitHub Pages에 올려요. 주소는 `https://<사용자>.github.io/zzemal_ai_dashboard/`예요.

- 처음 한 번: 저장소 Settings → Pages → Source를 **GitHub Actions**로 바꿔야 해요.
- 정적 파일만 올라가서 `/ask` 질문 창은 안내 문구로 바뀌고, `/review`는 404예요.
- 로컬에서 같은 빌드를 보려면: `cd web && STATIC_EXPORT=1 npx next build` (`src/app/api`는 잠시 빼고 빌드해요).

## 다음 할 일

[BACKLOG.md](BACKLOG.md)를 봐 주세요.
