// @vitest-environment jsdom
// v14 13F 공시 시즌 특집 (/season): 마감일 계산 · 제출 현황 · 이번 분기 매수/매도 TOP10 · 공유 · 검색용 페이지 · 매일 동기화 일정
import React from 'react';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, cleanup, within } from '@testing-library/react';
import { finalizeDataset } from '../src/lib/datasetCore.js';
import { mapGuruRow, mapHoldingRow } from '../src/lib/consensus.js';
import {
  filingDeadline,
  quarterEndAfter,
  quarterEndBefore,
  todayKst,
  isDailySyncDay,
  buildSeason,
  seasonShareUrl,
  seasonShareText,
  seasonXIntentUrl,
  seasonMeta,
  seasonOgImageUrl,
  dDayLabel,
} from '../src/lib/season.js';
import { cleanUtm } from '../src/lib/attribution.js';
import { routeMeta } from '../src/lib/seo.js';
import { parseRoute } from '../src/lib/router.js';
import { buildSeoPages } from '../scripts/lib/seo/render.js';
import { SeasonView } from '../src/components/SeasonView.jsx';

afterEach(cleanup);

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
const SITE = 'https://13farcade.com';

const guru = (id, period, filingDate, extra = {}) => ({
  id,
  name_en: id,
  name_kr: `구루${id.slice(-1)}`,
  firm_name: `${id} Capital`,
  category: 'guru',
  period_of_report: period,
  filing_date: filingDate,
  is_stale: false,
  ...extra,
});
const hold = (guruId, ticker, code, period) => ({
  guru_id: guruId,
  ticker,
  company_name: `${ticker} Inc`,
  weight: 5,
  value_usd: 1000,
  change_code: code,
  change_percent: code === 'ADD' ? 20 : code === 'REDUCE' ? -20 : null,
  position_type: 'STOCK',
  period_of_report: period,
  source: 'sec',
});
const dataset = (gurus, holdings) => finalizeDataset({ gurus: gurus.map(mapGuruRow), holdings: holdings.map(mapHoldingRow) }, 'live');

const Q3 = '2026-09-30';
const Q4 = '2026-12-31';
// 4분기 공시가 들어오는 중 (g1·g2·기관 inst 제출, g3 은 아직 3분기, g4 는 오래 공시 없음)
const LIVE = dataset(
  [
    guru('g1', Q4, '2027-02-01'),
    guru('g2', Q4, '2027-02-03'),
    guru('g3', Q3, '2026-11-10'),
    guru('g4', '2026-03-31', '2026-05-15', { is_stale: true }),
    guru('inst', Q4, '2027-02-02', { category: 'institution' }),
  ],
  [
    hold('g1', 'AAA', 'NEW', Q4),
    hold('g1', 'BBB', 'ADD', Q4),
    hold('g1', 'CCC', 'SOLD', Q4),
    hold('g2', 'AAA', 'NEW', Q4),
    hold('g2', 'CCC', 'REDUCE', Q4),
    hold('g2', 'BBB', 'HOLD', Q4),
    hold('g3', 'ZZZ', 'NEW', Q3),
    hold('g4', 'OLD', 'NEW', '2026-03-31'),
    hold('inst', 'YYY', 'NEW', Q4),
  ],
);
// 모두 3분기까지 낸 상태
const ALL_Q3 = dataset(
  [guru('g1', Q3, '2026-11-14'), guru('g2', Q3, '2026-11-16'), guru('g3', Q3, '2026-10-30')],
  [hold('g1', 'AAA', 'NEW', Q3), hold('g2', 'AAA', 'ADD', Q3), hold('g3', 'BBB', 'SOLD', Q3), hold('g2', 'BBB', 'REDUCE', Q3)],
);
const at = (iso) => new Date(`${iso}T03:00:00Z`); // 한국 낮 12시

describe('13F 마감일 · 분기 계산', () => {
  it('분기 말 + 45일, 주말·미국 공휴일이면 다음 영업일', () => {
    expect(filingDeadline('2026-09-30')).toBe('2026-11-16'); // 11/14 토 → 11/16 월
    expect(filingDeadline('2026-12-31')).toBe('2027-02-16'); // 2/14 일 → 2/15 대통령의 날 → 2/16
    expect(filingDeadline('2027-03-31')).toBe('2027-05-17'); // 5/15 토 → 5/17
    expect(filingDeadline('2027-06-30')).toBe('2027-08-16'); // 8/14 토 → 8/16
    expect(filingDeadline('2025-12-31')).toBe('2026-02-17'); // 2/14 토 → 2/16 대통령의 날 → 2/17
  });

  it('분기 말 앞뒤', () => {
    expect(quarterEndAfter(Q3)).toBe(Q4);
    expect(quarterEndAfter(Q4)).toBe('2027-03-31');
    expect(quarterEndBefore(Q4)).toBe(Q3);
    expect(quarterEndBefore('2027-03-31')).toBe(Q4);
  });

  it('한국 날짜 · 매일 동기화 기간 (2·5·8·11월, 한국 아침 2~21일)', () => {
    expect(todayKst(new Date('2027-02-15T16:00:00Z'))).toBe('2027-02-16');
    expect(isDailySyncDay('2027-02-05')).toBe(true);
    expect(isDailySyncDay('2027-02-21')).toBe(true);
    expect(isDailySyncDay('2027-02-22')).toBe(false);
    expect(isDailySyncDay('2027-02-01')).toBe(false);
    expect(isDailySyncDay('2027-03-05')).toBe(false);
    expect(isDailySyncDay('2026-11-10')).toBe(true);
  });

  it('D-day 표기', () => {
    expect(dDayLabel(11)).toBe('D-11');
    expect(dDayLabel(0)).toBe('D-DAY');
    expect(dDayLabel(-3)).toMatch(/3일/);
  });
});

describe('시즌 요약', () => {
  it('공시가 들어오는 중: 제출 현황과 이번 분기 순위', () => {
    const s = buildSeason(LIVE, { now: at('2027-02-05') });
    expect(s.targetPeriod).toBe(Q4);
    expect(s.deadline).toBe('2027-02-16');
    expect(s.daysLeft).toBe(11);
    expect(s.phase).toBe('live');
    expect(s.trackedCount).toBe(5);
    expect(s.filedCount).toBe(3);
    expect(s.filed.map((r) => r.id)).toEqual(['g2', 'inst', 'g1']); // 최근 공시 순
    expect(s.filed[0].filingDate).toBe('2027-02-03');
    expect(s.waiting.map((r) => r.id)).toEqual(['g3']);
    expect(s.behind.map((r) => r.id)).toEqual(['g4']);
    expect(s.lastFilingDate).toBe('2027-02-03');
    expect(s.dailySync).toBe(true);
    // 순위: 이번 분기를 낸 구루만 (기관 YYY · 3분기 ZZZ · 오래된 OLD 제외)
    expect(s.rankPeriod).toBe(Q4);
    expect(s.rankIsPrevious).toBe(false);
    expect(s.rankGuruCount).toBe(2);
    expect(s.topBuys[0]).toMatchObject({ ticker: 'AAA', buyCount: 2, newCount: 2 });
    expect(s.topBuys.map((x) => x.ticker)).toEqual(['AAA', 'BBB']);
    expect(s.topSells[0]).toMatchObject({ ticker: 'CCC', sellCount: 2, exitCount: 1, reduceCount: 1 });
    const all = [...s.topBuys, ...s.topSells].map((x) => x.ticker);
    for (const t of ['YYY', 'ZZZ', 'OLD']) expect(all).not.toContain(t);
  });

  it('새 분기가 끝났지만 아직 아무도 안 냄: 대기 + 지난 분기 순위', () => {
    const s = buildSeason(ALL_Q3, { now: at('2027-01-10') });
    expect(s.targetPeriod).toBe(Q4);
    expect(s.phase).toBe('waiting');
    expect(s.filedCount).toBe(0);
    expect(s.waiting).toHaveLength(3);
    expect(s.rankPeriod).toBe(Q3);
    expect(s.rankIsPrevious).toBe(true);
    expect(s.topBuys[0].ticker).toBe('AAA');
  });

  it('시즌이 끝남: 다음 분기 마감까지 남은 날', () => {
    const s = buildSeason(ALL_Q3, { now: at('2026-12-17') });
    expect(s.targetPeriod).toBe(Q3);
    expect(s.phase).toBe('final');
    expect(s.filedCount).toBe(3);
    expect(s.next).toMatchObject({ period: Q4, deadline: '2027-02-16', daysLeft: 61 });
    expect(s.dailySync).toBe(false);
  });

  it('데이터가 준비 전이면 null', () => {
    expect(buildSeason({ status: 'loading' })).toBeNull();
  });
});

describe('공유 · 메타', () => {
  const s = buildSeason(LIVE, { now: at('2027-02-05') });

  it('공유 주소는 /season + 사이트 utm 규칙에 맞는 값', () => {
    const u = new URL(seasonShareUrl(s, 'x'));
    expect(u.pathname).toBe('/season');
    expect(Object.fromEntries(u.searchParams)).toEqual({ utm_source: 'x', utm_medium: 'share', utm_campaign: 'season_share', utm_content: '2026q4' });
    for (const src of ['x', 'native', 'copy']) for (const v of new URL(seasonShareUrl(s, src)).searchParams.values()) expect(cleanUtm(v)).toBe(v);
  });

  it('X 글: 분기 · 1~3위 · 제출 현황, 280자 안', () => {
    const text = seasonShareText(s);
    expect(text).toContain('4분기');
    expect(text).toContain('AAA');
    expect(text).toContain('5곳 중 3곳');
    const intent = new URL(seasonXIntentUrl(s));
    expect(intent.hostname).toBe('x.com');
    expect((intent.searchParams.get('text') + intent.searchParams.get('url')).length).toBeLessThan(280);
  });

  it('메타: 제목·설명·카드 이미지, 투자 권유 아님', () => {
    const m = seasonMeta(s);
    expect(m.path).toBe('/season');
    expect(m.index).toBe(true);
    expect(m.image).toBe(seasonOgImageUrl());
    expect(m.description.length).toBeLessThanOrEqual(200);
    expect(m.description).toContain('투자 권유 아님');
    expect(routeMeta(parseRoute('/season'), LIVE).path).toBe('/season');
    expect(routeMeta(parseRoute('/season'), { status: 'loading' }).image).toBe(seasonOgImageUrl());
    expect(fs.existsSync(path.join(root, 'public/og/season.png'))).toBe(true);
  });

  it('검색용 페이지·사이트맵·주소 연결', () => {
    const { files, urls } = buildSeoPages(LIVE, read('index.html'), { siteUrl: SITE, now: at('2027-02-05') });
    const html = files.find((f) => f.file === 'season.html')?.html;
    expect(html).toBeTruthy();
    expect(html).toContain(`<meta property="og:image" content="${seasonOgImageUrl(SITE)}" />`);
    expect(html).toContain('5곳 중 3곳 제출');
    expect(html).toContain('2027년 2월 16일');
    expect(html).toContain('투자 권유가 아닙니다');
    expect(urls.map((u) => u.path)).toContain('/season');
    expect(read('vercel.json')).toMatch(/\|season[|)]/);
  });
});

describe('화면', () => {
  it('제출 현황 · 매수/매도 TOP · 실시간 매매 아님 안내', () => {
    render(<SeasonView data={LIVE} now={at('2027-02-05')} />);
    const view = screen.getByTestId('season-view');
    expect(within(view).getByTestId('season-headline').textContent).toMatch(/5곳 중 3곳/);
    expect(within(view).getByText('LIVE')).toBeTruthy();
    expect(screen.getAllByTestId('season-buy-row')).toHaveLength(2);
    expect(screen.getAllByTestId('season-sell-row')).toHaveLength(1);
    expect(screen.getAllByTestId('season-tracker-row')).toHaveLength(5);
    expect(screen.getByTestId('season-tracker').textContent).toContain('2월 3일 공시');
    const notice = screen.getByTestId('season-notice').textContent;
    expect(notice).toContain('실시간 매매가 아니에요');
    expect(notice).toContain('권유하지 않아요');
    expect(screen.getByTestId('season-share-x')).toBeTruthy();
  });
});

describe('매일 동기화 일정 (GitHub Actions)', () => {
  const wf = read('.github/workflows/sync-sec-13f.yml');
  it('매주 월요일 + 공시 시즌(2·5·8·11월 1~20일 UTC) 매일', () => {
    expect(wf).toContain("cron: '0 0 * * 1'");
    expect(wf).toContain("cron: '47 22 1-20 2,5,8,11 *'");
  });
  it('매일 동기화 때는 알림 메일을 보내지 않는다', () => {
    expect(wf).toMatch(/github\.event\.schedule != '47 22 1-20 2,5,8,11 \*'/);
  });
});
