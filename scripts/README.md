# 가격 수집 도구 (본인 PC에서 실행)

둘 다 **참고용**입니다. `src/data/*.json`은 건드리지 않고, 결과를 보고 사람이 옮겨 적습니다.

## A. 내 Chrome에서 한 페이지씩 저장 (북마클릿) — 차단 걱정 없음
1. Chrome에서 새 북마크를 만들고, URL 칸에 `javascript:` + `scripts/collect-bookmarklet.js` 내용 전체를 붙여넣습니다.
2. 쿠팡·다나와·네이버 등 상품 페이지를 평소처럼 열고 북마크를 클릭하면 이름·가격·매수 후보가 브라우저에 쌓입니다.
3. 다 모았으면 북마크를 **Shift+클릭**하면 전체 목록이 JSON으로 클립보드에 복사됩니다. `data-crawl/내파일.json`에 붙여넣어 저장하세요.
- 가격을 못 찾으면 "못 찾음"이라고 뜹니다. 사이트 화면이 바뀌면 선택자를 고쳐야 할 수 있습니다.

## B. 쿠팡 검색 자동 수집 (느리게)
```bash
npm install --no-save playwright && npx playwright install chromium

```
상품당 8~15초 간격, 차단되면 중단합니다. 결과: `data-crawl/coupang-날짜.json`

## C. 파이썬 크롤러 (다나와 + 쿠팡) — `scripts/crawl.py`
```bash
python3 -m pip install playwright && python3 -m playwright install chromium
python3 scripts/crawl.py --site danawa --only pampers   # 먼저 다나와·1~2개로 확인
python3 scripts/crawl.py                                # 전체
```
- 결과: `data-crawl/prices-날짜_시각.json` / `.csv` (CSV는 엑셀에서 바로 열림). 상품 하나 끝날 때마다 저장되므로 중간에 멈춰도 남습니다.
- 사이트 화면의 클래스 이름에 기대지 않고, 브랜드명이 들어간 상품명 주변 글자에서 가격·매수를 읽습니다.
- 0건이면 `data-crawl/debug/`에 그 페이지의 HTML·스크린샷이 남습니다. 이 파일을 보내 주면 원인을 찾기 쉽습니다.
- 차단되면 해당 사이트만 중단합니다.

## D. 매시간 자동 실행 (Mac, 컴퓨터를 켜 두는 경우)
```bash
zsh scripts/schedule-mac.sh install     # 매시 7분마다 crawl.py --headless 실행 등록
zsh scripts/schedule-mac.sh run         # 지금 한 번 바로 실행
zsh scripts/schedule-mac.sh status      # 등록 상태·쉬는 상태·최근 로그
zsh scripts/schedule-mac.sh uninstall   # 해제
```
- 로그: `data-crawl/cron.log`
- 차단되면 그 사이트는 3시간 쉬고, 또 막히면 6 → 12 → … 최대 48시간까지 쉽니다. 한 번 성공하면 원래대로 돌아옵니다. 상태는 `data-crawl/state.json`.
- 쉬는 중에도 손으로 바로 시도하려면 `python3 scripts/crawl.py --ignore-rest`.
- Mac이 잠자기에 들어가면 그동안은 실행되지 않습니다. 시스템 설정 → 배터리(또는 에너지) → 전원 어댑터 연결 시 자동 잠자기 방지를 켜 두세요.
- 저장소를 `~/Documents`나 `~/Desktop` 안에 두면 macOS 권한 때문에 자동 실행이 파일을 못 읽을 수 있습니다. `~/code`처럼 그 밖의 폴더를 쓰세요.
