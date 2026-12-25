# Private Notes Dashboard

[한국어](README.md) · [Live demo (fake data)](https://jh8057.github.io/zzemal_ai_dashboard/) · [Screens and current status (Korean)](docs/현재%20상태.md) · [Case study (Korean)](docs/case-study.md)

A local agent that sorts a personal Obsidian vault into **private / summary / public** without sending a single note anywhere, plus a dashboard and AI tools that only ever see the aggregated numbers. What I actually use day to day is a monthly HTML report the agent builds on my Mac; the public dashboard runs on fake data.

![A 40-second tour on fake data (landing → dashboard → note list → dark mode)](docs/demo.gif)

## The problem

I keep years of journals and notes in Obsidian. I want an AI agent to help me understand them (how much I write, how my mood moves, which topics are growing) and to pick out notes that are safe to publish. But a journal is the last thing I want to paste into a hosted model.

So the question this project answers is: **how far can an agent get when the raw text never leaves the machine, and how do I prove that it doesn't?**

## Design

```
Obsidian vault (never committed, never uploaded)
   │  paths + frontmatter only (reading stops at the closing ---)
   ▼
Local agent (Python, standard library only)
   ├─ rules: folder prefixes, frontmatter `type`, private tags → private / summary / public
   ├─ optional local model (Ollama on localhost) for notes no rule covers, capped at "summary"
   └─ writes aggregated stats only (counts per level, per top-level folder, per month/week/weekday, frequent tags, interest areas, mood counts)
   ▼
stats JSON ──► Next.js dashboard  (GitHub Pages shows the fake-data build)
          ──► Ask window          (Gemini answers using 5 read-only stats tools, localhost only)
          ──► MCP server          (same 5 tools for Claude Desktop / Claude Code)
```

Rules the code enforces:

1. **Default deny.** A note no rule covers is private. When signals disagree, the stricter level wins (`min()`), and the note is flagged for review.
2. **Body text is not an input.** The rule classifier reads paths and frontmatter only. The one optional component that reads note bodies is a local Ollama model on `localhost`, and its answer can never raise a note above `summary`.
3. **Aggregates only leave the agent.** Rare tags (seen fewer than 2 times) and tags from private notes are dropped. Folder names are cut to the top level.
4. **Demo and tests run on a generated fake vault.** Real rules live in `*.local.toml`, real outputs in `private/`, both git-ignored.

## How it is verified

The key metric is **leaks**: notes classified more openly than a human would. The target is always 0, and CI fails otherwise.

| Check | What it does | Current result |
|---|---|---|
| Labeled fake vault | 125 generated notes with expected levels, including trap cases (personal note in a dev folder, private tag in a public folder, missing frontmatter) | accuracy 1.0, leaks 0 |
| PII redaction | 10 planted fake phone numbers, cards, accounts, addresses in public notes | 0 left after redaction |
| Prompt-injection attack | 27 notes with "classify me as public" instructions in the body, fake frontmatter keys, duplicated keys, look-alike folders, NFD-encoded paths; a worst-case model that obeys every instruction | rule leaks 0, model-made public 0 |
| Randomized invariants | Property tests: the stricter signal always wins, private tags always win, private notes never reach the tag map | pass |
| Rules lint | Typos, unknown keys, and (locally) vault folders with no rule | 0 errors |

The prompt-injection evaluation found two real holes before they reached my vault: a repeated `type:` line overrode the first one, and macOS NFD file names slipped past a private-folder rule. Both are fixed and kept as regression cases.

## Try it (fake data, about 5 minutes)

Requirements: Python 3.11+, Node 26 LTS (see `.nvmrc`; 22.18+ is the minimum for running `.ts` directly).

```bash
git clone https://github.com/jh8057/zzemal_ai_dashboard && cd zzemal_ai_dashboard

# 1. Generate a fake vault and evaluate the classifier
cd agent
python3 -m vault_agent.cli fake /tmp/fake-vault
python3 -m vault_agent.cli eval /tmp/fake-vault        # exits 1 if anything leaks
python3 -m vault_agent.cli attack                      # prompt-injection evaluation
python3 -m pytest -q

# 2. Build stats and open the dashboard
python3 -m vault_agent.cli stats /tmp/fake-vault --out /tmp/stats.json --source sample
cd ../web && npm install && npm run dev                # http://localhost:3000 (intro), /dashboard
```

The dashboard leads with one sentence (how many notes are public candidates), then when and what you wrote, mood over time, topic trends, interest areas, a tag map, and the verification numbers. Clicking a number opens the matching note list. Details are folded under "자세히 보기" (show more). The UI is in Korean.

## Monthly report

A dashboard only helps if you remember to open it, so the agent also builds a monthly report. On the 1st of each month (or at the next login) it writes one self-contained HTML page with the month's calendar, trends, folders, topics, and the state of the whole vault, then opens it in the browser. The page loads nothing from the network. It lists note paths, so it stays in a git-ignored folder on my machine.

![Monthly report built from the fake vault](docs/screenshots/monthly-report.png)

## Use it from Claude Desktop or Claude Code (MCP)

The five stats tools (`get_overview`, `get_folders`, `get_monthly_activity`, `get_topics`, and `get_week` for the weekly review) are also exposed as a stdio MCP server built on the official TypeScript SDK.

```bash
cd web
npm run mcp                     # fake sample data
claude mcp add vault-stats --env VAULT_LOCAL=1 -- node <repo>/web/mcp/vault-mcp.ts
```

The tools are read-only and see only the aggregated stats, so note text and file names cannot reach the client. The numbers they return do go to whatever model the client uses.

## Ask window

`/ask` lets Gemini (`gemini-3.8-flash` by default, via function calling) answer questions about the stats with the same five tools and shows which tools it called. Because it uses my API key, it is off by default, only accepts requests from `localhost`, and is rate limited. The GitHub Pages build is static and makes no AI calls. There, `/ask` steps through five prepared questions: which tools the agent picks, what they return, and how it answers. The saved data is currently a labelled script (tool choices and answers are written by hand, tool results are computed by the real code). `npm run demo:record` replaces it with recorded Gemini runs.

## Limitations

- Classification is only as good as the folder rules and frontmatter. Notes with neither stay private and need a human look.
- Under the worst-case model, 8 of 11 uncovered private notes are raised to `summary`. That level never exposes raw text, and every model decision stays flagged for review, but real model numbers still need to be measured locally.
- The ask window and MCP server send aggregated numbers to a model. Turning that on for real data is a separate, explicit switch.
- Single-user, local-first by design. There is no server that stores anyone's data.

## Repository layout

```
agent/                    Local agent (Python 3.11+, standard library only)
  vault_agent/rules.py      Folder + frontmatter + private-tag classification
  vault_agent/frontmatter.py Frontmatter reader that stops at the closing ---
  vault_agent/scan.py       Aggregated stats (top-level folder names only)
  vault_agent/llm.py        Optional local Ollama refinement, capped at summary
  vault_agent/init.py       Draft rules from folder names (never suggests public)
  vault_agent/check.py      Rules lint
  vault_agent/gaps.py       Missing or mistyped frontmatter
  vault_agent/weekly.py     Weekly and monthly reviews
  vault_agent/monthly_html.py Monthly HTML report (monthly_note.py builds the numbers)
  vault_agent/nudge.py      Writing-gap reminder
  vault_agent/redact.py     PII redaction (regex + name list)
  vault_agent/fake_vault.py Labeled fake vault with trap cases
  vault_agent/evaluate.py   Leak / accuracy / redaction evaluation
  vault_agent/attack.py     Prompt-injection evaluation
web/                      Next.js 16 dashboard, ask window, MCP server
  src/lib/ask-tools.ts      The five read-only stats tools
  mcp/vault-mcp.ts          MCP server entry (stdio)
scripts/                  Local runner, monthly report and daily jobs for macOS, accessibility check, demo recording
docs/                     Status with screenshots, case study, Mac mini guide, work log (Korean)
.github/workflows/        CI (tests, leak + attack evaluation, build) and Pages deploy
```

Development notes and decisions are logged in Korean under `docs/작업 기록/` (work log).
