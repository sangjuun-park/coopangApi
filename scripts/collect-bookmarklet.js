// 열어 둔 상품 페이지에서 이름·가격·매수 후보를 뽑아 브라우저에 쌓아 두는 북마클릿 원본입니다.
// 사용: 이 파일 내용을 북마크 URL 앞에 "javascript:" 를 붙여 저장 → 상품 페이지에서 클릭.
//       쌓인 목록을 JSON으로 복사하려면 아무 페이지에서나 콘솔에 window.__collectExport() 실행
//       (또는 북마클릿을 Shift+클릭하면 복사됩니다).
(() => {
  const KEY = '__price_collect__';
  const load = () => JSON.parse(localStorage.getItem(KEY) || '{}');
  const all = load();
  const txt = (s) => document.querySelector(s)?.textContent?.trim() || '';
  const meta = (p) => document.querySelector(`meta[property="${p}"],meta[name="${p}"]`)?.content || '';
  const num = (s) => Number(String(s).replace(/[^\d]/g, '')) || null;

  // 1) JSON-LD(Product) → 2) og/meta → 3) 사이트별 선택자 순으로 시도
  let name = '', price = null;
  for (const el of document.querySelectorAll('script[type="application/ld+json"]')) {
    try {
      const j = JSON.parse(el.textContent);
      const p = [].concat(j, j['@graph'] || []).find((x) => x && x['@type'] === 'Product');
      if (p) { name = p.name; const o = [].concat(p.offers || [])[0]; price = num(o?.price ?? o?.lowPrice); break; }
    } catch {}
  }
  name ||= meta('og:title') || document.title;
  price ??= num(meta('product:price:amount') || meta('og:price:amount'));
  price ??= num(txt('.total-price strong') || txt('.prod-sale-price .total-price') || txt('.lowest_price .price') || txt('.price_sect .price'));

  const counts = (name.match(/\d[\d,]*\s*매/g) || []).map(num);
  const url = location.origin + location.pathname;
  all[url] = { host: location.host, name, price, countGuess: counts, url, savedAt: new Date().toISOString() };
  localStorage.setItem(KEY, JSON.stringify(all));

  if (event && event.shiftKey) {
    navigator.clipboard.writeText(JSON.stringify(Object.values(all), null, 2));
    alert(`${Object.keys(all).length}건을 클립보드에 복사했어요.`);
  } else {
    alert(`저장됨 (${Object.keys(all).length}건)\n${name}\n가격: ${price ?? '못 찾음 — 직접 확인'}\n매수 후보: ${counts.join(', ') || '없음'}`);
  }
  window.__collectExport = () => navigator.clipboard.writeText(JSON.stringify(Object.values(load()), null, 2));
})();
