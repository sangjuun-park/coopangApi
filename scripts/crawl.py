#!/usr/bin/env python3
"""기저귀 가격을 다나와·쿠팡 검색 결과에서 천천히 모아 JSON/CSV로 저장합니다. (본인 PC에서 실행, 참고용)

- src/data/diapers.json 의 상품 목록을 읽고, 결과는 data-crawl/ 에만 저장합니다. (원본은 수정 안 함)
- 요청 간격 8~15초. 차단 페이지(Access Denied/캡차)가 보이면 그 사이트는 즉시 중단합니다. 우회하지 않습니다.
- 사이트 약관은 자동 수집을 제한할 수 있습니다. 적은 양만, 개인 참고용으로 쓰세요.

화면 구조(클래스 이름)에 기대지 않습니다. 브랜드명이 들어간 상품명 링크를 찾고,
그 링크를 감싼 상품 칸의 글자에서 가격·매수·1매당 가격을 읽습니다.
그래서 사이트가 화면을 바꿔도 대체로 그대로 동작합니다.

준비 (Mac):
    python3 -m pip install playwright && python3 -m playwright install chromium

실행:
    python3 scripts/crawl.py --site danawa --only pampers   # 먼저 다나와·1~2개로 확인
    python3 scripts/crawl.py                                # 다나와+쿠팡, 전체 상품
    python3 scripts/crawl.py --top 10 --headless            # 상위 10개 저장, 창 숨김(차단될 확률 ↑)

결과가 0건이면 data-crawl/debug/ 에 그 페이지의 HTML과 스크린샷을 남깁니다.
"""
import argparse, csv, json, random, re, sys, time
from datetime import datetime, timedelta
from pathlib import Path
from urllib.parse import quote

from playwright.sync_api import sync_playwright, TimeoutError as PWTimeout

ROOT = Path(__file__).resolve().parent.parent
OUT_DIR = ROOT / "data-crawl"
BLOCK_RE = re.compile(r"access denied|captcha|차단|비정상적인", re.I)

SITES = {
    "danawa": "https://search.danawa.com/dsearch.php?query={q}",
    "coupang": "https://www.coupang.com/np/search?q={q}",
}

# 페이지 안에서 실행: 키워드(브랜드명 등)가 들어간 상품명 링크마다, 다른 상품명이 섞이기 직전까지
# 부모 요소로 올라가 "상품 칸"을 찾고 그 칸의 글자를 돌려줍니다.
EXTRACT_JS = r"""
(keywords) => {
  const norm = s => (s || '').replace(/\s+/g, ' ').trim();
  const visible = el => !!(el.offsetWidth || el.offsetHeight || el.getClientRects().length);
  // 링크 글자 중 키워드가 들어간 첫 줄을 상품명으로 봅니다. (쿠팡처럼 칸 전체가 링크인 경우 대비)
  const nameOf = a => {
    const line = (a.innerText || '').split('\n').map(norm).find(l => keywords.some(k => l.includes(k)));
    return line && line.length >= 8 && line.length <= 200 && !/원\s*\/\s*1\s*매/.test(line) ? line : '';
  };
  const cands = [...document.querySelectorAll('a[href]')].filter(a => visible(a) && nameOf(a));
  const out = [], seen = new Set();
  for (const a of cands) {
    const name = nameOf(a);
    if (seen.has(name)) continue;
    seen.add(name);
    let card = a;
    while (card.parentElement && card.parentElement !== document.body) {
      const p = card.parentElement;
      const mixed = cands.some(c => c !== a && p.contains(c) && nameOf(c) !== name);
      if (mixed || norm(p.innerText).length > 3000) break;
      card = p;
    }
    out.push({ name, url: a.href, text: textOf(card) });
  }
  return out;
}
"""

# 칸의 글자를 모으되, 취소선(할인 전 가격)은 뺍니다.
EXTRACT_JS = EXTRACT_JS.replace("(keywords) => {", r"""(keywords) => {
  const struck = (el, stop) => {
    for (; el && el !== stop.parentElement; el = el.parentElement) {
      if (/^(DEL|S|STRIKE)$/.test(el.tagName)) return true;
      if ((getComputedStyle(el).textDecorationLine || '').includes('line-through')) return true;
    }
    return false;
  };
  const textOf = card => {
    const w = document.createTreeWalker(card, NodeFilter.SHOW_TEXT), parts = [];
    for (let n; (n = w.nextNode());) {
      const t = n.nodeValue.trim();
      if (t && !struck(n.parentElement, card)) parts.push(t);
    }
    return parts.join('\n');
  };""", 1)


def to_int(s):
    d = re.sub(r"[^\d]", "", s or "")
    return int(d) if d else None


def count_guess(name):
    """이름에서 '102매', '34매x3팩' 같은 전체 매수 후보를 뽑습니다. 반드시 사람이 확인하세요."""
    out = []
    # "48매x3팩", "34매, 3팩", "34매 * 3개" → 팩 수를 곱합니다
    for a, b in re.findall(r"(\d[\d,]*)\s*매(?!당)(?:\s*[x×X*,]?\s*(\d+)\s*(?:팩|개|봉|박스))?", name or ""):
        n = to_int(a)
        out.append(n * int(b) if b else n)
    return out


# 다나와 옵션 줄: "36매 569원/1매 20,500원" → 36매, 1매당 569원, 총 20,500원
OPTION_RE = re.compile(r"(\d[\d,]*)\s*매\s*([\d,.]+)\s*원\s*/\s*1\s*매\s*([\d,]+)\s*원")
PRICE_RE = re.compile(r"(\d{1,3}(?:,\d{3})+|\d{4,})\s*원")
NOISE_RE = re.compile(r"\d*\s*매당\s*[\d,.]+\s*원|배송비\s*[\d,]+\s*원|[\d,.]+\s*원\s*/\s*\d*\s*매|[\d,]+\s*원\s*적립|적립\s*[\d,]+\s*원|[\d,]+\s*원\s*(?:할인|쿠폰)")
AD_RE = re.compile(r"첫구매|광고|파워링크|파워쇼핑|\bAD\b")
# 사이트가 직접 보여 주는 단가: 쿠팡 "(1매당 573원)", "(10매당 6,069원)"
UNIT_RE = re.compile(r"(\d+)\s*매당\s*([\d,.]+)\s*원")


def site_unit_price(text):
    m = UNIT_RE.search(text or "")
    return round(float(m.group(2).replace(",", "")) / int(m.group(1)), 1) if m else None


def parse_options(text):
    seen, out = set(), []
    for c, per, total in OPTION_RE.findall(text or ""):
        key = (to_int(c), to_int(total))
        if key in seen:
            continue
        seen.add(key)
        out.append({"count": to_int(c), "perSheet": float(per.replace(",", "")), "price": to_int(total)})
    return out


def main_price(text):
    """옵션 줄·배송비·적립금 같은 잡음을 지우고 남은 첫 번째 'N원'을 판매가로 봅니다."""
    t = NOISE_RE.sub(" ", OPTION_RE.sub(" ", text or ""))
    for m in PRICE_RE.finditer(t):
        v = to_int(m.group(1))
        if v and v >= 1000:
            return v
    return None


def is_blocked(page):
    try:
        return bool(BLOCK_RE.search(page.title() or "")) or "captcha" in page.url.lower()
    except Exception:
        return False


def extract(page, keywords, top):
    rows = []
    for c in page.evaluate(EXTRACT_JS, keywords):
        options = parse_options(c["text"])
        counts = count_guess(c["name"])
        price = main_price(c["text"])
        row = {
            "name": c["name"],
            "url": c["url"],
            "isAd": bool(AD_RE.search(c["text"][:80])),
            "price": price,
            "countGuess": counts,
            # 매수 후보가 하나일 때만 1매당 가격을 계산합니다. (참고값)
            "perSheet": round(price / counts[0], 1) if price and len(counts) == 1 and counts[0] else None,
            "options": options,
        }
        if options:  # 다나와처럼 매수별 가격이 나와 있으면 1매당 가장 싼 옵션을 대표값으로
            best = min(options, key=lambda o: o["perSheet"])
            row.update(price=best["price"], countGuess=[best["count"]], perSheet=best["perSheet"])
        elif site_unit_price(c["text"]):  # 사이트가 보여 주는 1매당 가격이 있으면 그걸 씁니다
            row["perSheet"] = site_unit_price(c["text"])
        if row["price"] is None:  # 가격이 없는 링크(연관검색어 등)는 버립니다
            continue
        rows.append(row)
        if len(rows) >= top:
            break
    return rows


def scrape(page, site, query, keywords, top, tag):
    page.goto(SITES[site].format(q=quote(query)), wait_until="domcontentloaded", timeout=30000)
    if is_blocked(page):
        return None  # 차단
    # 목록이 늦게 그려지는 경우를 기다립니다. (최대 15초)
    try:
        page.wait_for_function(
            "(ks) => [...document.querySelectorAll('a[href]')].some(a => ks.some(k => a.innerText.includes(k)))",
            arg=keywords, timeout=15000)
    except PWTimeout:
        pass
    page.mouse.wheel(0, 1500)  # 아래쪽 목록도 불러오도록 한 번 스크롤
    page.wait_for_timeout(1500)
    if is_blocked(page):
        return None
    rows = extract(page, keywords, top)
    if not rows:  # 원인 확인용으로 페이지를 남깁니다
        dbg = OUT_DIR / "debug"
        dbg.mkdir(parents=True, exist_ok=True)
        (dbg / f"{tag}.html").write_text(page.content(), encoding="utf-8")
        page.screenshot(path=str(dbg / f"{tag}.png"), full_page=True)
        print(f"  0건 → 확인용 파일 저장: data-crawl/debug/{tag}.html / .png")
    return rows


def save(results, blocked, stamp):
    OUT_DIR.mkdir(exist_ok=True)
    (OUT_DIR / f"prices-{stamp}.json").write_text(
        json.dumps({"crawledAt": datetime.now().isoformat(), "blocked": sorted(blocked), "results": results},
                   ensure_ascii=False, indent=2), encoding="utf-8")
    with open(OUT_DIR / f"prices-{stamp}.csv", "w", newline="", encoding="utf-8-sig") as f:
        w = csv.writer(f)
        w.writerow(["id", "site", "name", "isAd", "count", "price", "perSheet", "url"])
        for r in results:
            for it in r["items"]:
                # 옵션이 있으면 옵션마다 한 줄, 없으면 상품당 한 줄
                for o in it["options"] or [{"count": "/".join(map(str, it["countGuess"])),
                                            "price": it["price"], "perSheet": it["perSheet"]}]:
                    w.writerow([r["id"], r["site"], it["name"], it["isAd"],
                                o["count"], o["price"], o["perSheet"], it["url"]])


STATE_FILE = OUT_DIR / "state.json"
BACKOFF_HOURS, BACKOFF_MAX = 3, 48  # 차단되면 3시간 → 6 → 12 → … 최대 48시간 쉼


def load_state():
    try:
        return json.loads(STATE_FILE.read_text(encoding="utf-8"))
    except (FileNotFoundError, json.JSONDecodeError):
        return {}


def save_state(state):
    OUT_DIR.mkdir(exist_ok=True)
    STATE_FILE.write_text(json.dumps(state, ensure_ascii=False, indent=2), encoding="utf-8")


def mark_blocked(state, site):
    s = state.setdefault(site, {"strikes": 0})
    s["strikes"] += 1
    hours = min(BACKOFF_HOURS * 2 ** (s["strikes"] - 1), BACKOFF_MAX)
    s["restUntil"] = (datetime.now() + timedelta(hours=hours)).isoformat(timespec="minutes")
    return hours


def resting_until(state, site):
    until = state.get(site, {}).get("restUntil")
    return until if until and datetime.fromisoformat(until) > datetime.now() else None


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--site", choices=[*SITES, "all"], default="all")
    ap.add_argument("--only", help="상품 id에 이 문자열이 들어간 것만")
    ap.add_argument("--top", type=int, default=5, help="상품·사이트당 저장할 결과 수")
    ap.add_argument("--min-delay", type=float, default=8)
    ap.add_argument("--max-delay", type=float, default=15)
    ap.add_argument("--headless", action="store_true")
    ap.add_argument("--ignore-rest", action="store_true", help="차단 후 쉬는 시간을 무시하고 바로 시도")
    args = ap.parse_args()

    products = json.loads((ROOT / "src/data/diapers.json").read_text(encoding="utf-8"))["products"]
    if args.only:
        products = [p for p in products if args.only in p["id"]]
    if not products:
        sys.exit("조건에 맞는 상품이 없어요.")
    sites = list(SITES) if args.site == "all" else [args.site]

    state = load_state()
    if not args.ignore_rest:
        for site in list(sites):
            until = resting_until(state, site)
            if until:
                print(f"{site}: 차단 후 쉬는 중 ({until.replace('T', ' ')}까지) → 이번엔 건너뜁니다.")
                sites.remove(site)
    if not sites:
        print(datetime.now().strftime("%Y-%m-%d %H:%M"), "모든 사이트가 쉬는 중이라 실행하지 않았어요.")
        return
    print(datetime.now().strftime("%Y-%m-%d %H:%M"), "수집 시작:", ", ".join(sites))

    stamp = datetime.now().strftime("%Y-%m-%d_%H%M%S")
    results, blocked = [], set()
    with sync_playwright() as pw:
        browser = pw.chromium.launch(headless=args.headless)
        # 창 모드에서는 화면 크기를 창에 맞춥니다. (고정 크기면 창이 작을 때 오른쪽이 잘려 보임)
        ctx = browser.new_context(locale="ko-KR", **({"viewport": {"width": 1400, "height": 900}}
                                                     if args.headless else {"no_viewport": True}))
        page = ctx.new_page()
        try:
            for i, p in enumerate(products, 1):
                q = " ".join(x for x in [p["brand"], p["line"], p["type"], f"{p['stage']}단계", "기저귀"] if x)
                keywords = [k for k in [p["brand"], p["line"]] if k]
                for site in sites:
                    if site in blocked:
                        continue
                    print(f"[{i}/{len(products)}] {site}: {q}")
                    try:
                        rows = scrape(page, site, q, keywords, args.top, f"{site}-{p['id']}")
                    except Exception as e:
                        print("  오류:", e)
                        rows = []
                    if rows is None:
                        hours = mark_blocked(state, site)
                        save_state(state)
                        print(f"  ⚠ {site} 차단 감지 → 이 사이트는 중단하고 {hours}시간 쉽니다.")
                        blocked.add(site)
                        continue
                    if state.get(site, {}).get("strikes"):  # 다시 열리면 쉬는 단계를 초기화
                        state[site] = {"strikes": 0}
                        save_state(state)
                    results.append({"id": p["id"], "site": site, "query": q, "items": rows})
                    for it in rows:
                        tag = " [광고]" if it["isAd"] else ""
                        print(f"  - {it['name'][:40]}{tag} | {it['price']}원 | 1매 {it['perSheet']}원")
                    print(f"  {len(rows)}건")
                    save(results, blocked, stamp)  # 중간에 멈춰도 여기까지는 남습니다
                    if i == len(products) and site == sites[-1]:
                        break  # 마지막 검색 뒤에는 기다리지 않습니다
                    delay = random.uniform(args.min_delay, args.max_delay)
                    print(f"  다음 검색까지 {delay:.0f}초 대기…")
                    time.sleep(delay)
                if len(blocked) == len(sites):
                    break
        except KeyboardInterrupt:
            print("\n중단했어요. 지금까지 모은 것만 저장합니다.")
        finally:
            browser.close()

    save(results, blocked, stamp)
    print(f"저장 완료: data-crawl/prices-{stamp}.json / .csv")
    if blocked:
        print("차단된 사이트:", ", ".join(sorted(blocked)), "→ 쉬는 시간이 지나면 다음 실행 때 다시 시도합니다.")


if __name__ == "__main__":
    main()
