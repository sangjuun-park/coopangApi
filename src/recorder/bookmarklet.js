// 한장값 원클릭 기록 버튼 (북마클릿)
//
// 지켜야 할 것:
// - 지금 사람이 보고 있는 쿠팡 상품 페이지 하나의 화면만 읽습니다.
// - 다른 쿠팡 페이지를 불러오거나, 자동으로 넘기거나, 예약 실행하지 않습니다.
// - 밖으로 보내는 요청은 사람이 [시트에 저장]을 누를 때 내 구글 시트로 가는 한 번뿐입니다.
//
// 설치 페이지(src/pages/recorder.astro)가 이 함수를 (CFG)로 감싸 북마크 주소로 만듭니다.
// CFG = { endpoint, key, products: [{ id, cat, name, brand, line, type, stage, count }] }
(function (CFG) {
  var HOST_ID = 'hanjang-recorder';
  var old = document.getElementById(HOST_ID);
  if (old) { old.remove(); return; }

  // ---------- 1. 화면에서 읽기 ----------
  function clean(s) { return String(s || '').replace(/\s+/g, ' ').trim(); }
  function firstText(sels) {
    for (var i = 0; i < sels.length; i++) {
      var el = null;
      try { el = document.querySelector(sels[i]); } catch (e) {}
      if (!el) continue;
      var t = clean(el.getAttribute && el.getAttribute('content') || el.textContent);
      if (t) return t;
    }
    return '';
  }
  function toWon(s) {
    var m = String(s || '').replace(/,/g, '').match(/\d{3,9}/);
    return m ? parseInt(m[0], 10) : null;
  }
  function ldProduct() {
    var list = document.querySelectorAll('script[type="application/ld+json"]');
    for (var i = 0; i < list.length; i++) {
      try {
        var d = JSON.parse(list[i].textContent);
        var arr = [].concat(d, (d && d['@graph']) || []);
        for (var j = 0; j < arr.length; j++) {
          if (arr[j] && /Product/.test(String(arr[j]['@type']))) return arr[j];
        }
      } catch (e) {}
    }
    return null;
  }
  var ld = ldProduct();

  var title = firstText([
    'h1.product-title', '.product-title', '.prod-buy-header__title', 'h2.prod-buy-header__title',
    '[class*="ProductTitle"]', '[class*="product-title"]'
  ]) || clean(ld && ld.name) || firstText(['meta[property="og:title"]']) ||
    clean(document.title.replace(/\s*[-|]\s*쿠팡.*$/, ''));

  var option = firstText([
    '.prod-option__selected-container .value', '.prod-option__selected .value',
    '.prod-option__item.selected .title', '.option-picker-select [aria-selected="true"]',
    '[class*="option"] [aria-selected="true"]', '[class*="option"] .selected'
  ]);
  if (option && title.indexOf(option) >= 0) option = '';

  // 가격 후보를 모두 모아 보여 주고, 사람이 고르게 합니다.
  var prices = [];
  function addPrice(label, value) {
    if (!value || value < 100) return;
    for (var i = 0; i < prices.length; i++) if (prices[i].value === value) return;
    prices.push({ label: label, value: value });
  }
  addPrice('판매가', toWon(firstText([
    '.prod-sale-price .total-price strong', '.prod-price .total-price strong',
    '.final-price .price-amount', '.price-amount.final-price-amount',
    '[class*="final-price"] [class*="price-amount"]', '[class*="sales-price"] [class*="price-amount"]',
    '.total-price strong'
  ])));
  var offers = ld && ld.offers;
  if (offers) addPrice('판매가', toWon([].concat(offers)[0].price || [].concat(offers)[0].lowPrice));
  addPrice('판매가', toWon(firstText(['meta[property="product:price:amount"]', 'meta[property="og:price:amount"]'])));
  addPrice('쿠폰·와우가', toWon(firstText(['.prod-coupon-price .total-price strong', '[class*="coupon-price"] [class*="price-amount"]'])));
  if (!prices.length) {
    // 셀렉터가 모두 바뀐 경우: 화면 위쪽에서 "12,345원" 모양 중 글자가 가장 큰 것
    var best = null, nodes = document.querySelectorAll('strong, span, div, em');
    for (var n = 0; n < nodes.length && n < 6000; n++) {
      var el = nodes[n];
      if (el.children.length > 2) continue;
      var t = clean(el.textContent);
      if (!/^[\d,]{3,11}\s*원?$/.test(t)) continue;
      var r = el.getBoundingClientRect();
      if (!r.width || r.top + window.scrollY > 1600) continue;
      var size = parseFloat(getComputedStyle(el).fontSize) || 0;
      if (!best || size > best.size) best = { size: size, value: toWon(t) };
    }
    if (best) addPrice('화면에서 찾은 가격', best.value);
  }

  // "(10매당 1,234원)" 같은 쿠팡 단위가격 표시. 매수 검산에 씁니다.
  var unitHint = null;
  var unitText = firstText(['.unit-price', '[class*="unit-price"]', '.prod-sale-price .unit-price']);
  var um = (unitText || '').replace(/,/g, '').match(/(\d+)\s*매당\s*(\d+(?:\.\d+)?)\s*원/);
  if (!um) {
    var body = (document.body.innerText || '').slice(0, 20000).replace(/,/g, '');
    um = body.match(/\(\s*(\d+)\s*매당\s*(\d+(?:\.\d+)?)\s*원\s*\)/);
  }
  if (um) unitHint = { per: parseInt(um[1], 10), won: parseFloat(um[2]) };

  // ---------- 2. 매수 세기 ----------
  function parseCount(s) {
    s = String(s || '').replace(/(\d),(?=\d{3})/g, '$1').replace(/[×xX＊*]/g, ' x ');
    var m = s.match(/총\s*(\d+)\s*매/);
    if (m) return { count: +m[1], how: '총 ' + m[1] + '매' };
    var PACK = '(팩|개입|개|박스|봉|세트|set|SET|EA|ea|롤|입)';
    m = s.match(new RegExp('(\\d+)\\s*매\\s*[,\\s]*(?:x\\s*)?(\\d+)\\s*' + PACK + '(?:\\s*[,\\s]*(?:x\\s*)?(\\d+)\\s*(박스|세트|묶음))?'));
    if (m) {
      var c = +m[1] * +m[2] * (m[5] ? +m[5] : 1);
      return { count: c, how: m[1] + '매 × ' + m[2] + m[3] + (m[5] ? ' × ' + m[5] + m[6] : '') };
    }
    m = s.match(new RegExp('(\\d+)\\s*' + PACK + '\\s*[,\\s]*(?:x\\s*)?(\\d+)\\s*매'));
    if (m) return { count: +m[1] * +m[3], how: m[1] + m[2] + ' × ' + m[3] + '매' };
    var all = s.match(/(\d+)\s*매/g);
    if (all && all.length === 1) {
      var one = +all[0].replace(/\D/g, '');
      return { count: one, how: one + '매 (팩 수 표시 없음)' };
    }
    return null;
  }
  var parsed = parseCount(option + ' ' + title) || parseCount(title);
  var basePrice = prices.length ? prices[0].value : null;
  var fromUnit = null;
  if (unitHint && basePrice) {
    var est = basePrice * unitHint.per / unitHint.won;
    if (Math.abs(est - Math.round(est)) / est < 0.02) fromUnit = Math.round(est);
  }
  var warn = '';
  if (!parsed && fromUnit) { parsed = { count: fromUnit, how: '쿠팡 단위가격(' + unitHint.per + '매당 ' + unitHint.won + '원)으로 계산' }; }
  if (!parsed) warn = '매수를 못 찾았어요. 상품명을 보고 전체 매수(팩 수 × 팩당 매수)를 직접 적어 주세요.';
  else if (fromUnit && fromUnit !== parsed.count) warn = '상품명으로 센 매수(' + parsed.count + ')와 쿠팡 단위가격으로 계산한 매수(' + fromUnit + ')가 달라요. 확인해 주세요.';

  // ---------- 3. 우리 사이트 상품 맞추기 ----------
  var hay = (title + ' ' + option).replace(/\s/g, '');
  function score(p) {
    var sc = 0;
    if (p.brand && hay.indexOf(p.brand.replace(/\s/g, '')) >= 0) sc += 4; else return 0;
    if (p.line && hay.indexOf(p.line.replace(/\s/g, '')) >= 0) sc += 3;
    if (p.type && hay.indexOf(p.type.replace(/형$/, '')) >= 0) sc += 2;
    if (p.stage && hay.indexOf(p.stage + '단계') >= 0) sc += 2;
    if (p.count && parsed && p.count === parsed.count) sc += 1;
    return sc;
  }
  var guess = '', bestSc = 0;
  CFG.products.forEach(function (p) { var s = score(p); if (s > bestSc) { bestSc = s; guess = p.id; } });

  // ---------- 4. 패널 ----------
  var pad = function (n) { return (n < 10 ? '0' : '') + n; };
  var d = new Date();
  var today = d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  var pageUrl = location.href.split('#')[0];
  var onCoupang = /(^|\.)coupang\.com$/.test(location.hostname);

  var host = document.createElement('div');
  host.id = HOST_ID;
  host.style.cssText = 'position:fixed;top:12px;right:12px;z-index:2147483647;';
  var root = host.attachShadow ? host.attachShadow({ mode: 'open' }) : host;
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  var cats = {};
  CFG.products.forEach(function (p) { (cats[p.cat] = cats[p.cat] || []).push(p); });
  var opts = '<option value="">목록에 없는 상품 (새 상품으로 기록)</option>';
  Object.keys(cats).forEach(function (c) {
    opts += '<optgroup label="' + esc(c) + '">' + cats[c].map(function (p) {
      return '<option value="' + esc(p.id) + '"' + (p.id === guess ? ' selected' : '') + '>' + esc(p.name) + '</option>';
    }).join('') + '</optgroup>';
  });
  var chips = prices.map(function (p, i) {
    return '<button type="button" class="chip" data-v="' + p.value + '">' + esc(p.label) + ' ' + p.value.toLocaleString('ko-KR') + '원</button>';
  }).join('');

  root.innerHTML =
    '<style>' +
    ':host,*{box-sizing:border-box;font-family:-apple-system,"Apple SD Gothic Neo","Malgun Gothic",sans-serif}' +
    '.box{width:340px;max-height:92vh;overflow:auto;background:#fff;color:#111;border:2px solid #111;border-radius:12px;box-shadow:0 8px 30px rgba(0,0,0,.25);padding:14px;font-size:14px;line-height:1.45}' +
    'h2{font-size:16px;margin:0 0 8px;display:flex;justify-content:space-between;align-items:center}' +
    'label{display:block;font-weight:600;margin:10px 0 4px}' +
    'input,select{width:100%;padding:7px 8px;border:1px solid #999;border-radius:6px;font-size:14px}' +
    '.t{font-size:12px;color:#444;background:#f4f4f4;border-radius:6px;padding:6px 8px;word-break:keep-all}' +
    '.hint{font-size:12px;color:#555;margin-top:3px}.warn{font-size:13px;color:#b00020;background:#fff0f0;border-radius:6px;padding:6px 8px;margin-top:6px}' +
    '.chip{font-size:12px;border:1px solid #999;background:#fafafa;border-radius:99px;padding:3px 8px;margin:4px 4px 0 0;cursor:pointer}' +
    '.unit{font-size:15px;font-weight:700;margin-top:10px}' +
    '.row{display:flex;gap:8px;margin-top:12px}.row button{flex:1;padding:9px;border-radius:8px;border:1px solid #111;font-size:14px;cursor:pointer;background:#fff}' +
    '.save{background:#111 !important;color:#fff}.x{border:0;background:none;font-size:20px;cursor:pointer;line-height:1}' +
    '.msg{margin-top:8px;font-size:13px}' +
    '</style>' +
    '<div class="box" role="dialog" aria-label="한장값 가격 기록">' +
    '<h2>한장값 가격 기록 <button class="x" title="닫기">×</button></h2>' +
    (onCoupang ? '' : '<div class="warn">쿠팡 상품 페이지가 아닌 것 같아요. 쿠팡 상품 페이지에서 눌러 주세요.</div>') +
    '<div class="t">' + esc(title || '(상품명을 못 찾았어요)') + (option ? '<br>옵션: ' + esc(option) : '') + '</div>' +
    '<label>우리 사이트의 어떤 상품인가요?</label><select name="pid">' + opts + '</select>' +
    '<div class="hint">' + (guess ? '상품명으로 짐작해서 골라 뒀어요. 맞는지 확인해 주세요.' : '자동으로 못 골랐어요. 직접 골라 주세요.') + '</div>' +
    '<label>가격 (원)</label><input name="price" inputmode="numeric" value="' + (basePrice || '') + '">' +
    (chips ? '<div>' + chips + '</div>' : '<div class="warn">가격을 못 찾았어요. 화면에 보이는 판매가를 적어 주세요.</div>') +
    '<div class="hint">사이트 기준은 쿠폰·와우 할인을 뺀 판매가예요.</div>' +
    '<label>전체 매수</label><input name="count" inputmode="numeric" value="' + (parsed ? parsed.count : '') + '">' +
    (parsed ? '<div class="hint">셈: ' + esc(parsed.how) + '</div>' : '') +
    (warn ? '<div class="warn">' + esc(warn) + '</div>' : '') +
    '<label>확인 날짜</label><input name="date" type="date" value="' + today + '">' +
    '<div class="unit"></div>' +
    '<div class="row"><button class="save" type="button">시트에 저장</button><button class="copy" type="button">복사</button></div>' +
    '<div class="msg" aria-live="polite"></div>' +
    '</div>';
  document.body.appendChild(host);

  function $(s) { return root.querySelector(s); }
  function num(s) { var v = parseInt(String(s).replace(/[^\d]/g, ''), 10); return isNaN(v) ? null : v; }
  function updateUnit() {
    var p = num($('[name=price]').value), c = num($('[name=count]').value);
    $('.unit').textContent = p && c ? '1매당 ' + (p / c).toLocaleString('ko-KR', { maximumFractionDigits: 1 }) + '원' : '';
  }
  updateUnit();
  $('[name=price]').addEventListener('input', updateUnit);
  $('[name=count]').addEventListener('input', updateUnit);
  Array.prototype.forEach.call(root.querySelectorAll('.chip'), function (b) {
    b.addEventListener('click', function () { $('[name=price]').value = b.getAttribute('data-v'); updateUnit(); });
  });
  function close() { host.remove(); document.removeEventListener('keydown', onKey, true); }
  function onKey(e) { if (e.key === 'Escape') close(); }
  document.addEventListener('keydown', onKey, true);
  $('.x').addEventListener('click', close);

  function record() {
    var sel = $('[name=pid]');
    var p = CFG.products.filter(function (x) { return x.id === sel.value; })[0];
    return {
      key: CFG.key, date: $('[name=date]').value, productId: sel.value, category: p ? p.cat : '',
      title: title, option: option, price: num($('[name=price]').value) || '',
      count: num($('[name=count]').value) || '', url: pageUrl
    };
  }
  function msg(t, bad) { var m = $('.msg'); m.textContent = t; m.style.color = bad ? '#b00020' : '#0a6b2e'; }

  $('.copy').addEventListener('click', function () {
    var r = record();
    var line = [r.date, r.category, r.productId, r.title, r.option, r.price, r.count, r.url].join('\t');
    (navigator.clipboard ? navigator.clipboard.writeText(line) : Promise.reject())
      .then(function () { msg('복사했어요. 구글 시트 빈 줄에 붙여 넣으면 돼요.'); },
            function () { window.prompt('아래 내용을 복사하세요', line); });
  });

  $('.save').addEventListener('click', function () {
    var r = record();
    if (!r.price) return msg('가격을 적어 주세요.', true);
    if (!r.count) return msg('전체 매수를 적어 주세요.', true);
    if (!CFG.endpoint) return msg('저장할 시트 주소가 없어요. 설치 페이지에서 버튼을 다시 만들어 주세요. 지금은 [복사]를 쓰세요.', true);
    var q = Object.keys(r).map(function (k) { return encodeURIComponent(k) + '=' + encodeURIComponent(r[k]); }).join('&');
    var url = CFG.endpoint + (CFG.endpoint.indexOf('?') >= 0 ? '&' : '?') + q;
    var btn = $('.save'); btn.disabled = true; msg('저장하는 중…');
    function popup() {
      var w = window.open(url, 'hanjang_save', 'width=420,height=260');
      if (w) msg('작은 창에서 저장 결과를 확인하고 닫아 주세요.');
      else msg('저장 창이 막혔어요. 주소창 오른쪽의 팝업 차단을 풀거나 [복사]를 쓰세요.', true);
      btn.disabled = false;
    }
    try {
      fetch(url, { method: 'GET', mode: 'no-cors', credentials: 'omit' })
        .then(function () { msg('시트에 저장했어요. (' + r.date + ', ' + Number(r.price).toLocaleString('ko-KR') + '원, ' + r.count + '매)'); btn.textContent = '저장됨 ✓'; },
              popup);
    } catch (e) { popup(); }
  });
})
