import { List, Tag } from 'antd-mobile';
import { type Product, unitStats, verdictText, won, won1 } from '../lib/unit';

function Spark({ points }: { points: { unit: number }[] }) {
  if (points.length < 2) return null;
  const W = 96, H = 28, P = 3;
  const ys = points.map((p) => p.unit);
  const lo = Math.min(...ys), hi = Math.max(...ys), span = hi - lo || 1;
  const xy = points.map((p, i) => [P + (i * (W - 2 * P)) / (points.length - 1), P + (H - 2 * P) * (1 - (p.unit - lo) / span)]);
  const d = xy.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
  const [lx, ly] = xy[xy.length - 1];
  return (
    <svg className="spark" viewBox={`0 0 ${W} ${H}`} width={W} height={H} aria-hidden="true">
      <path d={d} fill="none" stroke="currentColor" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={lx} cy={ly} r={3} fill="currentColor" />
    </svg>
  );
}

const tagColor = { low: 'primary', good: 'primary', wait: 'danger', new: 'default', none: 'default' } as const;

/** 상품 한 줄: 판정 태그 → 1매당 가격 → 근거(추이선, 최고·지금·최저) */
export default function ProductItem({ p, rank }: { p: Product; rank?: number }) {
  const s = unitStats(p);
  const v = verdictText[s.verdict];
  const name = [p.brand, p.line].filter(Boolean).join(' ');
  const meta = [p.type, p.stage ? `${p.stage}단계` : '', p.count ? `${p.count}매` : ''].filter(Boolean).join(' · ');
  const pct = s.vsAvg != null && s.points.length >= 2 ? Math.round(Math.abs(s.vsAvg) * 100) : null;
  const title = p.url ? <a href={p.url} rel="sponsored nofollow noopener" target="_blank">{name}</a> : name;

  return (
    <List.Item
      className={`item v-${s.verdict}`}
      prefix={<div className="thumb" aria-hidden="true">{rank ? <span className="rank">{rank}</span> : null}<span>{p.brand.slice(0, 1)}</span></div>}
      description={
        <div className="desc">
          <div>{meta}</div>
          {s.current != null && <div className="won">{won(p.price!)} · {p.checkedAt} 확인</div>}
          {s.points.length >= 2 && (
            <div className="range">
              <Spark points={s.points} />
              <span>▲ {won1(s.max!)}</span><span>▼ {won1(s.min!)}</span>
            </div>
          )}
          {s.current != null && <div className="say">{v.line}</div>}
        </div>
      }
      extra={
        s.current != null ? (
          <div className="price">
            <Tag color={tagColor[s.verdict]} fill="outline" round>{v.badge}</Tag>
            <div className="unit won"><small>1매당</small>{won1(s.current)}</div>
            {pct != null && pct > 0 && <div className={`delta ${s.vsAvg! < 0 ? 'down' : 'up'}`}>평균보다 {pct}% {s.vsAvg! < 0 ? '쌈' : '비쌈'}</div>}
          </div>
        ) : <Tag fill="outline" round>가격 확인 중</Tag>
      }
    >
      {title}
    </List.Item>
  );
}
