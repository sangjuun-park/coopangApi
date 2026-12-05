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
