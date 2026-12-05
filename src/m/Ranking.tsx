import { List, Card, Result } from 'antd-mobile';
import { HistogramOutline } from 'antd-mobile-icons';
import { type Product, sortByUnit, unitPrice, lowestUnit, displayName, won, won1 } from '../lib/unit';
import ProductItem from './ProductItem';

const nameOf = (p: Product) => [p.brand, p.line].filter(Boolean).join(' ');

/** 한 묶음(예: 4단계 기저귀)의 1매당 순위 */
export default function Ranking({ id, title, label, products }: { id?: string; title: string; label: string; products: Product[] }) {
  const priced = sortByUnit(products).filter((p) => unitPrice(p) != null);
  const waiting = products.filter((p) => unitPrice(p) == null);
  const best = priced.find((p) => p.checkedAt);
  return (
    <section id={id} className="block">
      <h2 className="block-title">{title}</h2>
      {best && (
        <Card className="answer">
          1매당 가장 싼 {label}는 <b>{displayName(best)}</b>, 1매당 <b>{won1(unitPrice(best)!)}</b>이에요. ({best.checkedAt} 확인)
        </Card>
      )}
      {priced.length > 0 && (
        <List mode="card">{priced.map((p, i) => <ProductItem key={p.id} p={p} rank={i + 1} />)}</List>
      )}
      {priced.length === 0 && (
        <Card className="empty">
          <Result icon={<HistogramOutline />} status="info" title={`${label} 가격을 모으는 중이에요`} description={`아래 ${waiting.length}개 상품의 쿠팡 가격을 확인하는 대로 1매당 순위를 올려요.`} />
        </Card>
      )}
      {waiting.length > 0 && (
        <List mode="card" header={priced.length > 0 ? `가격 확인을 기다리는 상품 ${waiting.length}개` : '비교할 상품'}>
          {waiting.map((p) => <List.Item key={p.id} description={[p.type, p.stage ? `${p.stage}단계` : ''].filter(Boolean).join(' · ')}>{nameOf(p)}</List.Item>)}
        </List>
      )}
      {priced.length > 0 && (
        <details className="astable">
          <summary>표로 보기</summary>
          <table>
            <caption>{title}, 1매당 가격이 싼 순</caption>
            <thead><tr><th scope="col">순위</th><th scope="col">상품</th><th scope="col">1매당</th><th scope="col">판매가</th><th scope="col">매수</th><th scope="col">기록 중 최저 1매당</th><th scope="col">확인 날짜</th></tr></thead>
            <tbody>
              {priced.map((p, i) => { const low = lowestUnit(p); return (
                <tr key={p.id}><td>{i + 1}</td><th scope="row">{nameOf(p)} {p.type}</th><td>{won1(unitPrice(p)!)}</td><td>{won(p.price!)}</td><td>{p.count}매</td><td>{low ? `${won1(low.value)} (${low.date})` : '–'}</td><td>{p.checkedAt}</td></tr>
              ); })}
            </tbody>
          </table>
        </details>
      )}
    </section>
  );
}
