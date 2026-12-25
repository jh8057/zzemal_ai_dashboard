"""월보고에 넣을 GitHub 활동: 내 저장소마다 merge된 PR 수와 기본 브랜치 커밋 수만 세요.

- 이미 로그인된 gh 명령을 써요. 토큰을 읽거나 저장하지 않아요.
- GitHub에는 내 계정 이름과 기간만 보내요. 보관함에서 나온 값은 아무것도 보내지 않아요.
- 저장소 이름과 개수만 받고 PR 제목, 커밋 메시지, 코드는 가져오지 않아요.
"""

from __future__ import annotations

import json
import subprocess
from collections import Counter
from collections.abc import Callable
from datetime import date, datetime, timedelta

SEARCH_LIMIT = 1000  # GitHub 검색이 돌려주는 최대 결과 수

COMMITS_QUERY = """
query($login: String!, $since: GitTimestamp!, $until: GitTimestamp!, $endCursor: String) {
  user(login: $login) {
    repositories(first: 50, after: $endCursor, ownerAffiliations: OWNER, isFork: false) {
      pageInfo { hasNextPage endCursor }
      nodes { name defaultBranchRef { target { ... on Commit { history(since: $since, until: $until) { totalCount } } } } }
    }
  }
}
"""


class GitHubError(Exception):
    pass


def run_gh(args: list[str]) -> str:
    try:
        done = subprocess.run(["gh", *args], capture_output=True, text=True, timeout=60)
    except FileNotFoundError:
        raise GitHubError("gh 명령이 없어요.") from None
    except subprocess.TimeoutExpired:
        raise GitHubError("GitHub가 제때 답하지 않았어요.") from None
    if done.returncode:
        raise GitHubError((done.stderr.strip().splitlines() or ["알 수 없는 오류"])[0])
    return done.stdout


def _bounds(start: date, end: date) -> tuple[str, str]:
    """이 컴퓨터 시간대로 첫날 0시부터 마지막 날 23:59:59까지. 시간대가 없으면 GitHub는 UTC로 봐요."""
    first = datetime(start.year, start.month, start.day).astimezone()
    nxt = end + timedelta(days=1)
    last = (datetime(nxt.year, nxt.month, nxt.day) - timedelta(seconds=1)).astimezone()
    return first.isoformat(), last.isoformat()


def _count(login: str, start: date, end: date, gh: Callable[[list[str]], str]) -> tuple[Counter, Counter]:
    since, until = _bounds(start, end)
    query = f"user:{login} is:pr is:merged merged:{since}..{until}"
    out = gh(["api", "-X", "GET", "--paginate", "search/issues", "-f", f"q={query}", "-F", "per_page=100",
              "--jq", '(.total_count|tostring), (.items[].repository_url)'])
    lines = out.split()
    if lines and int(lines[0]) > SEARCH_LIMIT:
        raise GitHubError(f"PR이 {SEARCH_LIMIT}개를 넘어서 정확히 셀 수 없어요.")
    prs = Counter(x.rsplit("/", 1)[-1] for x in lines if not x.isdigit())
    out = gh(["api", "graphql", "--paginate", "-f", f"query={COMMITS_QUERY}", "-f", f"login={login}",
              "-f", f"since={since}", "-f", f"until={until}", "--jq",
              ".data.user.repositories.nodes[] | {name, n: (.defaultBranchRef.target.history.totalCount // 0)}"])
    commits = Counter({row["name"]: row["n"] for row in map(json.loads, out.splitlines()) if row["n"]})
    return prs, commits


def github_activity(
    now: tuple[date, date], prev: tuple[date, date], gh: Callable[[list[str]], str] = run_gh
) -> list[tuple[str, int, int, int, int]]:
    """(저장소, 이번 PR, 지난 PR, 이번 커밋, 지난 커밋). 두 달 모두 활동이 없는 저장소는 빼요."""
    login = gh(["api", "user", "--jq", ".login"]).strip()
    prs, commits = _count(login, *now, gh)
    prev_prs, prev_commits = _count(login, *prev, gh)
    rows = [
        (name, prs[name], prev_prs[name], commits[name], prev_commits[name])
        for name in {*prs, *commits, *prev_prs, *prev_commits}
    ]
    return sorted(rows, key=lambda r: (-r[1], -r[3], -r[2], -r[4], r[0]))
