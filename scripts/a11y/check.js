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
const PAGES = (process.env.PAGES || '/,/dashboard,/notes,/ask,/about').split(',');
// axe-core 는 eslint-config-next 를 통해 web/node_modules 에 들어 있어요.
const axePath = require.resolve('axe-core/axe.min.js', { paths: [process.cwd()] });
const axeSource = fs.readFileSync(axePath, 'utf8');

(async () => {
  const browser = await chromium.launch();
  let total = 0;
  for (const scheme of ['light', 'dark']) {
    const page = await browser.newPage({ colorScheme: scheme, viewport: { width: 1100, height: 900 } });
    for (const path of PAGES) {
      const res = await page.goto(BASE + path);
      if (!res || res.status() !== 200) {
        console.log(`${scheme} ${path}: 열리지 않아요 (${res ? res.status() : '응답 없음'})`);
        total++;
        continue;
      }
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
        console.log(`${scheme} ${path}: [${v.impact}] ${v.id} (${v.count}곳) ${v.help}`);
        for (const t of v.targets) console.log(`    ${t}`);
      }
      if (violations.length === 0) console.log(`${scheme} ${path}: 통과`);
      total += violations.length;
    }
    await page.close();
  }
  await browser.close();
  console.log(total === 0 ? '접근성 경고 없음' : `접근성 경고 ${total}건`);
  process.exit(total === 0 ? 0 : 1);
})();
