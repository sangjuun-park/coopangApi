export interface PricePoint { date: string; price: number }
export interface Product {
  id: string; brand: string; line: string; type: string;
  stage: number | null; count: number | null; price: number | null;
  checkedAt: string | null; url: string; history: PricePoint[];
}
export interface Dataset { category: string; unit: string; note: string; products: Product[] }

export const won = (n: number) => `${Math.round(n).toLocaleString('ko-KR')}원`;
export const won1 = (n: number) => `${n.toLocaleString('ko-KR', { maximumFractionDigits: 1 })}원`;

export function unitPrice(p: Product): number | null {
  if (p.price == null || !p.count) return null;
  return p.price / p.count;
}

/** 이력(현재가 포함) 가운데 가장 낮은 1매당 가격 */
export function lowestUnit(p: Product): { value: number; date: string } | null {
  if (!p.count) return null;
  const points = [...p.history];
  if (p.price != null && p.checkedAt) points.push({ date: p.checkedAt, price: p.price });
  if (!points.length) return null;
  const best = points.reduce((a, b) => (b.price < a.price ? b : a));
  return { value: best.price / p.count, date: best.date };
}

export function displayName(p: Product): string {
  return [p.brand, p.line, p.type, p.stage ? `${p.stage}단계` : '', p.count ? `${p.count}매` : '']
    .filter(Boolean).join(' ');
}

/** 1매당 가격이 있는 상품을 싼 순으로, 없는 상품은 뒤로 */
export function sortByUnit(list: Product[]): Product[] {
  return [...list].sort((a, b) => {
    const ua = unitPrice(a), ub = unitPrice(b);
    if (ua == null && ub == null) return a.brand.localeCompare(b.brand, 'ko');
    if (ua == null) return 1;
    if (ub == null) return -1;
    return ua - ub;
  });
}

export function latestCheck(list: Product[]): string | null {
  const dates = list.map((p) => p.checkedAt).filter((d): d is string => !!d).sort();
  return dates.at(-1) ?? null;
}

/** 배포 경로(base)를 붙인 내부 링크 */
export const href = (path: string) => `${import.meta.env.BASE_URL.replace(/\/$/, '')}${path}`;

export type Verdict = 'low' | 'good' | 'wait' | 'new' | 'none';
export interface UnitStats {
  current: number | null; min: number | null; max: number | null; avg: number | null;
  minDate: string | null; maxDate: string | null; points: { date: string; unit: number }[];
  vsAvg: number | null; verdict: Verdict;
}

/** 1매당 가격의 기록(이력 + 현재가)을 요약합니다. */
export function unitStats(p: Product): UnitStats {
  const empty: UnitStats = { current: null, min: null, max: null, avg: null, minDate: null, maxDate: null, points: [], vsAvg: null, verdict: 'none' };
  if (!p.count) return empty;
  const pts = [...p.history];
  if (p.price != null && p.checkedAt) pts.push({ date: p.checkedAt, price: p.price });
  const points = pts.sort((a, b) => a.date.localeCompare(b.date)).map((x) => ({ date: x.date, unit: x.price / p.count! }));
  const current = unitPrice(p);
  if (current == null) return { ...empty, points };
  const lo = points.reduce((a, b) => (b.unit < a.unit ? b : a));
  const hi = points.reduce((a, b) => (b.unit > a.unit ? b : a));
  const avg = points.reduce((s, x) => s + x.unit, 0) / points.length;
  const vsAvg = (current - avg) / avg;
  let verdict: Verdict = 'new';
  if (points.length >= 2) verdict = current <= lo.unit ? 'low' : current <= avg ? 'good' : 'wait';
  return { current, min: lo.unit, max: hi.unit, avg, minDate: lo.date, maxDate: hi.date, points, vsAvg, verdict };
}

export const verdictText: Record<Verdict, { badge: string; line: string }> = {
  low: { badge: '기록 중 최저', line: '지금이 기록 중 가장 싼 1매당 가격이에요. 사기 좋은 때예요.' },
  good: { badge: '평균보다 쌈', line: '평균보다 싸요. 급하면 지금 사도 괜찮아요.' },
  wait: { badge: '평균보다 비쌈', line: '평균보다 비싸요. 급하지 않다면 조금 기다려 보세요.' },
  new: { badge: '기록 시작', line: '가격 기록을 막 시작했어요. 몇 번 더 확인하면 판정해 드려요.' },
  none: { badge: '가격 확인 중', line: '아직 가격을 확인하지 않았어요.' },
};
