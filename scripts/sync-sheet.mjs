// 구글 시트의 '기록'을 읽어 src/data/*.json 의 가격·확인 날짜·이력을 갱신합니다.
//
//   SHEET_URL=https://script.google.com/macros/s/.../exec node scripts/sync-sheet.mjs
//   (시험용) SHEET_JSON=기록.json node scripts/sync-sheet.mjs
//
// 규칙
// - 상품ID가 비어 있거나 사이트에 없는 줄은 건너뛰고 요약에 적습니다.
// - 같은 상품·같은 날짜가 여러 줄이면 가장 나중에 기록한 줄을 씁니다.
// - 가장 최근 날짜가 현재가(price, checkedAt)가 되고, 나머지는 history로 갑니다.
// - 사이트의 매수(count)와 다른 매수로 기록된 줄은 1매당 가격이 섞이지 않게 건너뜁니다.
//   (사이트 매수가 비어 있으면 기록된 매수를 채웁니다.)
import { readFile, writeFile, appendFile } from 'node:fs/promises';

const FILES = ['src/data/diapers.json', 'src/data/wipes.json'];

async function loadRows() {
  if (process.env.SHEET_JSON) return JSON.parse(await readFile(process.env.SHEET_JSON, 'utf8')).rows;
  const base = process.env.SHEET_URL;
  if (!base) {
    console.log('SHEET_URL이 없어 건너뜁니다. (GitHub 저장소 Settings > Secrets에 SHEET_URL을 넣으세요)');
    process.exit(0);
  }
  const res = await fetch(base + (base.includes('?') ? '&' : '?') + 'action=export', { redirect: 'follow' });
  if (!res.ok) throw new Error(`시트를 읽지 못했어요: HTTP ${res.status}`);
  const text = await res.text();
  try { return JSON.parse(text).rows; } catch {
    throw new Error('시트 응답이 JSON이 아니에요. Apps Script 배포의 "액세스 권한"이 "모든 사용자"인지 확인하세요.');
  }
}

const fmtVal = (v) => Array.isArray(v)
  ? `[${v.map(fmtVal).join(', ')}]`
  : v && typeof v === 'object'
    ? `{ ${Object.entries(v).map(([k, x]) => `${JSON.stringify(k)}: ${fmtVal(x)}`).join(', ')} }`
    : JSON.stringify(v);

function formatDataset(ds) {
  const head = Object.entries(ds).filter(([k]) => k !== 'products')
    .map(([k, v]) => `  ${JSON.stringify(k)}: ${JSON.stringify(v)}`);
  const prods = ds.products.map((p) => `    ${fmtVal(p)}`).join(',\n');
  return `{\n${head.join(',\n')},\n  "products": [\n${prods}\n  ]\n}\n`;
}

const rows = await loadRows();
const sets = await Promise.all(FILES.map(async (f) => ({ file: f, data: JSON.parse(await readFile(f, 'utf8')) })));
const byId = new Map();
for (const s of sets) for (const p of s.data.products) byId.set(p.id, { p, s });

const notes = [];
const fresh = new Map(); // id -> Map(date -> {price, recordedAt})
for (const r of rows) {
  const id = String(r.productId ?? '').trim();
  const date = String(r.date ?? '').slice(0, 10);
  const price = Number(r.price), count = Number(r.count);
  const label = `${date} ${r.title ?? ''}`.trim();
  if (!id) { notes.push(`상품ID 없음 (새 상품 후보): ${label} · ${price}원 · ${count}매`); continue; }
  const hit = byId.get(id);
  if (!hit) { notes.push(`사이트에 없는 상품ID "${id}": ${label}`); continue; }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !(price > 0)) { notes.push(`날짜나 가격이 이상한 줄: ${id} ${label}`); continue; }
  const { p } = hit;
  if (count > 0 && p.count && count !== p.count) {
    notes.push(`매수가 달라 건너뜀: ${id} 사이트 ${p.count}매 / 기록 ${count}매 (${date})`); continue;
  }
  if (!p.count && count > 0) p.count = count;
  const m = fresh.get(id) ?? new Map();
  const prev = m.get(date);
  if (!prev || String(r.recordedAt) >= String(prev.recordedAt)) m.set(date, { price, recordedAt: r.recordedAt });
  fresh.set(id, m);
}

const changed = [];
for (const [id, m] of fresh) {
  const { p } = byId.get(id);
  const all = new Map(p.history.map((h) => [h.date, h.price]));
  if (p.price != null && p.checkedAt) all.set(p.checkedAt, p.price);
  const before = JSON.stringify([p.price, p.checkedAt, p.history, p.count]);
  for (const [date, v] of m) all.set(date, v.price);
  const pts = [...all].map(([date, price]) => ({ date, price })).sort((a, b) => a.date.localeCompare(b.date));
  const last = pts.pop();
  p.price = last.price; p.checkedAt = last.date; p.history = pts;
  if (JSON.stringify([p.price, p.checkedAt, p.history, p.count]) !== before) {
    changed.push(`${id}: ${p.price.toLocaleString('ko-KR')}원 (${p.checkedAt}), 기록 ${pts.length + 1}개`);
  }
}

for (const s of sets) await writeFile(s.file, formatDataset(s.data));

const summary = [
  `## 시트 → 사이트 반영 결과`, '',
  `시트 기록 ${rows.length}줄, 바뀐 상품 ${changed.length}개`, '',
  ...(changed.length ? ['### 바뀐 상품', ...changed.map((c) => `- ${c}`), ''] : []),
  ...(notes.length ? ['### 확인이 필요한 줄', ...notes.map((n) => `- ${n}`)] : []),
].join('\n');
console.log(summary);
if (process.env.GITHUB_STEP_SUMMARY) await appendFile(process.env.GITHUB_STEP_SUMMARY, summary + '\n');
