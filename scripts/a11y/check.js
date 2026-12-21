// 접근성 검사: 가짜 데이터로 띄운 웹(npm run build && npx next start -p 3100)의 주요 화면을
// 라이트·다크 모드에서 axe-core로 검사해요. 경고가 하나라도 있으면 종료 코드 1.
// 실제 보관함 통계(로컬 모드)로는 돌리지 않아요. web/ 안에서 실행해요: node ../scripts/a11y/check.js
const fs = require('fs');
// 스크립트 자리가 아니라 실행한 폴더(web/)의 node_modules에서 먼저 찾고, 없으면 전역 설치를 써요.
const fromCwd = (name) => {
  try {
    return require(require.resolve(name, { paths: [process.cwd()] }));
  } catch {
    return require(name);
  }
};
const { chromium } = fromCwd('playwright');

const BASE = process.env.BASE_URL || 'http://localhost:3100';
// 노트 목록은 거른 화면(분야·태그·분류)도 봐요. 없는 주소는 404 화면이 제대로 뜨는지도 봐요.
const PAGES = (
  process.env.PAGES ||
  '/,/dashboard,/notes,/notes?area=AI%20%EC%97%90%EC%9D%B4%EC%A0%84%ED%8A%B8,/notes?tag=rag,/notes?level=private,/ask,/about,/no-such-page'
).split(',');
// 일부러 없는 주소: 200이 아니라 404여야 맞아요.
const expectedStatus = (path) => (path.startsWith('/no-such-') ? 404 : 200);
// axe-core 는 eslint-config-next 를 통해 web/node_modules 에 들어 있어요.
const axePath = require.resolve('axe-core/axe.min.js', { paths: [process.cwd()] });
const axeSource = fs.readFileSync(axePath, 'utf8');

(async () => {
  const browser = await chromium.launch();
  let total = 0;
  // 넓은 화면과 휴대폰 폭(375px), 라이트·다크를 모두 봐요.
  for (const [scheme, width] of [['light', 1100], ['dark', 1100], ['light', 375], ['dark', 375]]) {
    const page = await browser.newPage({ colorScheme: scheme, viewport: { width, height: 900 } });
    for (const path of PAGES) {
      const res = await page.goto(BASE + path);
      if (!res || res.status() !== expectedStatus(path)) {
        console.log(`${scheme} ${width}px ${path}: 열리지 않아요 (${res ? res.status() : '응답 없음'})`);
        total++;
        continue;
      }
      // 접힌 "표로 보기"도 펼쳐서 검사해요.
      await page.evaluate(() => document.querySelectorAll('details').forEach((d) => (d.open = true)));
      await page.addScriptTag({ content: axeSource });
      const violations = await page.evaluate(async () =>
        (await window.axe.run(document, { resultTypes: ['violations'] })).violations.map((v) => ({
          id: v.id,
          impact: v.impact,
          help: v.help,
          targets: v.nodes.slice(0, 3).map((n) => n.target.join(' ')),
          count: v.nodes.length,
        })),
      );
      for (const v of violations) {
        console.log(`${scheme} ${width}px ${path}: [${v.impact}] ${v.id} (${v.count}곳) ${v.help}`);
        for (const t of v.targets) console.log(`    ${t}`);
      }
      if (violations.length === 0) console.log(`${scheme} ${width}px ${path}: 통과`);
      total += violations.length;
    }
    await page.close();
  }
  await browser.close();
  console.log(total === 0 ? '접근성 경고 없음' : `접근성 경고 ${total}건`);
  process.exit(total === 0 ? 0 : 1);
})();
