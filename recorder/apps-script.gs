/**
 * 한장값 가격 기록 시트 (구글 Apps Script)
 *
 * 하는 일
 *  1) 기록 버튼이 보낸 가격 한 줄을 '기록' 탭에 붙입니다.
 *  2) ?action=export 로 부르면 기록 전체를 JSON으로 돌려줍니다.
 *     (GitHub가 하루 한 번 이걸 읽어 사이트 데이터에 반영합니다.)
 *
 * 설치는 사이트의 /recorder/ 페이지 안내를 따르세요.
 * 바꿀 곳은 아래 KEY 한 줄뿐입니다.
 */

// ▼ 아무도 모를 비밀번호로 바꾸세요. (영문·숫자 10자 이상 권장) 설치 페이지에도 똑같이 적습니다.
const KEY = '여기에-비밀번호를-적으세요';

const SHEET_NAME = '기록';
const HEADERS = ['기록시각', '확인날짜', '카테고리', '상품ID', '쿠팡 상품명', '옵션', '가격', '매수', '1매당', '쿠팡 주소'];
const FIELDS = ['recordedAt', 'date', 'category', 'productId', 'title', 'option', 'price', 'count', 'unit', 'url'];

function sheet_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(SHEET_NAME);
  if (!sh) {
    sh = ss.insertSheet(SHEET_NAME);
    sh.appendRow(HEADERS);
    sh.setFrozenRows(1);
    sh.getRange('B:B').setNumberFormat('@'); // 날짜를 글자 그대로 둡니다
  }
  return sh;
}

function doGet(e) { return handle_(e); }
function doPost(e) { return handle_(e); }

function handle_(e) {
  const p = (e && e.parameter) || {};
  if (p.action === 'export') return exportRows_();

  if (KEY.indexOf('여기에') === 0) return page_('아직 비밀번호(KEY)를 바꾸지 않았어요. Apps Script의 KEY 줄을 고친 뒤 새 버전으로 다시 배포해 주세요.', false);
  if (p.key !== KEY) return page_('비밀번호가 맞지 않아요. 설치 페이지에서 버튼을 다시 만들어 주세요.', false);

  const price = Number(p.price), count = Number(p.count);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(p.date || '') || !(price > 0) || !(count > 0)) {
    return page_('날짜·가격·매수 중 빈 칸이 있어요. 다시 시도해 주세요.', false);
  }
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const sh = sheet_();
    const now = Utilities.formatDate(new Date(), 'Asia/Seoul', 'yyyy-MM-dd HH:mm:ss');
    sh.appendRow([now, p.date, p.category || '', p.productId || '', p.title || '', p.option || '', price, count, '', p.url || '']);
    // 1매당은 수식으로 둡니다. 시트에서 매수를 고치면 같이 바뀝니다.
    sh.getRange(sh.getLastRow(), 9).setFormulaR1C1('=IFERROR(ROUND(RC[-2]/RC[-1],1),"")');
  } finally {
    lock.releaseLock();
  }
  return page_('저장했어요. ' + p.date + ' · ' + price.toLocaleString() + '원 · ' + count + '매', true);
}

function exportRows_() {
  const sh = sheet_();
  const values = sh.getDataRange().getValues().slice(1);
  const rows = values.map(function (r) {
    const o = {};
    FIELDS.forEach(function (f, i) {
      let v = r[i];
      if (v instanceof Date) v = Utilities.formatDate(v, 'Asia/Seoul', f === 'recordedAt' ? 'yyyy-MM-dd HH:mm:ss' : 'yyyy-MM-dd');
      o[f] = v;
    });
    return o;
  });
  return ContentService.createTextOutput(JSON.stringify({ rows: rows }))
    .setMimeType(ContentService.MimeType.JSON);
}

function page_(text, ok) {
  const html = '<meta name="viewport" content="width=device-width">' +
    '<div style="font:16px sans-serif;padding:24px;color:' + (ok ? '#0a6b2e' : '#b00020') + '">' +
    (ok ? '✓ ' : '! ') + text + '<br><br><span style="color:#555;font-size:14px">이 창은 닫아도 돼요.</span></div>';
  return HtmlService.createHtmlOutput(html).setTitle('한장값 기록');
}
