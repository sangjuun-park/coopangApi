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

파일을 고쳐서 기본 브랜치(`claude/project-thread-0fbomg`)에 올리면 몇 분 뒤 사이트에 반영됩니다.

## 로컬에서 보기

```
npm install
npm run dev
```
