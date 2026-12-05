# 이 저장소에 넣은 Claude 스킬

skills.sh에서 보안 점검(Gen Agent Trust Hub, Socket, Snyk)을 모두 통과한 스킬만 골라 원문 그대로 복사했습니다.
가져온 날짜: 2026-12-05. 모두 마크다운 문서뿐이며 실행 스크립트는 없습니다.

| 폴더 | 원본 | 라이선스 | 용도 |
|---|---|---|---|
| frontend-design | [anthropics/skills](https://github.com/anthropics/skills/tree/main/skills/frontend-design) | Apache-2.0 (LICENSE.txt) | 사이트 화면 디자인 |
| web-design-guidelines | [vercel-labs/agent-skills](https://github.com/vercel-labs/agent-skills/tree/main/skills/web-design-guidelines) | MIT (저장소 README 표기) | 만든 화면의 접근성·사용성 점검 |
| schema | [coreyhaines31/marketingskills](https://github.com/coreyhaines31/marketingskills/tree/main/skills/schema) | MIT | 상품·FAQ 구조화 데이터(JSON-LD). skills.sh의 schema-markup이 이 이름으로 바뀜 |
| astro-seo | [jdevalk/skills](https://github.com/jdevalk/skills/tree/main/astro-seo) | MIT | Astro 사이트 SEO 점검·설정 |

## 쓸 때 주의할 점

- 원본이 바뀌어도 여기 복사본은 자동으로 바뀌지 않습니다. 업데이트하려면 원본을 다시 읽고 확인한 뒤 교체합니다.
- astro-seo는 제작자의 npm 패키지 `@jdevalk/astro-seo-graph` 설치를 먼저 권합니다. 패키지는 스킬과 별개라 보안 점검 대상이 아니므로, 설치 전에 따로 확인합니다.
- astro-seo의 IndexNow 자동 제출은 실제 배포 환경에서만 켜야 합니다(스킬 본문에도 적혀 있음).
- schema 스킬은 영어권 마케팅 기준이라, 한국어 문구와 쿠팡 파트너스 대가성 고지는 따로 챙깁니다.
