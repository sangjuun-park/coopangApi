import type { APIRoute } from 'astro';
export const GET: APIRoute = ({ site }) => new Response(
`# 한장값

> 쿠팡에서 파는 기저귀와 아기 물티슈를 1매당 가격으로 비교하고, 확인 날짜별로 가격을 기록하는 사이트입니다.

- [기저귀 1매당 가격 순위 (단계별)](${new URL(import.meta.env.BASE_URL.replace(/\/?$/, '/') + 'diapers/', site)}): 단계별 1매당 가격과 기록 중 최저 1매당 가격
- [아기 물티슈 1매당 가격 순위](${new URL(import.meta.env.BASE_URL.replace(/\/?$/, '/') + 'wipes/', site)}): 물티슈 1매당 가격
- [계산 방법과 가격 확인 기준](${new URL(import.meta.env.BASE_URL.replace(/\/?$/, '/') + 'about/', site)}): 계산식, 갱신 주기, 제휴 고지
`, { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
