// CI 전용: 알림 메일 미리보기 HTML 을 휴대폰 폭으로 찍는다 (PR 미리보기 워크플로에서만 사용).
//   node scripts/ci/screenshot_email.mjs scripts/out/alert_preview.html scripts/out
//   - apple.png: 웹 글꼴(픽셀 글꼴)을 불러오는 메일 앱 기준 (애플 메일·iOS)
//   - gmail.png: 웹 글꼴을 막는 메일 앱 기준 (Gmail·네이버 메일은 고정폭 글꼴로 대신 보임)
import path from 'node:path';
import { chromium } from 'playwright';

const [, , htmlPath, outDir] = process.argv;
const url = `file://${path.resolve(htmlPath)}`;
const browser = await chromium.launch();
for (const [name, blockFonts] of [['apple', false], ['gmail', true]]) {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  if (blockFonts) await page.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
  await page.goto(url, { waitUntil: 'networkidle' });
  await page.screenshot({ path: path.join(outDir, `${name}.png`), fullPage: true });
  await page.close();
}
await browser.close();
console.log('미리보기 이미지 저장 완료');
