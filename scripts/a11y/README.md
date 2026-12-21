# 접근성 검사

가짜 데이터로 띄운 웹을 axe-core로 검사해요. 로컬 모드(`VAULT_LOCAL=1`)나 실제 통계로는 돌리지 않아요.

```bash
cd web
npm run build
npx next start -p 3100 &                  # 서버만 뒤에서 돌려요
until curl -s localhost:3100 >/dev/null; do sleep 1; done
node ../scripts/a11y/check.js             # Playwright 필요. 경고가 있으면 종료 코드 1
kill %1
```

- 검사 화면: `/`, `/dashboard`, `/notes`, 거른 노트 목록(분야·태그·분류), `/ask`, `/about`, 없는 주소(`/no-such-page`, 404가 떠야 맞아요). 라이트·다크, 1100px·375px에서 '표로 보기'를 펼친 채로 봐요. `PAGES=/,/dashboard` 로 바꿀 수 있어요.
- 다른 주소는 `BASE_URL` 로 넘겨요.
- 마우스를 올렸을 때만 보이는 말풍선 같은 상태는 검사하지 않아요. 화면을 바꾼 PR에서는 함께 돌려 보는 걸 권해요.
