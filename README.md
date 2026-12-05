# 한장값

기저귀와 아기 물티슈를 1매당 가격으로 비교하고, 쿠팡 가격을 날짜별로 기록하는 사이트입니다.

- 사이트 주소: https://sangjuun-park.github.io/coopangApi/
- 만든 도구: Astro (정적 사이트), GitHub Pages (무료 호스팅)

## 가격을 고치는 방법

가격은 `src/data/diapers.json`(기저귀)과 `src/data/wipes.json`(물티슈)에 있습니다. 상품마다 아래 칸을 채우면 1매당 가격, 순위, 맨 위 요약 문장이 자동으로 바뀝니다.

| 칸 | 뜻 | 예시 |
| --- | --- | --- |
| `count` | 전체 매수 (팩 수 × 팩당 매수) | `102` |
| `price` | 쿠팡 판매가 (쿠폰·와우 할인 제외) | `58400` |
| `checkedAt` | 가격을 확인한 날짜 | `"2026-12-05"` |
| `url` | 쿠팡 파트너스 링크 (가입 후) | `"https://link.coupang.com/..."` |
| `history` | 예전 가격 기록. 가격을 새로 적을 때 이전 값을 여기로 옮깁니다 | `[{ "date": "2026-11-20", "price": 55000 }]` |

파일을 고쳐서 이 브랜치에 올리면 몇 분 뒤 사이트에 반영됩니다.

## 쿠팡 가격 원클릭 기록 버튼

쿠팡 상품 페이지를 보고 있을 때 북마크 버튼을 누르면 그 화면의 상품명·가격·매수·주소·날짜를 내 구글 시트에 저장합니다. 보고 있는 페이지 하나만, 누를 때만 읽습니다(자동 순회·예약 실행 없음).

- 설치 안내: 사이트의 `/recorder/` 페이지 (검색 노출 안 됨)
- 구글 시트 코드: `recorder/apps-script.gs`
- 버튼 코드: `src/recorder/bookmarklet.js`
- 시트 → 사이트 반영: `.github/workflows/sync-prices.yml` (매일 밤 10시, 또는 Actions에서 Run workflow). 저장소 비밀값 `SHEET_URL`이 필요합니다.

## 로컬에서 보기

```
npm install
npm run dev
```
