import type { ReactNode } from 'react';
import { NavBar, NoticeBar, SafeArea } from 'antd-mobile';
import { AppOutline, ShopbagOutline, GiftOutline, CalculatorOutline, LeftOutline } from 'antd-mobile-icons';

export interface ShellProps { base: string; path: string; title: string; back?: boolean; children: ReactNode }

const tabs = [
  { key: '/', label: '홈', Icon: AppOutline },
  { key: '/diapers/', label: '기저귀', Icon: ShopbagOutline },
  { key: '/wipes/', label: '물티슈', Icon: GiftOutline },
  { key: '/about/', label: '계산법', Icon: CalculatorOutline },
];

/** 모바일 앱처럼 보이는 틀: 고지 띠, 상단바, 본문, 하단 탭. PC에서는 가운데 좁은 기둥으로 보입니다. */
export default function Shell({ base, path, title, back, children }: ShellProps) {
  const h = (p: string) => `${base}${p}`;
  return (
    <div className="frame">
      <NoticeBar content="이 사이트는 쿠팡 파트너스 활동의 일환으로, 이에 따른 일정액의 수수료를 제공받습니다." color="info" wrap />
      <header className="topbar">
        <NavBar
          back={null}
          left={back ? <a className="nav-back" href={h('/')} aria-label="홈으로"><LeftOutline /></a> : <a className="logo" href={h('/')}><span className="logo-mark" aria-hidden="true">1매</span>한장값</a>}
        >
          {back ? title : ''}
        </NavBar>
      </header>
      <main id="main" className="content">{children}</main>
      <footer className="foot">
        <p>이 사이트는 쿠팡 파트너스 활동의 일환으로, 이에 따른 일정액의 수수료를 제공받습니다. 링크로 사셔도 구매 가격은 같습니다.</p>
        <p>가격은 적힌 확인 날짜 기준이며 지금 쿠팡 가격과 다를 수 있습니다. 쿠폰·카드·와우 할인은 넣지 않았습니다.</p>
      </footer>
      <nav className="tabbar" aria-label="하단 메뉴">
        {tabs.map(({ key, label, Icon }) => {
          const active = path === h(key);
          return (
            <a key={key} href={h(key)} className={active ? 'tab active' : 'tab'} aria-current={active ? 'page' : undefined}>
              <Icon fontSize={22} aria-hidden="true" />
              <span>{label}</span>
            </a>
          );
        })}
        <SafeArea position="bottom" />
      </nav>
    </div>
  );
}
