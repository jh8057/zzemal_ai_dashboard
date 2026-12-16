# 데모 GIF 다시 만들기

가짜 데이터로만 녹화해요. 로컬 모드(`VAULT_LOCAL=1`)나 실제 통계로는 녹화하지 않아요.

```bash
cd web
npm run build
npx next start -p 3100 &                  # 서버만 뒤에서 돌려요
until curl -s localhost:3100 >/dev/null; do sleep 1; done
node ../scripts/demo/record.js            # web/demo-video/*.webm 이 생겨요 (Playwright 필요)
V=$(ls demo-video/*.webm)
ffmpeg -i "$V" -vf "fps=5,scale=760:-1:flags=lanczos,palettegen=max_colors=96:stats_mode=diff" pal.png
ffmpeg -i "$V" -i pal.png -lavfi "fps=5,scale=760:-1:flags=lanczos[x];[x][1:v]paletteuse=dither=none:diff_mode=rectangle" ../docs/demo.gif
kill %1                                   # 녹화가 끝나면 서버를 멈춰요
```

명령은 모두 `web/` 안에서 차례로 실행해요.

순서: 소개 첫 화면 → 대시보드(지금 할 일, 공개 단계, 이번 주·이번 달, 기간 필터, 언제 썼나, 주제 흐름) → 주제 흐름 칸을 눌러 노트 목록 → 다크 모드로 대시보드.
