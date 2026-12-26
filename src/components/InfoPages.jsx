// ─────────────────────────────────────────────────────────────
// v8: 정식 안내 페이지 3종 (애드센스·애드핏 심사용 텍스트 품질)
//   /guide    13F 공시 완벽 가이드
//   /privacy 개인정보처리방침 & 면책 조항
//   /about    서비스 소개
// ─────────────────────────────────────────────────────────────
import React from 'react';
import { Icon } from './ui.jsx';
import { AdSlot } from './AdSlot.jsx';
import { navigate } from '../lib/router.js';
import { parseInline } from '../lib/articles.js';
import { ABOUT_OPERATOR, CONTACT_EMAIL, PRIVACY_GAMES, SITE_HOST, privacyTimeline } from '../lib/site.js';

function PageShell({ badge, title, lead, children }) {
  return (
    <article className="w-full max-w-[860px] mx-auto px-4 py-8 md:py-12 space-y-6">
      <header className="arcade-card overflow-hidden">
        <div className="bg-arcade-ink text-white px-5 py-2.5 flex items-center justify-between gap-3">
          <span className="font-arcade text-[11px] text-arcade-gold">{badge}</span>
          <span className="font-arcade text-[10px] text-zinc-300">13F ARCADE</span>
        </div>
        <div className="p-5 md:p-7 space-y-2.5">
          <h1 className="text-[24px] md:text-[32px] font-black text-zinc-900 leading-tight break-keep">{title}</h1>
          {lead && <p className="text-[14px] md:text-[15px] text-zinc-700 leading-relaxed break-keep">{lead}</p>}
        </div>
      </header>
      {children}
    </article>
  );
}

function Section({ id, stage, title, children }) {
  return (
    <section id={id} className="arcade-card p-5 md:p-7 space-y-3" aria-labelledby={`${id}-h`}>
      <div className="flex items-center gap-2 flex-wrap">
        {stage && <span className="font-arcade text-[10.5px] px-2 py-0.5 rounded border-2 border-arcade-ink bg-arcade-gold text-zinc-900">{stage}</span>}
        <h2 id={`${id}-h`} className="text-[18px] md:text-[20px] font-black text-zinc-900 break-keep">{title}</h2>
      </div>
      <div className="space-y-3 text-[14px] leading-[1.75] text-zinc-700 break-keep [&_b]:text-zinc-900">{children}</div>
    </section>
  );
}

function Bullets({ items }) {
  return (
    <ul className="space-y-1.5">
      {items.map((t, i) => (
        <li key={i} className="flex gap-2">
          <span aria-hidden="true" className="mt-[9px] w-1.5 h-1.5 shrink-0 bg-arcade-rose" />
          <span>{t}</span>
        </li>
      ))}
    </ul>
  );
}

function Callout({ children, tone = 'amber' }) {
  const cls = tone === 'rose' ? 'bg-arcade-rose-soft' : 'bg-[#FEF3C7]';
  return <div className={`arcade-inset ${cls} p-4 text-[13.5px] leading-relaxed text-zinc-800`}>{children}</div>;
}

function NextLinks({ links }) {
  return (
    <nav className="flex flex-wrap gap-2.5" aria-label="다른 안내 페이지">
      {links.map(([key, label]) => (
        <button key={key} onClick={() => navigate(key)} className="arcade-btn h-10 px-4 bg-white text-zinc-900 text-[13px]">
          {label} <Icon name="arrow-right" size={14} />
        </button>
      ))}
    </nav>
  );
}

// ── /guide ──────────────────────────────────────────────────
const FAQ = [
  [
    '13F에 나온 종목을 지금 따라 사도 되나요?',
    '13F는 분기 말 기준 스냅샷이 최대 45일 늦게 공개되는 자료예요. 공시가 뜬 시점에는 이미 팔았을 수도 있고, 매수 가격도 지금과 다를 수 있어요. 거장이 어떤 생각을 했는지 이해하는 참고 자료로 쓰고, 매매 판단은 직접 하셔야 해요.',
  ],
  [
    '데이터는 언제 업데이트되나요?',
    '매주 월요일 오전 9시(한국 시간)에 SEC EDGAR를 확인해 새 공시를 반영해요. 공시는 대부분 2월·5월·8월·11월 중순 마감일 직전에 몰리므로 이 시기에 화면이 크게 바뀌어요.',
  ],
  [
    '뉴스에서 본 매매가 왜 여기엔 없나요?',
    '13F는 미국 상장 주식과 일부 ETF·옵션 같은 "13(f) 증권"만 담아요. 해외 상장 주식, 공매도, 채권, 현금, 비상장 투자는 빠져요. 기밀 처리 승인을 받은 포지션은 나중에 공개되기도 해요.',
  ],
  [
    '국민연금은 왜 컨센서스 집계에서 빠지나요?',
    '국민연금·국부펀드·대학기금 같은 기관은 수백~수천 종목을 분산 보유해서, 넣으면 거의 모든 종목의 "보유 구루 수"가 1씩 부풀어요. 그래서 도감·검색에는 보이지만 거장 컨센서스에서는 따로 비교해요.',
  ],
  [
    '티커 대신 긴 코드가 나오는 종목은 뭔가요?',
    '13F에는 티커 대신 9자리 CUSIP 코드가 적혀 있어요. OpenFIGI로 티커를 찾는데, 우선주·전환 유닛·상장폐지 종목처럼 연결되는 티커가 없으면 회사 이름과 함께 그 9자리 코드를 그대로 보여 드려요.',
  ],
  [
    '금액이 실제 매수 금액인가요?',
    '아니에요. 공시 금액은 분기 말 시장가로 평가한 보유액이에요. 언제 얼마에 샀는지는 13F로 알 수 없어요.',
  ],
];

export function GuidePage() {
  return (
    <PageShell
      badge="HOW TO PLAY"
      title="13F 공시 완벽 가이드"
      lead="워런 버핏이 이번 분기에 무엇을 샀는지는 어떻게 알 수 있을까요? 미국 기관투자자의 분기 보유 내역 보고서인 13F를 처음 보는 분도 오해 없이 읽을 수 있도록 핵심만 정리했어요."
    >
      <Section id="what" stage="STAGE 1" title="13F가 뭔가요?">
        <p>
          <b>Form 13F</b>는 미국 증권거래법 13(f)조에 따라, 운용 재량이 있는 <b>13(f) 증권을 1억 달러 이상</b> 굴리는 기관투자자가
          매 분기 미국 증권거래위원회(SEC)에 내는 보유 내역 보고서예요. 헤지펀드, 자산운용사, 연기금, 보험사, 국부펀드 등이 대상이고,
          누구나 SEC EDGAR에서 원문을 무료로 볼 수 있어요.
        </p>
        <p>보고서에는 분기 마지막 날 기준으로 보유한 종목의 이름, CUSIP 코드, 주식 수, 평가액, 옵션 여부가 적혀 있어요.</p>
        <Bullets
          items={[
            '들어가는 것: 미국 거래소 상장 주식, 일부 ETF, 상장 옵션(콜·풋), 일부 전환사채',
            '빠지는 것: 공매도(숏) 포지션, 해외 상장 주식, 대부분의 채권, 현금, 비상장 기업 지분, 원자재·선물',
            '금액 단위: 2023년부터 달러 단위로 보고해요(이전에는 천 달러 단위). 13F ARCADE는 억·만 달러로 바꿔 보여 드려요.',
          ]}
        />
      </Section>

      <Section id="delay" stage="STAGE 2" title="45일 지연 공시 이해하기">
        <p>
          13F 마감일은 <b>분기 종료 후 45일</b>이에요. 3월 말 보유분은 5월 중순, 6월 말은 8월 중순, 9월 말은 11월 중순, 12월 말은 다음 해 2월 중순까지 내면 돼요.
          그래서 화면에 보이는 포트폴리오는 <b>최대 4개월 반 전</b>의 모습일 수 있어요.
        </p>
        <Bullets
          items={[
            '분기 중간의 매매는 보이지 않아요. 분기 안에 샀다가 판 종목은 13F에 흔적이 남지 않아요.',
            '정정 공시(13F-HR/A)가 나오면 숫자가 바뀔 수 있어요. 새 종목이 추가되는 정정도 있어요.',
            '기밀 처리(Confidential Treatment)를 승인받은 포지션은 1년 가까이 늦게 공개되기도 해요.',
            '공시가 2분기 이상 끊긴 곳은 "오래된 공시"로 표시하고, 이번 분기 매매 집계에서 뺍니다.',
          ]}
        />
        <Callout>
          <b>읽는 요령:</b> 13F는 "지금 무엇을 하고 있나"가 아니라 "지난 분기 말에 어떤 생각을 하고 있었나"를 보여 주는 기록이에요. 여러 분기를 이어 보면 단기 매매보다 큰 방향이 드러나요.
        </Callout>
      </Section>

      <Section id="options" stage="STAGE 3" title="콜·풋 옵션 해석 주의점">
        <p>
          13F의 옵션 금액은 옵션을 산 가격(프리미엄)이 아니라 <b>기초자산 주식의 명목가치</b>예요. 예를 들어 풋옵션 1억 달러는
          "1억 달러어치 주식에 해당하는 풋옵션을 보유"라는 뜻이지, 1억 달러를 걸었다는 뜻이 아니에요.
        </p>
        <Bullets
          items={[
            '콜옵션은 주가 상승, 풋옵션은 주가 하락에 수익이 나는 포지션이에요.',
            '풋옵션이 꼭 하락 베팅은 아니에요. 보유 주식이나 포트폴리오 전체를 지키는 보험(헤지)일 수 있어요.',
            '13F에는 행사가와 만기가 없어서 옵션의 실제 손익 구조는 알 수 없어요.',
            '그래서 13F ARCADE는 컨센서스·비중·MBTI 분류 같은 모든 집계를 현물 주식만으로 계산하고, 옵션은 따로 표시해요.',
          ]}
        />
      </Section>

      <Section id="concentration" stage="STAGE 4" title="상위 5종목 집중도 읽는 법">
        <p>
          <b>상위 5종목 집중도</b>는 현물 보유액 중 비중이 가장 큰 5종목이 차지하는 비율이에요. 버핏처럼 확신 있는 소수 종목에 몰아 담는 투자자는
          60~90%가 나오고, 수천 종목을 기계적으로 담는 퀀트는 10% 안팎으로 낮아요. 시장 전체를 넓게 담는 연기금은 초대형주 비중 때문에 20%대가 나와요.
        </p>
        <Bullets
          items={[
            '집중도가 높은 거장의 신규 매수·비중 확대는 포트폴리오에서 차지하는 몫이 커서, 한 건의 의미가 커요.',
            '집중도가 낮은 곳의 소규모 신규 매수는 의미가 작을 수 있어요. 비중(%)을 함께 보세요.',
            '같은 기관이라도 분기마다 집중도가 크게 바뀌면 전략이 바뀌고 있다는 단서가 돼요.',
          ]}
        />
      </Section>

      <Section id="streaks" stage="STAGE 5" title="연속 매수(Streaks) 읽는 법">
        <p>
          13F ARCADE는 최근 최대 6개 분기의 공시를 이어 붙여, 한 종목을 <b>몇 분기 연속으로 늘렸는지(연속 매수)</b>,
          <b>몇 분기 연속으로 줄였는지(연속 매도)</b>, <b>몇 분기째 보유 중인지</b>를 계산해요. 주식 수가 늘면 매수, 줄면 매도로 셉니다.
        </p>
        <Bullets
          items={[
            '연속 매수 3분기 이상은 한 번에 사지 않고 시간을 들여 모으고 있다는 뜻이에요. 앞으로 주가가 오른다는 뜻은 아니에요.',
            '주가가 올라 평가액만 늘어난 것은 매수로 세지 않아요. 주식 수 기준이에요.',
            '연속 매도는 차익 실현일 수도, 생각이 바뀐 것일 수도 있어요. 전량 매도(청산)인지 함께 확인하세요.',
            '구루 상세에서 종목을 누르면 분기별 비중·주식 수 변화 그래프를 볼 수 있어요.',
          ]}
        />
      </Section>

      <div className="my-6">
        <AdSlot placement="guide" pageKey="guide" />
      </div>

      <Section id="tax" stage="STAGE 6" title="미국주식 13F 투자자 세금·수수료 기초">
        <p>
          13F 공시를 참고해 미국 상장주식을 직접 살펴보는 국내 투자자라면, 수익률 계산 전에 <b>양도소득세·배당소득세·환전 비용</b>의 기본 구조를 이해해 두는 것이 도움이 됩니다.
        </p>
        <Bullets
          items={[
            <>
              <b>해외주식 양도소득세 (연 250만 원 기본공제):</b> 한 해 동안 해외주식을 매도해 얻은 실현 차익(환차익 포함)과 실현 차손을 통산한 순이익에서 <b>연 250만 원</b>을 공제한 뒤, 초과 금액에 <b>22%(양도세 20% + 지방소득세 2%)</b> 세율이 적용됩니다. 매년 5월에 종합소득과 별도로 신고·납부합니다.
            </>,
            <>
              <b>미국주식 배당소득세 (현지 15% 원천징수):</b> 미국 기업이 지급하는 배당금은 한미 조세조약에 따라 일반적으로 미국에서 <b>15%</b>가 원천징수된 뒤 입금됩니다. 국내 금융소득종합과세 기준(연 2,000만 원)과 합산 여부는 개인 상황에 따라 달라질 수 있습니다.
            </>,
            <>
              <b>환전 스프레드와 거래 수수료:</b> 원화를 달러로 바꿀 때 적용되는 매매기준율 대비 우대율(환전 스프레드)과 해외주식 매수·매도 시 발생하는 위탁 수수료, 미국 SEC Fee 같은 유관기관 제비용이 실질 수익률에 영향을 줍니다.
            </>,
          ]}
        />
        <Callout>
          세법과 수수료 체계는 시점·개인의 거주자 요건·금융소득 규모에 따라 달라질 수 있어요. 위 내용은 일반적인 제도 개념 정리이며, 세무 신고나 절세 판단은 국세청 안내 또는 세무 전문가에게 확인하세요.
        </Callout>
      </Section>

      <Section id="etf-vs-13f" stage="STAGE 7" title="ETF vs 거장 13F 포트폴리오 활용법">
        <p>
          지수를 따라가는 <b>대표 ETF(S&amp;P 500·나스닥100 등)</b>와 <b>월가 거장의 13F 포트폴리오</b>는 성격이 전혀 다른 도구예요. 둘의 차이를 알고 나란히 보면 13F를 훨씬 안전하고 입체적으로 읽을 수 있습니다.
        </p>
        <div className="overflow-hidden rounded-lg border-2 border-arcade-ink">
          <table className="w-full text-left text-[13px]">
            <caption className="sr-only">지수 ETF와 거장 13F 포트폴리오 비교</caption>
            <thead className="bg-arcade-ink text-white">
              <tr>
                <th scope="col" className="px-3 py-2 font-extrabold w-28">비교 항목</th>
                <th scope="col" className="px-3 py-2 font-extrabold">지수 ETF</th>
                <th scope="col" className="px-3 py-2 font-extrabold">거장 13F 참고</th>
              </tr>
            </thead>
            <tbody>
              <tr className="border-t border-dashed border-zinc-300 bg-white align-top">
                <th scope="row" className="px-3 py-2 font-bold text-zinc-900">정보 시차</th>
                <td className="px-3 py-2 text-zinc-700">구성 종목이 매일 공개되며 실시간 추적</td>
                <td className="px-3 py-2 text-zinc-700">분기 말 기준 <b>최대 45일 지연</b> 공시</td>
              </tr>
              <tr className="border-t border-dashed border-zinc-300 bg-white align-top">
                <th scope="row" className="px-3 py-2 font-bold text-zinc-900">분산·집중</th>
                <td className="px-3 py-2 text-zinc-700">수백 개 종목에 자동 분산, 개별 기업 리스크 완화</td>
                <td className="px-3 py-2 text-zinc-700">집중 투자자는 상위 5종목이 60~90%에 달하기도 함</td>
              </tr>
              <tr className="border-t border-dashed border-zinc-300 bg-white align-top">
                <th scope="row" className="px-3 py-2 font-bold text-zinc-900">리밸런싱</th>
                <td className="px-3 py-2 text-zinc-700">지수 규칙에 따라 자동 조정(운용보수 발생)</td>
                <td className="px-3 py-2 text-zinc-700">분기 중간 매매는 비공개라 직접 추적·검증 필요</td>
              </tr>
              <tr className="border-t border-dashed border-zinc-300 bg-white align-top">
                <th scope="row" className="px-3 py-2 font-bold text-zinc-900">활용 포인트</th>
                <td className="px-3 py-2 text-zinc-700">시장 평균 흐름과 자산배분의 기준점</td>
                <td className="px-3 py-2 text-zinc-700">거장들의 섹터 시각·기업 리서치 아이디어 발굴</td>
              </tr>
            </tbody>
          </table>
        </div>
        <Bullets
          items={[
            '13F에 자주 등장하는 섹터나 연속 매수 종목이 지수 비중과 얼마나 다른지 비교해 보면 거장들의 차별화된 시각이 보입니다.',
            '공시 시차 때문에 매매 타이밍을 그대로 따라 하는 대신, 관심 기업 목록을 추리고 재무제표와 사업 모델을 직접 공부하는 출발점으로 활용해 보세요.',
            '이 비교 역시 정보 제공을 위한 개념 안내이며, 특정 ETF나 개별 종목의 매수·매도 권유가 아닙니다.',
          ]}
        />
      </Section>

      <Section id="faq" stage="BONUS" title="자주 묻는 질문">
        <dl className="space-y-4">
          {FAQ.map(([q, a]) => (
            <div key={q} className="arcade-inset p-4">
              <dt className="flex gap-2 text-[14.5px] font-black text-zinc-900">
                <span className="font-arcade text-[11px] text-arcade-rose mt-0.5">Q</span>
                {q}
              </dt>
              <dd className="mt-1.5 text-[13.5px] leading-relaxed text-zinc-700">{a}</dd>
            </div>
          ))}
        </dl>
      </Section>

      <Callout tone="rose">
        13F ARCADE의 모든 정보는 SEC 공식 공시를 정리한 참고 자료이며, 특정 종목의 매수·매도를 권유하는 투자 조언이 아닙니다.{' '}
        <button onClick={() => navigate('privacy')} className="underline font-bold">면책 조항 보기</button>
      </Callout>
      <NextLinks links={[['read', '읽을거리'], ['gurus', '구루 도감 보러 가기'], ['about', '서비스 소개']]} />
    </PageShell>
  );
}

// ── /privacy ────────────────────────────────────────────────
export function PrivacyPage({ now = null }) {
  const { effectiveDate, notices } = privacyTimeline(now || new Date());
  return (
    <PageShell
      badge="PRIVACY & DISCLAIMER"
      title="개인정보처리방침 & 면책 조항"
      lead={`13F ARCADE(${SITE_HOST}, 이하 "서비스")는 이용자의 개인정보를 꼭 필요한 만큼만 수집하고, 목적이 끝나면 지체 없이 파기합니다. 이 방침은 ${effectiveDate}부터 적용됩니다.`}
    >
      {notices.map((n) => (
        <section key={n.title} className="arcade-card p-5 space-y-2" data-testid="privacy-notice">
          <h2 className="text-[15px] font-black text-zinc-900">{n.title}</h2>
          <p className="text-[13px] text-zinc-700 leading-relaxed break-keep">{n.upcoming ? '아래 내용을 더 분명히 적어 적용합니다.' : '아래 내용이 방침에 더해졌습니다.'}</p>
          <Bullets items={n.items} />
        </section>
      ))}

      <Section id="collect" stage="01" title="수집하는 개인정보와 방법">
        <Bullets
          items={[
            <>
              <b>13F 공시 알림 신청(선택):</b> 이메일 주소, 신청한 화면(홈·구루 상세), 신청한 구루 식별값, 신청 일시, 유입 경로(처음 들어온 링크의 utm 값, 이전 사이트의 도메인, 처음 연 페이지 경로). 이용자가 신청 폼에 직접 입력하고 동의했을 때만 수집합니다. 유입 경로는 신청 전까지 이용자 기기의 로컬 저장소에 최대 30일 보관되며, 신청하지 않으면 이용자별로 서버에 저장되지 않습니다(아래 &lsquo;기능 이용 횟수&rsquo;의 합계는 제외).
            </>,
            <>
              <b>로그인(선택):</b> 투자성향 결과를 저장하려고 카카오·구글 로그인을 이용하면, 로그인 제공자가 전달하는 계정 식별값과 이메일, 그리고 저장한 투자성향 유형을 보관합니다.
            </>,
            <>
              <b>방문 통계(자동):</b> Vercel Web Analytics로 방문한 페이지 경로, 유입 경로(어느 사이트·링크에서 왔는지), 국가, 브라우저·기기 종류를 집계합니다. 쿠키를 쓰지 않으며 개인을 식별하지 않는 통계 형태로만 확인합니다.
            </>,
            <>
              <b>13F 예측 게임(선택):</b> {PRIVACY_GAMES.predict}
            </>,
            <>
              <b>기능 이용 횟수(자동):</b> {PRIVACY_GAMES.counts}
            </>,
            <>
              <b>브라우저 저장소:</b> 투자성향 테스트 결과는 이용자 기기의 로컬 저장소(localStorage)에 저장되며 서버로 전송되지 않습니다. 브라우저 설정에서 언제든 지울 수 있습니다.
            </>,
          ]}
        />
      </Section>

      <Section id="purpose" stage="02" title="이용 목적">
        <Bullets
          items={[
            '알림 이메일: 신청 확인(환영) 메일 1회, 새 13F 공시 주간 요약 발송(새 공시가 올라온 주의 월요일 아침), 알림 수요 파악(신청 화면·구루별·유입 경로별 통계)',
            '로그인 정보: 투자성향 결과 저장과 불러오기',
            '방문 통계: 인기 페이지와 유입 경로를 파악해 서비스 개선',
          ]}
        />
        <p>수집한 이메일을 광고성 정보 발송이나 제3자 제공에 쓰지 않습니다.</p>
      </Section>

      <Section id="retention" stage="03" title="보관 기간과 수신 거부·철회">
        <Bullets
          items={[
            <>
              알림 이메일은 <b>수신 거부(구독 철회) 시까지</b> 보관하며, 철회 요청을 받으면 지체 없이 삭제합니다. 서비스를 종료할 때도 모두 파기합니다.
            </>,
            '모든 알림 메일 하단의 수신 거부 링크를 누르거나, 받은 알림 메일에 "수신 거부"라고 회신하면 철회됩니다.',
            '이용자는 언제든 자신의 개인정보 열람·정정·삭제·처리 정지를 요청할 수 있고, 동의를 거부할 수 있습니다. 동의하지 않으면 알림 메일만 받을 수 없고 다른 기능은 그대로 이용할 수 있습니다.',
            '로그인 정보는 회원이 탈퇴를 요청하면 지체 없이 삭제합니다.',
          ]}
        />
      </Section>

      <Section id="processors" stage="04" title="처리 위탁과 국외 이전">
        <p>서비스 운영을 위해 아래 업체의 인프라를 사용합니다. 각 업체는 정해진 목적 외에는 개인정보를 이용하지 않습니다.</p>
        <Bullets
          items={[
            'Supabase Inc. — 데이터베이스·로그인 인증 (데이터 저장 위치: 대한민국 서울 리전)',
            PRIVACY_GAMES.kakao,
            'Vercel Inc. (미국) — 웹사이트 호스팅과 방문 통계. 접속 시 네트워크를 통해 이전되며, 서비스 이용 기간 동안 처리됩니다.',
            'Resend (Plus Five Five, Inc., 미국) — 13F 알림 메일 발송. 알림을 신청한 이메일 주소가 메일을 보낼 때마다 네트워크를 통해 이전되며, 수신 거부 시까지 처리됩니다.',
          ]}
        />
      </Section>

      <Section id="ads" stage="05" title="쿠키와 광고">
        <p>
          서비스에는 <b>Google AdSense</b>와 <b>카카오 애드핏(AdFit)</b> 광고가 게재될 수 있습니다. Google을 포함한 제3자 광고 사업자는
          <b>Google DART 쿠키</b>를 비롯한 쿠키를 사용해 이용자가 이 사이트나 다른 사이트를 방문한 기록을 바탕으로 광고를 보여 줄 수 있습니다.
        </p>
        <Bullets
          items={[
            <>
              Google 맞춤 광고는 Google 광고 설정(
              <a href="https://adssettings.google.com" target="_blank" rel="noopener noreferrer" className="underline font-bold text-zinc-900">adssettings.google.com</a>
              )에서 끌 수 있으며, Google의 광고 쿠키 사용 정책은{' '}
              <a href="https://policies.google.com/technologies/ads" target="_blank" rel="noopener noreferrer" className="underline font-bold text-zinc-900">policies.google.com/technologies/ads</a>
              에서 확인할 수 있습니다.
            </>,
            <>
              제3자 광고 사업자의 맞춤형 광고 쿠키 사용은{' '}
              <a href="https://www.aboutads.info/choices/" target="_blank" rel="noopener noreferrer" className="underline font-bold text-zinc-900">aboutads.info/choices</a>
              에서 선택적으로 거부할 수 있습니다.
            </>,
            '카카오 애드핏 광고도 브라우저 쿠키 설정에서 차단하거나 삭제할 수 있습니다.',
            '브라우저 설정에서 모든 쿠키 저장을 거부할 수 있지만, 일부 기능이 제대로 동작하지 않을 수 있습니다.',
            <>
              구루 상세의 <b>"이 거장의 필독서"</b> 추천 링크가 표시되는 경우 쿠팡 파트너스 등 제휴 링크입니다. 링크를 누르면 해당 쇼핑몰로 이동하며, 구매 기록 확인을 위해 쿠키가 사용될 수 있습니다.
              쿠팡 파트너스 링크가 표시되는 경우 해당 활동의 일환으로 이에 따른 일정액의 수수료를 제공받을 수 있습니다.
            </>,
          ]}
        />
      </Section>

      <Section id="contact" stage="06" title="개인정보 보호책임자와 문의">
        <p>
          개인정보와 관련한 문의·열람·삭제 요청은 {CONTACT_EMAIL ? (
            <a href={`mailto:${CONTACT_EMAIL}`} className="underline font-bold text-zinc-900">{CONTACT_EMAIL}</a>
          ) : (
            '받은 알림 메일에 회신하는 방법'
          )}
          으로 보내 주세요. 접수한 요청은 지체 없이 처리하고 결과를 알려 드립니다.
        </p>
        <p>개인정보 침해에 대한 상담이 필요하면 개인정보침해 신고센터(국번 없이 118)나 개인정보 분쟁조정위원회(1833-6972)에 문의할 수 있습니다.</p>
      </Section>

      <Section id="disclaimer" stage="07" title="면책 조항">
        <Bullets
          items={[
            <>
              <b>데이터 출처:</b> 보유 종목·금액은 미국 증권거래위원회(SEC) EDGAR에 제출된 <b>Form 13F-HR 공식 공시</b>를 그대로 정리한 것이며, CUSIP→티커 변환에는 OpenFIGI를 사용합니다.
            </>,
            '13F는 분기 종료 후 최대 45일 뒤에 공개되는 과거 시점 자료로, 현재 보유 상태와 다를 수 있습니다. 공매도·해외 주식·채권·현금은 포함되지 않습니다.',
            '자동 수집·변환 과정에서 정정 공시 반영 지연, 티커 변환 오류 등 부정확한 내용이 있을 수 있으며, 서비스는 정보의 완전성과 정확성을 보증하지 않습니다.',
            <>
              <b>투자 조언이 아닙니다.</b> 서비스의 모든 내용(순위, 컨센서스, 요약, 투자성향 결과 포함)은 정보 제공 목적이며 특정 종목의 매수·매도를 권유하지 않습니다. 투자 판단과 그 결과의 책임은 이용자 본인에게 있습니다.
            </>,
            '투자성향 테스트는 재미와 학습을 위한 콘텐츠이며 금융투자상품 적합성 평가가 아닙니다.',
            '서비스에 등장하는 인물·기관은 서비스와 제휴하거나 서비스를 보증하지 않습니다.',
          ]}
        />
      </Section>

      <p className="text-[12px] text-zinc-600 px-1">시행일: {effectiveDate}. 내용이 바뀌면 이 페이지에서 시행 7일 전에 알려 드립니다.</p>
      <NextLinks links={[['guide', '13F 공시 가이드'], ['about', '서비스 소개']]} />
    </PageShell>
  );
}

// ── /about ──────────────────────────────────────────────────
const LINEUP = [
  ['한국 투자자 관심 1순위', 7, '워런 버핏, 국민연금, 캐시 우드, 마이클 버리, 드러켄밀러, 빌 애크먼, 레이 달리오'],
  ['가치·집중 투자', 12, '하워드 막스, 세스 클라만, 모니시 파브라이, 리 루, 테리 스미스, 조엘 그린블라트 등'],
  ['행동주의·이벤트', 5, '칼 아이칸, 넬슨 펠츠, 대니얼 로브, 폴 싱어, 크리스토퍼 혼'],
  ['성장·테크', 6, '타이거 글로벌, 론 파인, 코투, 바이킹 글로벌, 알티미터, 켄 피셔'],
  ['매크로', 3, '조지 소로스, 데이비드 테퍼, 빌 게이츠 재단'],
  ['국부펀드·중앙은행·대학기금', 5, '한국투자공사(KIC), 사우디 PIF, 테마섹, 스위스 중앙은행, 하버드 대학기금'],
  ['퀀트·멀티스트래티지', 5, '르네상스, 시타델, 포인트72, 투시그마, 밀레니엄'],
  ['글로벌 테크·AI·패밀리 오피스', 4, '베일리 기포드, 시추에이셔널 어웨어니스, 드래고니어, 마이클 델 재단'],
];

export function ServiceAboutPage() {
  const total = LINEUP.reduce((s, [, n]) => s + n, 0);
  return (
    <PageShell
      badge="ABOUT THIS GAME"
      title="13F ARCADE 서비스 소개"
      lead="월가 거장들이 이번 분기에 무엇을 사고팔았는지, 영어 원문 공시를 뒤지지 않고 한국어로 한눈에. 13F ARCADE는 SEC 공식 13F 공시를 오락실 캐릭터 도감처럼 쉽게 읽을 수 있게 만든 무료 서비스예요."
    >
      <Section id="why" stage="WHY" title="기획 의도">
        <p>
          "버핏이 애플을 팔았다", "버리가 풋옵션을 샀다" 같은 뉴스는 매 분기 쏟아지지만, 원문인 13F는 영어로 된 XML 표라 일반 투자자가 직접 확인하기 어렵습니다.
          그 사이 숫자가 과장되거나 옵션 명목가치를 실제 베팅 금액처럼 전하는 오해도 생겨요.
        </p>
        <p>
          13F ARCADE는 <b>원문 공시를 그대로 가져와 한국어로, 오해 없이</b> 보여 주는 것을 목표로 합니다. 한 기관의 포트폴리오뿐 아니라 여러 거장이
          동시에 사거나 판 종목(컨센서스), 여러 분기 연속으로 모으는 종목(연속 매수)처럼 원문만 봐서는 알기 어려운 흐름을 찾아 드려요.
          가볍게 시작할 수 있도록 내 투자성향과 닮은 거장을 찾는 테스트도 함께 준비했어요.
        </p>
      </Section>

      {/* v28: 운영자와 검수 방법 (문장은 site.js — 검색용 HTML 과 같은 내용) */}
      {ABOUT_OPERATOR.map((s) => (
        <Section key={s.id} id={s.id} stage={s.stage} title={s.title}>
          {s.paras?.map((t) => <p key={t}>{t}</p>)}
          {s.items && <Bullets items={s.items.map((t) => parseInline(t).map((x, i) => (x.href ? <a key={i} href={x.href} className="underline font-bold text-zinc-900">{x.label}</a> : <React.Fragment key={i}>{x.text}</React.Fragment>)))} />}
          {s.id === 'editorial' && CONTACT_EMAIL && (
            <p>
              틀린 내용이나 궁금한 점은 <a href={`mailto:${CONTACT_EMAIL}`} className="underline font-bold text-zinc-900">{CONTACT_EMAIL}</a>으로 보내 주세요.
            </p>
          )}
        </Section>
      ))}

      <Section id="lineup" stage="SELECT" title={`${total}개 기관 선정 기준`}>
        <Bullets
          items={[
            '한국 투자자가 자주 찾는 거장과 운용 철학이 뚜렷한 운용사를 우선했고, 비교 기준이 되는 연기금·국부펀드·퀀트도 함께 담았어요.',
            '모든 기관은 SEC EDGAR에 등록된 고유번호(CIK)와 실제 기관명을 대조해 확인했고, 13F-HR을 실제로 제출한 기록이 있는 곳만 넣었어요. 마이클 버리(사이언)처럼 최근 분기 공시가 없는 곳은 마지막 공시를 보여 주고, 이번 분기 집계에서는 빼요. 동기화할 때마다 기관명 대조를 다시 하고, 하나라도 다르면 데이터를 쓰지 않아요.',
            '국민연금·국부펀드·중앙은행·대학기금·재단 같은 기관(8곳)은 수많은 종목을 분산 보유해 집계를 왜곡하므로 거장 컨센서스에서 빼고 따로 비교해요.',
            '수천 종목을 기계적으로 담는 초대형 퀀트·인덱스형(6곳)은 도감·순위·검색에는 보이지만 기본 컨센서스에서는 빠지고, 선택하면 포함할 수 있어요.',
          ]}
        />
        <div className="overflow-hidden rounded-lg border-2 border-arcade-ink">
          <table className="w-full text-left text-[13px]">
            <caption className="sr-only">분야별 수집 대상 기관 수</caption>
            <thead className="bg-arcade-ink text-white">
              <tr>
                <th scope="col" className="px-3 py-2 font-extrabold">분야</th>
                <th scope="col" className="px-3 py-2 font-extrabold text-right w-14">수</th>
                <th scope="col" className="px-3 py-2 font-extrabold hidden sm:table-cell">대표 기관</th>
              </tr>
            </thead>
            <tbody>
              {LINEUP.map(([name, n, ex]) => (
                <tr key={name} className="border-t border-dashed border-zinc-300 bg-white align-top">
                  <th scope="row" className="px-3 py-2 font-bold text-zinc-900">
                    {name}
                    <span className="block sm:hidden text-[12px] font-medium text-zinc-600 mt-0.5">{ex}</span>
                  </th>
                  <td className="px-3 py-2 text-right font-stat font-bold text-zinc-900">{n}</td>
                  <td className="px-3 py-2 text-zinc-700 hidden sm:table-cell">{ex}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Section>

      <Section id="sync" stage="AUTO SAVE" title="주간 자동 동기화 방식">
        <ol className="space-y-2.5 list-none">
          {[
            ['매주 월요일 오전 9시(한국 시간)', `자동 작업이 SEC EDGAR에서 ${total}개 기관의 최신 13F-HR과 정정 공시를 확인해요.`],
            ['원문 정보표 수집', '공시의 보유 내역 XML을 내려받아 같은 종목의 분할 행을 합치고, 옵션(콜·풋)은 현물과 분리해요.'],
            ['티커 변환', 'CUSIP 코드를 OpenFIGI로 티커에 연결해요. 연결되지 않으면 9자리 코드를 그대로 보여 드려요.'],
            ['검증 후 반영', '기관명 대조, 공시 표지의 합계와 행 합계 대조, 티커 연결 비율, 기존 데이터 대비 급감 여부를 모두 통과해야 데이터베이스에 반영해요. 실패하면 기존 데이터를 그대로 유지해요.'],
            ['분기 히스토리', '최근 최대 6개 분기를 이어 붙여 신규·추가·축소·청산과 연속 매수·매도를 계산해요.'],
          ].map(([t, d], i) => (
            <li key={t} className="flex gap-3">
              <span className="font-arcade text-[11px] w-7 h-7 shrink-0 rounded border-2 border-arcade-ink bg-arcade-gold text-zinc-900 flex items-center justify-center">{i + 1}</span>
              <span>
                <b>{t}</b> — {d}
              </span>
            </li>
          ))}
        </ol>
        <Callout>
          13F ARCADE는 정보 제공 서비스이며 투자 조언을 하지 않아요. 데이터 출처와 한계는{' '}
          <button onClick={() => navigate('guide')} className="underline font-bold">13F 공시 가이드</button>와{' '}
          <button onClick={() => navigate('privacy')} className="underline font-bold">면책 조항</button>에서 자세히 볼 수 있어요.
          {CONTACT_EMAIL ? (
            <>
              {' '}제휴·문의: <a href={`mailto:${CONTACT_EMAIL}`} className="underline font-bold">{CONTACT_EMAIL}</a>
            </>
          ) : null}
        </Callout>
      </Section>

      <NextLinks links={[['read', '읽을거리'], ['gurus', '구루 도감 보러 가기'], ['mbti', '내 구루 찾기 (MBTI)']]} />
    </PageShell>
  );
}
