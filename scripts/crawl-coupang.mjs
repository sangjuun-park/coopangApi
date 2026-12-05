// 쿠팡 검색 결과에서 기저귀 가격을 "천천히" 모아 별도 파일로 저장합니다. (참고용)
// - diapers.json 은 건드리지 않습니다. 결과는 data-crawl/coupang-날짜.json 에만 저장됩니다.
// - 상품당 8~15초 간격, 차단 페이지가 나오면 즉시 중단합니다. 우회는 하지 않습니다.
// - 쿠팡 약관은 자동 수집을 금지합니다. 개인 참고용으로, 적은 양만 돌리세요.
//
// 사용법 (본인 PC에서):
//   npm install --no-save playwright && npx playwright install chromium
//   node scripts/crawl-coupang.mjs            # 전체
//   node scripts/crawl-coupang.mjs pampers    # id에 'pampers'가 들어간 상품만
import { chromium } from 'playwright';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';

const TOP_N = 3; // 상품당 저장할 검색 결과 수
const filter = process.argv[2];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const wait = () => sleep(8000 + Math.random() * 7000);

const data = JSON.parse(readFileSync('src/data/diapers.json', 'utf8'));
const products = data.products.filter((p) => !filter || p.id.includes(filter));
if (!products.length) throw new Error('조건에 맞는 상품이 없어요: ' + filter);

const browser = await chromium.launch({ headless: false }); // 눈에 보이는 일반 브라우저
const page = await (await browser.newContext({ locale: 'ko-KR' })).newPage();

const results = [];
let blocked = false;

for (const p of products) {
  const q = `${p.brand} ${p.line} ${p.type} ${p.stage}단계 기저귀`;
  const url = `https://www.coupang.com/np/search?q=${encodeURIComponent(q)}`;
  console.log(`[${results.length + 1}/${products.length}] ${q}`);
  try {
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30000 });
    const title = await page.title();
    if (/denied|access|robot|captcha/i.test(title) || page.url().includes('captcha')) {
      blocked = true;
      break;
    }
    await page.waitForSelector('li.search-product', { timeout: 10000 });
    const items = await page.$$eval(
      'li.search-product',
      (els, n) =>
        els.slice(0, n).map((el) => ({
          name: el.querySelector('.name')?.textContent?.trim() ?? '',
          price: Number((el.querySelector('.price-value')?.textContent ?? '').replace(/[^\d]/g, '')) || null,
          url: el.querySelector('a')?.href ?? '',
        })),
      TOP_N,
    );
    // 이름에서 "102매" 같은 전체 매수 후보를 뽑아 둡니다. (사람이 확인 필요)
    for (const it of items) {
      const m = it.name.match(/(\d[\d,]*)\s*매/g);
      it.countGuess = m ? m.map((s) => Number(s.replace(/[^\d]/g, ''))) : [];
    }
    results.push({ id: p.id, query: q, items });
  } catch (e) {
    console.log('  결과를 읽지 못했어요(차단되었거나 화면 구조가 달라졌을 수 있어요):', e.message);
    results.push({ id: p.id, query: q, items: [], error: e.message });
    if (results.filter((r) => r.error).length >= 2) { blocked = true; break; }
  }
  await wait();
}

await browser.close();
mkdirSync('data-crawl', { recursive: true });
const day = new Date().toISOString().slice(0, 10);
const out = `data-crawl/coupang-${day}.json`;
writeFileSync(out, JSON.stringify({ crawledAt: new Date().toISOString(), results }, null, 2));
console.log(`${results.length}개 저장: ${out}`);
if (blocked) console.log('차단/연속 오류가 감지되어 중단했어요. 시간을 두고 다시 시도하세요.');
