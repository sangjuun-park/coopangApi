#!/usr/bin/env python3
"""기저귀 가격을 다나와·쿠팡 검색 결과에서 천천히 모아 JSON/CSV로 저장합니다. (본인 PC에서 실행, 참고용)

- src/data/diapers.json 의 상품 목록을 읽고, 결과는 data-crawl/ 에만 저장합니다. (원본은 수정 안 함)
- 요청 간격 8~15초. 차단 페이지(Access Denied/캡차)가 보이면 그 사이트는 즉시 중단합니다. 우회하지 않습니다.
- 사이트 약관은 자동 수집을 제한할 수 있습니다. 적은 양만, 개인 참고용으로 쓰세요.

준비:
    pip install playwright && playwright install chromium

실행:
    python scripts/crawl.py                       # 다나와+쿠팡, 전체 상품
    python scripts/crawl.py --site danawa         # 다나와만
    python scripts/crawl.py --only pampers        # id에 'pampers'가 들어간 상품만
    python scripts/crawl.py --top 5 --headless    # 상위 5개 저장, 창 숨김(차단될 확률 ↑)
"""
import argparse, csv, json, random, re, sys, time
from datetime import datetime
from pathlib import Path
from urllib.parse import quote

from playwright.sync_api import sync_playwright, TimeoutError as PWTimeout

ROOT = Path(__file__).resolve().parent.parent
BLOCK_RE = re.compile(r"access denied|denied|captcha|robot|차단|비정상", re.I)

# 사이트별 설정. 화면 구조가 바뀌면 여기 선택자만 고치면 됩니다.
SITES = {
    "danawa": {
        "url": "https://search.danawa.com/dsearch.php?query={q}",
        "item": "li.prod_item:not(.product-pot)",
        "name": ".prod_name a",
        "price": ".price_sect strong, .price_sect .price",
        "link": ".prod_name a",
    },
    "coupang": {
        "url": "https://www.coupang.com/np/search?q={q}",
        "item": "li.search-product",
        "name": ".name",
        "price": ".price-value",
        "link": "a",
    },
}


def to_int(s):
    d = re.sub(r"[^\d]", "", s or "")
    return int(d) if d else None


def count_guess(name):
    """이름에서 '102매', '34매x3팩' 같은 전체 매수 후보를 뽑습니다. 반드시 사람이 확인하세요."""
    out = []
    for a, b in re.findall(r"(\d[\d,]*)\s*매(?:\s*[x×*]\s*(\d+)\s*(?:팩|개|봉))?", name or ""):
        n = to_int(a)
        out.append(n * int(b) if b else n)
    return out


# 다나와 옵션 줄: "36매 569원/1매 20,500원" → (36, 569, 20500)
OPTION_RE = re.compile(r"(\d[\d,]*)\s*매\s*([\d,]+)\s*원\s*/\s*1매\s*([\d,]+)\s*원")
AD_WORDS = ("첫구매", "광고", "AD", "파워링크")


def parse_options(text):
    seen, out = set(), []
    for c, per, total in OPTION_RE.findall(text or ""):
        key = (to_int(c), to_int(total))
        if key in seen:
            continue
        seen.add(key)
        out.append({"count": to_int(c), "perSheet": to_int(per), "price": to_int(total)})
    return out


def is_blocked(page):
    try:
        return bool(BLOCK_RE.search(page.title() or "")) or "captcha" in page.url
    except Exception:
        return False


def scrape(page, site, query, top):
    cfg = SITES[site]
    page.goto(cfg["url"].format(q=quote(query)), wait_until="domcontentloaded", timeout=30000)
    if is_blocked(page):
        return None  # 차단
    try:
        page.wait_for_selector(cfg["item"], timeout=10000)
    except PWTimeout:
        return []
    rows = []
    for el in page.query_selector_all(cfg["item"])[:top]:
        n = el.query_selector(cfg["name"])
        p = el.query_selector(cfg["price"])
        a = el.query_selector(cfg["link"])
        name = (n.inner_text().strip() if n else "")
        price = to_int(p.inner_text()) if p else None
        counts = count_guess(name)
        options = parse_options(el.inner_text())  # 다나와: 매수별 가격이 이미 나와 있음
        is_ad = any(w in el.inner_text()[:60] for w in AD_WORDS)
        row = {
            "name": name,
            "price": price,
            "url": a.get_attribute("href") if a else "",
            "countGuess": counts,
            "isAd": is_ad,
            "options": options,
            # 매수 후보가 하나일 때만 1매당 가격을 계산합니다. (참고값)
            "perSheet": round(price / counts[0], 1) if price and len(counts) == 1 else None,
        }
        if options:  # 옵션이 있으면 1매당 가장 싼 옵션을 대표값으로
            best = min(options, key=lambda o: o["perSheet"])
            row.update(price=best["price"], countGuess=[best["count"]], perSheet=best["perSheet"])
        rows.append(row)
    return rows


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--site", choices=[*SITES, "all"], default="all")
    ap.add_argument("--only", help="상품 id에 이 문자열이 들어간 것만")
    ap.add_argument("--top", type=int, default=5, help="상품·사이트당 저장할 결과 수")
    ap.add_argument("--min-delay", type=float, default=8)
    ap.add_argument("--max-delay", type=float, default=15)
    ap.add_argument("--headless", action="store_true")
    args = ap.parse_args()

    products = json.loads((ROOT / "src/data/diapers.json").read_text(encoding="utf-8"))["products"]
    if args.only:
        products = [p for p in products if args.only in p["id"]]
    if not products:
        sys.exit("조건에 맞는 상품이 없어요.")
    sites = list(SITES) if args.site == "all" else [args.site]

    results, blocked_sites = [], set()
    with sync_playwright() as pw:
        browser = pw.chromium.launch(headless=args.headless)
        page = browser.new_context(locale="ko-KR").new_page()
        for i, p in enumerate(products, 1):
            q = f"{p['brand']} {p['line']} {p['type']} {p['stage']}단계 기저귀"
            for site in sites:
                if site in blocked_sites:
                    continue
                print(f"[{i}/{len(products)}] {site}: {q}")
                try:
                    rows = scrape(page, site, q, args.top)
                except Exception as e:
                    print("  오류:", e)
                    rows = []
                if rows is None:
                    print(f"  ⚠ {site} 차단 감지 → 이 사이트는 중단합니다.")
                    blocked_sites.add(site)
                    continue
                results.append({"id": p["id"], "site": site, "query": q, "items": rows})
                print(f"  {len(rows)}건")
                time.sleep(random.uniform(args.min_delay, args.max_delay))
            if len(blocked_sites) == len(sites):
                break
        browser.close()

    out_dir = ROOT / "data-crawl"
    out_dir.mkdir(exist_ok=True)
    stamp = datetime.now().strftime("%Y-%m-%d_%H%M")
    (out_dir / f"prices-{stamp}.json").write_text(
        json.dumps({"crawledAt": datetime.now().isoformat(), "blocked": sorted(blocked_sites), "results": results},
                   ensure_ascii=False, indent=2), encoding="utf-8")
    with open(out_dir / f"prices-{stamp}.csv", "w", newline="", encoding="utf-8-sig") as f:
        w = csv.writer(f)
        w.writerow(["id", "site", "name", "isAd", "count", "price", "perSheet", "url"])
        for r in results:
            for it in r["items"]:
                # 옵션이 있으면 옵션마다 한 줄, 없으면 상품당 한 줄
                for o in it.get("options") or [{"count": "/".join(map(str, it["countGuess"])),
                                                 "price": it["price"], "perSheet": it["perSheet"]}]:
                    w.writerow([r["id"], r["site"], it["name"], it["isAd"],
                                o["count"], o["price"], o["perSheet"], it["url"]])
    print(f"저장 완료: data-crawl/prices-{stamp}.json / .csv")
    if blocked_sites:
        print("차단된 사이트:", ", ".join(sorted(blocked_sites)), "→ 시간을 두고 다시 시도하세요.")


if __name__ == "__main__":
    main()
