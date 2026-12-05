import { List, Steps, Card, Result } from 'antd-mobile';
import { HistogramOutline } from 'antd-mobile-icons';
import { type Product, unitStats } from '../lib/unit';
import ProductItem from './ProductItem';
import Ranking from './Ranking';

export function HomePage({ base, products, example, asOf }: { base: string; products: Product[]; example: Product; asOf: string | null }) {
  const timing = products.filter((p) => ['low', 'good'].includes(unitStats(p).verdict))
    .sort((a, b) => (unitStats(a).vsAvg ?? 0) - (unitStats(b).vsAvg ?? 0)).slice(0, 4);
  return (
    <>
      <section className="hero">
        <h1>기저귀, 지금 사도 될까요?</h1>
        <p>쿠팡 기저귀·물티슈의 <b>1매당 가격</b>을 날짜별로 기록해서 지금이 싼지 비싼지 알려드려요.</p>
      </section>
      <section className="block">
        <h2 className="block-title">지금 사기 좋은 상품</h2>
        {timing.length > 0 ? (
          <List mode="card">{timing.map((p) => <ProductItem key={p.id} p={p} />)}</List>
        ) : (
          <>
            <Card className="empty">
              <Result icon={<HistogramOutline />} status="info" title="가격 기록을 쌓는 중이에요" description="같은 상품을 두 번 이상 확인하면 여기에 '지금 사도 되는지' 판정이 떠요. 아래는 계산 예시예요." />
            </Card>
            <List mode="card" header="계산 예시 (2026-08-22 기사 가격)"><ProductItem p={example} /></List>
          </>
        )}
      </section>
      <section className="block">
        <h2 className="block-title">순위 보기</h2>
        <List mode="card">
          <List.Item arrow description="3·4·5단계 따로 비교"><a className="stretch" href={`${base}/diapers/`}>기저귀 1매당 순위</a></List.Item>
          <List.Item arrow description="캡형 물티슈 비교"><a className="stretch" href={`${base}/wipes/`}>아기 물티슈 1매당 순위</a></List.Item>
        </List>
      </section>
      <section className="block">
        <h2 className="block-title">한 장 값은 이렇게 구해요</h2>
        <Card>
          <Steps direction="vertical" current={3}>
            <Steps.Step title="쿠팡 판매가 확인" description="쿠폰·카드 할인은 빼요" />
            <Steps.Step title="전체 매수 세기" description="팩 수 × 팩당 매수" />
            <Steps.Step title="판매가 ÷ 전체 매수" description="확인한 날짜와 함께 기록해요" />
          </Steps>
        </Card>
        <p className="muted">{asOf ? `마지막 가격 확인: ${asOf}` : '상품별 쿠팡 가격을 모으는 중이에요.'}</p>
      </section>
    </>
  );
}

export function DiapersPage({ products, asOf }: { products: Product[]; asOf: string | null }) {
  const stages = [...new Set(products.map((p) => p.stage).filter((s): s is number => s != null))].sort((a, b) => a - b);
  return (
    <>
      <section className="hero small">
        <h1>기저귀 1매당 가격 순위</h1>
        <p>단계가 오르면 한 팩 매수가 줄어 한 장 값이 오르기 때문에 단계마다 따로 비교해요.</p>
        <p className="muted">{asOf ? `${asOf} 확인 기준 · 쿠팡 판매가` : '지금 가격을 모으는 중이에요'}</p>
      </section>
      <nav className="chips" aria-label="단계 바로가기">
        {stages.map((s) => <a key={s} href={`#stage-${s}`}>{s}단계</a>)}
      </nav>
      {stages.map((s) => (
        <Ranking key={s} id={`stage-${s}`} title={`${s}단계`} label={`${s}단계 기저귀`} products={products.filter((p) => p.stage === s)} />
      ))}
      <ReadingNote />
    </>
  );
}

export function WipesPage({ products, asOf }: { products: Product[]; asOf: string | null }) {
  return (
    <>
      <section className="hero small">
        <h1>아기 물티슈 1매당 가격 순위</h1>
        <p>묶음 구성이 제각각이라 팩 값만 보면 헷갈려요. 전체 매수로 나눠 한 장 값으로 비교해요.</p>
        <p className="muted">{asOf ? `${asOf} 확인 기준 · 쿠팡 판매가` : '지금 가격을 모으는 중이에요'}</p>
      </section>
      <Ranking title="순위" label="아기 물티슈" products={products} />
      <ReadingNote wipes />
    </>
  );
}

function ReadingNote({ wipes }: { wipes?: boolean }) {
  return (
    <section className="block">
      <List mode="card" header="읽는 법">
        <List.Item>{wipes ? '1매당 = 판매가 ÷ (팩 수 × 팩당 매수)' : '1매당 = 판매가 ÷ 전체 매수'}. 쿠폰·카드·와우 할인은 사람마다 달라서 빼요.</List.Item>
        <List.Item>판정은 이 사이트가 기록한 1매당 가격의 평균과 최저 기준이에요. 쿠팡 전체 기간의 역대 최저가는 아니에요.</List.Item>
      </List>
    </section>
  );
}

export function AboutPage() {
  const rows: [string, string][] = [
    ['가격은 어디서 오나요', '쿠팡 상품 페이지에 표시된 판매가를 사람이 직접 확인해 적어요. 쿠팡 파트너스 API 승인 후에는 API로 매일 확인할 예정이에요. 쇼핑몰을 자동으로 긁어오는 크롤링은 하지 않아요.'],
    ['무엇을 넣고 빼나요', '판매가, 전체 매수, 확인 날짜를 넣어요. 사람마다 다른 쿠폰, 카드 할인, 와우 회원 할인은 빼요.'],
    ['판정은 어떻게 하나요', '같은 상품을 두 번 이상 확인한 뒤, 지금 1매당 가격이 기록 중 최저와 같거나 낮으면 "기록 중 최저", 평균 이하면 "평균보다 쌈", 평균보다 높으면 "평균보다 비쌈"으로 표시해요.'],
    ['"기록 중 최저"는 역대 최저가인가요', '아니요. 이 사이트가 기록을 시작한 뒤의 최저 1매당 가격이에요.'],
    ['제휴 고지', '이 사이트는 쿠팡 파트너스 활동의 일환으로, 이에 따른 일정액의 수수료를 제공받습니다. 링크로 사셔도 가격은 같고, 순위는 1매당 가격으로만 정해요.'],
  ];
  return (
    <>
      <section className="hero small">
        <h1>계산 방법과 가격 확인 기준</h1>
        <p>한장값은 기저귀와 아기 물티슈를 1매당 가격으로 비교하고, 그 가격을 날짜별로 기록하는 사이트예요.</p>
      </section>
      {rows.map(([q, a]) => (
        <section key={q} className="block">
          <Card title={<h2 className="card-h">{q}</h2>}>{a}</Card>
        </section>
      ))}
    </>
  );
}
