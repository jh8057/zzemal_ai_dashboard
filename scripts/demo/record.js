// 데모 GIF 녹화: 가짜 데이터로 띄운 웹(npm run build && npx next start -p 3100)을 둘러보며 영상을 남겨요.
// GIF 변환은 scripts/demo/README.md 를 봐요. 실제 보관함 통계(로컬 모드)로는 녹화하지 않아요.
const { chromium } = require('playwright');
const BASE = process.env.BASE_URL || 'http://localhost:3100';
(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1100, height: 720 }, recordVideo: { dir: process.env.OUT_DIR || 'demo-video', size: { width: 1100, height: 720 } }, locale: 'ko-KR', colorScheme: 'light' });
  const page = await ctx.newPage();
  const w = (ms) => page.waitForTimeout(ms);
  const scroll = async (dy, steps = 14) => { for (let i = 0; i < steps; i++) { await page.mouse.wheel(0, dy / steps); await w(55); } };
  await page.goto(BASE + '/');
  await page.mouse.move(550, 360);
  await w(2500);
  await scroll(450); await w(1500);
  await page.locator('nav a[href="/dashboard"]').first().click();
  await page.waitForURL('**/dashboard'); await w(2200);
  await scroll(520); await w(1800);   // hero
  await scroll(560); await w(1800);   // weekly + monthly
  const preset = page.getByRole('button', { name: /최근 3개월/ });
  await preset.first().scrollIntoViewIfNeeded(); await w(500); await preset.first().click(); await w(1500);
  await scroll(420); await w(1500);
  // 언제 썼나 막대에 마우스
  const bar = page.locator('.month').first();
  if (await bar.count()) { const bb = await bar.boundingBox(); if (bb) { await page.mouse.move(bb.x + bb.width/2, bb.y + bb.height - 40, { steps: 10 }); await w(1500); } }
  await scroll(650); await w(1600);   // moods / topic flow
  await scroll(650); await w(1600);   // topic flow / weekly trends
  const all = page.getByRole('button', { name: /^전체/ });
  await all.first().scrollIntoViewIfNeeded(); await w(400); await all.first().click(); await w(1200);
  await page.locator('#topic-flow').scrollIntoViewIfNeeded(); await w(1500);
  const cell = page.locator('#topic-flow .wt-col').nth(1);
  const cb = await cell.boundingBox(); await page.mouse.move(cb.x + cb.width/2, cb.y + cb.height - 8, { steps: 10 }); await w(1500);
  await cell.click(); await page.waitForURL('**/notes**'); await w(2500);
  // 다크 모드
  const tg = page.locator('.theme-toggle:visible').first();
  for (let i = 0; i < 3 && !/어둡/.test((await tg.getAttribute('title')) || ''); i++) { await tg.click(); await w(700); }
  const label = await tg.getAttribute('title');
  await page.goto(BASE + '/dashboard'); await w(1800);
  await scroll(1700, 24); await w(1600);
  await scroll(900); await w(1800);
  await ctx.close(); await browser.close();
  console.log('끝난 테마:', label);
})();
