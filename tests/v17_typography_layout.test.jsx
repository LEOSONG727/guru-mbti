// @vitest-environment jsdom
// v17 타이포그래피 · 글꼴(Chakra Petch) · 줄바꿈(keep-all) · 겹침 버그 수정 · 시맨틱 <a> · YMYL 면책 검증
import { describe, it, expect, afterEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import React from 'react';
import { render, screen, cleanup, within } from '@testing-library/react';
import { ConsensusView } from '../src/components/ConsensusView.jsx';
import { GuruDetailV4 } from '../src/components/GuruDetailV4.jsx';
import { GuruDexCard } from '../src/components/GuruDex.jsx';
import { StockSearchView } from '../src/components/StockSearchView.jsx';
import { RadarView } from '../src/components/RadarView.jsx';
import { RankingView } from '../src/components/RankingView.jsx';
import { mapGuruRow, mapHoldingRow } from '../src/lib/consensus.js';
import { finalizeDataset } from '../src/lib/dataSource.js';
import { splitKoreanClauses } from '../src/lib/krFormat.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

afterEach(cleanup);

/** 광고 자리(광고 코드가 없으면 X 팔로우 배너)가 렌더됐는지: 소스 글자 대신 실제 화면을 본다 */
function adOrPromo(container, placement) {
  return container.querySelector(`[data-testid="ad-slot-${placement}"], [data-testid="promo-slot-${placement}"]`);
}

function makeFixture() {
  const g = (id, nameKr, extra = {}) =>
    mapGuruRow({
      id,
      name_en: id,
      name_kr: nameKr,
      firm_name: `${nameKr} Asset Management Long Firm Name Corp`,
      category: 'guru',
      mbti_type: 'FCVS',
      portfolio_value_usd: 100_000_000_000,
      prev_portfolio_value_usd: 95_000_000_000,
      period_of_report: '2026-06-30',
      filing_date: '2026-08-14',
      filing_url: 'https://www.sec.gov/Archives/edgar/data/1/13f.xml',
      ...extra,
    });
  const h = (guru_id, ticker, company_name, weight, change_code, extra = {}) =>
    mapHoldingRow({
      guru_id,
      ticker,
      company_name,
      weight,
      change_code,
      change_type: 'x',
      change_percent: change_code === 'REDUCE' ? 12 : 20,
      position_type: 'STOCK',
      value_usd: weight * 1_000_000_000,
      shares_held: weight * 5_000_000, // reportedPrice = $200
      source: 'sec',
      ...extra,
    });

  const gurus = [
    g('warren-buffett', '워런 버핏', { mbti_type: 'FCVS' }),
    g('cathie-wood', '캐시 우드', { mbti_type: 'FTGA' }),
    g('bill-ackman', '빌 애크먼', { mbti_type: 'FCVS' }),
    g('michael-burry', '마이클 버리', { mbti_type: 'MCVS' }),
    g('nps', '국민연금', { category: 'institution', mbti_type: 'FOVA' }),
  ];

  const holdings = [
    h('warren-buffett', 'AAPL', 'Apple Inc', 30, 'ADD'),
    h('warren-buffett', 'MSFT', 'Microsoft Corporation', 20, 'NEW'),
    h('warren-buffett', 'META', 'Meta Platforms Inc', 10, 'REDUCE'),
    h('warren-buffett', 'GOOGL', 'Alphabet Inc', 10, 'HOLD'),
    h('warren-buffett', 'NVDA', 'NVIDIA Corporation', 5, 'NEW', { position_type: 'CALL' }),
    h('warren-buffett', 'TSLA', 'Tesla Inc', 3, 'NEW', { position_type: 'PUT' }),

    h('cathie-wood', 'META', 'Meta Platforms Inc', 20, 'ADD'),
    h('cathie-wood', 'MSFT', 'Microsoft Corporation', 15, 'NEW'),
    h('cathie-wood', 'NVDA', 'NVIDIA Corporation', 25, 'ADD'),
    h('cathie-wood', 'AAPL', 'Apple Inc', 10, 'REDUCE'),

    h('bill-ackman', 'GOOGL', 'Alphabet Inc', 25, 'ADD'),
    h('bill-ackman', 'MSFT', 'Microsoft Corporation', 20, 'ADD'),

    h('michael-burry', 'META', 'Meta Platforms Inc', 15, 'SELL', { value_usd: 0, prev_value_usd: 5_000_000_000 }),
    h('michael-burry', 'NVDA', 'NVIDIA Corporation', 10, 'REDUCE'),

    h('nps', 'AAPL', 'Apple Inc', 5, 'ADD'),
    h('nps', 'MSFT', 'Microsoft Corporation', 4, 'ADD'),
  ];

  return finalizeDataset({ gurus, holdings }, 'live');
}

const PRICES_FIXTURE = {
  status: 'ready',
  updatedAt: '2026-08-18T00:00:00Z',
  prices: {
    AAPL: { p: 170, r1y: 12.5 }, // -15% discount vs $200
    MSFT: { p: 180, r1y: 18.0 },
    META: { p: 210, r1y: 25.0 },
    NVDA: { p: 190, r1y: 42.0 },
  },
  benchmarks: {
    SPY: { p: 580, r1y: 15.0 },
    QQQ: { p: 500, r1y: 21.0 },
  },
};

describe('v17 글꼴·줄바꿈 CSS 불변식', () => {
  it('src/index.css 는 Silkscreen 을 제거하고 Chakra Petch + keep-all 을 적용한다', () => {
    const css = fs.readFileSync(path.join(ROOT, 'src/index.css'), 'utf8');
    expect(css).not.toContain('Silkscreen');
    expect(css).toContain('Chakra+Petch:wght@600;700');
    expect(css).toContain('"Chakra Petch"');
    expect(css).toContain('word-break: keep-all');
    expect(css).toContain('overflow-wrap: break-word');
  });

  it('src/ 전체에 Silkscreen 잔존 참조가 없다', () => {
    const srcDir = path.join(ROOT, 'src');
    const walk = (d) =>
      fs.readdirSync(d, { withFileTypes: true }).flatMap((ent) => {
        const full = path.join(d, ent.name);
        return ent.isDirectory() ? walk(full) : [full];
      });
    for (const file of walk(srcDir)) {
      if (!/\.(js|jsx|css|html)$/.test(file)) continue;
      const content = fs.readFileSync(file, 'utf8');
      expect(content, file).not.toContain('Silkscreen');
    }
  });
});

describe('v17 ConsensusView — GuruNames block truncate · 시맨틱 링크', () => {
  it('GuruNames 는 block + truncate 클래스로 우측 수량과 겹치지 않으며 종목 행은 <a href="/stock/..."> 이다', () => {
    const data = makeFixture();
    const { container } = render(<ConsensusView data={data} savedMbti="FCVS" />);
    expect(adOrPromo(container, 'consensus')).toBeTruthy();
    const stockLinks = [...container.querySelectorAll('a[href="/stock/MSFT"]')];
    expect(stockLinks.length).toBeGreaterThan(0);
    // SectorBadge 는 종목명과 같은 1행이 아니라 보조 줄로 내려가 종목명 너비를 확보한다
    const msftRow = stockLinks[0];
    expect(msftRow.textContent).toContain('마이크로소프트');
    // 구루 이름 줄은 한 줄로 자르고(truncate) 블록으로 내려 우측 수량과 겹치지 않는다
    const names = [...msftRow.querySelectorAll('span.truncate')].find((el) => /버핏|애크먼|우드/.test(el.textContent));
    expect(names).toBeTruthy();
    expect(names.className).toContain('block');
  });
});

describe('v17 GuruDetailV4 — 3줄 요약 break-keep · 크로스셀 · 광고 여백', () => {
  it('유사 구루 및 대표 /vs/:pair 맞대결 크로스셀과 시맨틱 종목 링크를 렌더링한다', () => {
    const data = makeFixture();
    const { container } = render(<GuruDetailV4 data={data} guruId="warren-buffett" />);
    const crossSell = screen.getByTestId('guru-cross-sell');
    expect(crossSell.textContent).toContain('빌 애크먼'); // 같은 FCVS
    const vsLink = crossSell.querySelector('a[href="/vs/warren-buffett-vs-cathie-wood"]');
    expect(vsLink).toBeTruthy();

    // 주요 종목 행이 시맨틱 <a>
    expect(container.querySelector('a[href="/stock/AAPL"]')).toBeTruthy();
    expect(container.querySelector('a[href="/guru/warren-buffett/stock/AAPL"]')).toBeTruthy();

    // 광고 슬롯은 my-6 여백 래퍼 안에 위치
    const slot = adOrPromo(container, 'guru');
    expect(slot).toBeTruthy();
    expect(slot.closest('.my-6')).toBeTruthy();
  });
});

describe('v17 GuruDexCard — TOP 3 정렬 · 간결한 옵션 주석 · 시맨틱 링크', () => {
  it('옵션 주석이 간결한 break-keep 문구이며 카드 열기 버튼은 <a href="/guru/..."> 이다', () => {
    const data = makeFixture();
    const guru = data.gurusById['warren-buffett'];
    const holdings = data.holdingsByGuru['warren-buffett'];
    render(<GuruDexCard guru={guru} holdings={holdings} />);

    const note = screen.getByTestId('option-note');
    expect(note.textContent).toBe('옵션(콜·풋) 2건 별도 집계 · 카드 열기에서 확인');
    expect(note.className).toContain('break-keep');

    const tabs = screen.getAllByRole('tab');
    expect(tabs[0].className).toContain('items-center');
    expect(tabs[0].className).not.toContain('items-baseline');
    expect(tabs[0].textContent).toContain('TOP 3');
    expect(tabs[0].textContent).toContain('매수');

    const openLink = screen.getByRole('link', { name: /카드 열기/ });
    expect(openLink.getAttribute('href')).toBe('/guru/warren-buffett');
  });
});

describe('v17 한국어 절(clause) 줄바꿈 및 text-wrap: pretty', () => {
  it('splitKoreanClauses 는 괄호 안 쉼표는 유지하고 괄호 밖 ", " 에서만 분리한다', () => {
    expect(splitKoreanClauses('가장 크게 늘린 종목은 레나(LEN, +98.6%), 가장 크게 줄인 종목은 캐피탈원(COF, -61.7%)입니다.')).toEqual([
      '가장 크게 늘린 종목은 레나(LEN, +98.6%),',
      '가장 크게 줄인 종목은 캐피탈원(COF, -61.7%)입니다.',
    ]);
    expect(splitKoreanClauses('워런 버핏은 이번 분기 29개 종목(현물 3,042억 달러)을 보고했으며, 상위 5종목 집중도 68.5%를 유지했습니다.')).toEqual([
      '워런 버핏은 이번 분기 29개 종목(현물 3,042억 달러)을 보고했으며,',
      '상위 5종목 집중도 68.5%를 유지했습니다.',
    ]);
    expect(splitKoreanClauses('신규 편입은 1종목(벤딩 스푼스)이고, 전량 매도한 종목은 없습니다.')).toEqual([
      '신규 편입은 1종목(벤딩 스푼스)이고,',
      '전량 매도한 종목은 없습니다.',
    ]);
    expect(splitKoreanClauses('')).toEqual([]);
  });

  it('GuruDetailV4 3줄 요약은 절 단위 inline-block 으로 렌더하고 닫는 괄호+어미를 whitespace-nowrap 으로 묶는다', () => {
    const data = finalizeDataset(
      {
        gurus: [
          mapGuruRow({
            id: 'warren-buffett',
            name_en: 'Warren Buffett',
            name_kr: '워런 버핏',
            firm_name: 'Berkshire Hathaway',
            category: 'guru',
            mbti_type: 'FCVS',
            portfolio_value_usd: 304200000000,
            quarter: '2026-Q3',
            period_of_report: '2026-09-30',
            filing_date: '2026-11-16',
          }),
        ],
        holdings: [
          mapHoldingRow({ guru_id: 'warren-buffett', ticker: 'LEN', company_name: 'Lennar', weight: 30, value_usd: 90000000000, change_code: 'ADD', change_percent: 98.6, position_type: 'STOCK', quarter: '2026-Q3', period_of_report: '2026-09-30' }),
          mapHoldingRow({ guru_id: 'warren-buffett', ticker: 'COF', company_name: 'Capital One', weight: 20, value_usd: 60000000000, change_code: 'REDUCE', change_percent: 61.7, position_type: 'STOCK', quarter: '2026-Q3', period_of_report: '2026-09-30' }),
        ],
        lastSyncedAt: '2026-12-15T00:00:00Z',
      },
      'live',
    );
    const { container } = render(<GuruDetailV4 data={data} guruId="warren-buffett" />);
    const items = container.querySelectorAll('ol li');
    expect(items.length).toBe(3);

    const line2 = items[1];
    expect(line2.textContent).toBe('2가장 크게 늘린 종목은 레나(LEN, +98.6%), 가장 크게 줄인 종목은 캐피탈원(COF, -61.7%)입니다.');
    const clauses = line2.querySelectorAll('span.inline-block.max-w-full');
    expect(clauses.length).toBe(2);
    expect(clauses[0].textContent).toBe('가장 크게 늘린 종목은 레나(LEN, +98.6%),');
    expect(clauses[1].textContent).toBe('가장 크게 줄인 종목은 캐피탈원(COF, -61.7%)입니다.');

    const nowrapTail = Array.from(line2.querySelectorAll('span.whitespace-nowrap')).map((el) => el.textContent);
    expect(nowrapTail).toContain('-61.7%)입니다.');
  });

  it('src/index.css 는 p, li 에 text-wrap: pretty 를 적용한다', () => {
    const css = fs.readFileSync(path.join(ROOT, 'src/index.css'), 'utf8');
    expect(css).toMatch(/p,\s*li\s*\{\s*text-wrap:\s*pretty;/);
  });
});

describe('v17 StockSearchView — firmName block truncate · YMYL 면책 · 크로스셀', () => {
  it('할인 배지 옆에 짧은 면책 문구, 테마·레이더·동일 섹터 크로스셀, 시맨틱 구루 링크를 표시한다', () => {
    const data = makeFixture();
    const { container } = render(<StockSearchView data={data} prices={PRICES_FIXTURE} ticker="AAPL" />);

    const disclaimer = screen.getByTestId('stock-ymyl-disclaimer');
    expect(disclaimer.textContent).toContain('참고용');
    expect(disclaimer.textContent).toContain('투자 권유 아님');

    const crossSell = screen.getByTestId('stock-cross-sell');
    const crossHrefs = within(crossSell).getAllByRole('link').map((a) => a.getAttribute('href'));
    expect(crossHrefs).toContain('/themes/m7');
    expect(crossHrefs).toContain('/radar');

    const guruLink = screen.getAllByRole('link').find((a) => a.getAttribute('href') === '/guru/warren-buffett');
    expect(guruLink).toBeTruthy();

    // 긴 운용사 이름은 잘려서(truncate) 옆 숫자와 겹치지 않는다
    const firm = [...container.querySelectorAll('span.truncate')].find((el) => el.textContent.includes('Asset Management Long Firm Name Corp'));
    expect(firm).toBeTruthy();
    expect(firm.className).toMatch(/\bblock\b.*\bmin-w-0\b/);
    const slot = adOrPromo(container, 'stock');
    expect(slot).toBeTruthy();
    expect(slot.closest('.mt-6')).toBeTruthy();
  });
});

describe('v17 RadarView & RankingView — 시맨틱 <a> · AdSlot 배치', () => {
  it('RadarView 할인 종목 행은 <a href="/stock/..."> 이며 radar AdSlot 을 포함한다', () => {
    const data = makeFixture();
    const { container } = render(<RadarView data={data} prices={PRICES_FIXTURE} initialTab="discount" />);
    const row = screen.getAllByTestId('discount-pick-row')[0];
    expect(row.tagName).toBe('A');
    expect(row.getAttribute('href')).toBe('/stock/AAPL');
    expect(adOrPromo(container, 'radar')).toBeTruthy();
  });

  it('RankingView 순위 행은 <a href="/guru/..."> 이며 SEC 원문 링크를 중첩 <a> 없이 형제로 배치한다', () => {
    const data = makeFixture();
    const { container } = render(<RankingView data={data} prices={PRICES_FIXTURE} initialTab="latest" />);
    const rows = screen.getAllByTestId('ranking-row');
    expect(rows[0].tagName).toBe('A');
    expect(rows[0].getAttribute('href')).toMatch(/^\/guru\//);
    // 중첩 <a> 없음
    expect(rows[0].querySelector('a')).toBeNull();
    expect(adOrPromo(container, 'ranking')).toBeTruthy();
  });
});
