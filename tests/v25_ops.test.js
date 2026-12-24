// v25 운영 안정성: 조용한 실패 드러내기 · 점검과 알림 · 수집 안전장치 · 배포 안전장치
import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import yaml from 'js-yaml';
import { priceSyncProblem, syncPrices } from '../scripts/lib/prices.js';
import { signalSyncProblem } from '../scripts/lib/signals.js';
import { GEMINI_MODELS, askGemini, summarizeSignalsWithGemini } from '../scripts/lib/signals/ai.js';
import { createIssueClient, syncIssue } from '../scripts/lib/ops/issues.js';
import { deliveryProblems, freshnessProblems, healthReport, pageProblems, predictProblems, signalProblems } from '../scripts/lib/ops/health.js';
import { runReport } from '../scripts/report_run.js';
import { assertPublishable } from '../scripts/prerender_seo.js';

const ROOT = path.resolve(import.meta.dirname, '..');
const read = (p) => readFileSync(path.join(ROOT, p), 'utf8');
const WORKFLOWS = readdirSync(path.join(ROOT, '.github/workflows')).map((f) => [f, read(`.github/workflows/${f}`)]);

describe('워크플로: 실패가 초록색으로 묻히지 않는다', () => {
  it('모든 워크플로가 올바른 YAML 이다 (깨지면 예약 실행이 조용히 사라진다)', () => {
    for (const [file, text] of WORKFLOWS) {
      const doc = yaml.load(text);
      expect(Object.keys(doc.jobs).length, file).toBeGreaterThan(0);
      for (const job of Object.values(doc.jobs)) for (const step of job.steps) expect(Boolean(step.run || step.uses), `${file}: ${step.name}`).toBe(true);
    }
  });
  it('넘어가는(continue-on-error) 단계는 모두 이름표가 있고 마지막에 결과를 확인한다', () => {
    let n = 0;
    for (const [file, text] of WORKFLOWS) {
      for (const step of text.split(/\n {6}- /).slice(1)) {
        if (!/continue-on-error:/.test(step)) continue;
        n += 1;
        const id = step.match(/\n\s+id: (\w+)/)?.[1];
        expect(id, `${file}: ${step.split('\n')[0]}`).toBeTruthy();
        expect(text, `${file}: steps.${id}.outcome`).toContain(`steps.${id}.outcome`);
      }
    }
    expect(n).toBe(5);
  });
  it('데이터를 올리는 두 동기화는 재시도하는 스크립트를 쓴다', () => {
    for (const f of ['sync-prices.yml', 'sync-signals.yml']) {
      const text = read(`.github/workflows/${f}`);
      expect(text).toContain('bash scripts/ci/push_data.sh');
      expect(text).not.toMatch(/^\s*git push/m);
    }
    const sh = read('scripts/ci/push_data.sh');
    expect(sh).toContain('for attempt in 1 2 3 4 5');
    expect(sh).toContain('JSON.parse');
  });
  it('비밀값을 쓰는 PR 실행은 포크에서 온 PR 을 건너뛴다', () => {
    for (const [file, text] of WORKFLOWS) {
      if (!/\n {2}pull_request:/.test(text) || !text.includes('secrets.')) continue;
      expect(text, file).toContain('github.event.pull_request.head.repo.full_name == github.repository');
    }
  });
  it('옛 수집원은 기본이 확인만이고, 감시는 자동 작업을 모두 지켜본다', () => {
    expect(read('.github/workflows/sync-dataroma.yml')).toMatch(/dry_run:[\s\S]*?default: true/);
    const watch = read('.github/workflows/ops-watch.yml');
    for (const [file, text] of WORKFLOWS) {
      if (file === 'ops-watch.yml' || !/\n {2}schedule:/.test(text)) continue;
      expect(watch, file).toContain(`'${text.match(/^name: (.+)$/m)[1]}'`);
    }
    expect(watch).toContain("github.event.workflow_run.event != 'pull_request'");
  });
});

describe('수집 안전장치', () => {
  const chart = (p) => ({ ok: true, status: 200, json: async () => ({ chart: { result: [{ meta: { regularMarketPrice: p }, indicators: { quote: [{ close: [p / 2, p] }] } }] } }) });
  const tickers = ['SPY', 'QQQ', ...Array.from({ length: 18 }, (_, i) => `T${String.fromCharCode(65 + i)}`)];
  const existingData = { prices: Object.fromEntries(tickers.map((t) => [t, { p: 10, p1y: 5, r1y: 100, d1: 0 }])) };
  const run = (fails) => syncPrices({ tickers, existingData, spacingMs: 0, retries: 0, logger: {}, fetchImpl: async (url) => (fails(url) ? { ok: false, status: 429 } : chart(20)) });

  it('주가: 야후가 막혀 대부분 예전 값이면 오늘 날짜로 저장하지 않는다', async () => {
    const blocked = await run(() => true);
    expect(blocked.stats).toMatchObject({ total: 20, fetched: 0, cached: 20, freshBenchmarks: [] });
    expect(priceSyncProblem(blocked.stats)).toContain('비교 지수');
    expect(priceSyncProblem({ requested: 20, total: 20, fetched: 9, freshBenchmarks: ['SPY', 'QQQ'] })).toContain('9/20');
  });
  it('주가: 몇 종목만 실패하면 정상으로 저장한다', async () => {
    const ok = await run((url) => url.includes('/TA?') || url.includes('/TB?'));
    expect(ok.stats).toMatchObject({ fetched: 18, cached: 2, freshBenchmarks: ['SPY', 'QQQ'] });
    expect(priceSyncProblem(ok.stats)).toBeNull();
  });
  it('소식: 두 출처 모두 0건이면 저장하지 않는다', () => {
    expect(signalSyncProblem({ secFetched: 0, newsFetched: 0 })).toBeTruthy();
    expect(signalSyncProblem({ secFetched: 12, newsFetched: 0 })).toBeNull();
  });

  const items = Array.from({ length: 14 }, (_, i) => ({ id: `n${i}`, guruId: 'warren-buffett', guruNameKr: '워런 버핏', rawType: 'news', rawTitle: `t${i}`, sourceName: 'News', publishedAt: '2026-12-24T00:00:00Z' }));
  const answer = (init) => {
    const n = (JSON.parse(init.body).contents[0].parts[0].text.match(/"idx":\d+,"guru"/g) || []).length;
    const rows = Array.from({ length: n }, (_, idx) => ({ idx, relevant: true, titleKr: `제목 ${idx}`, summaryKr: '요약', tickers: [], stance: 'neutral', type: 'news' }));
    return { ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text: '생각', thought: true }, { text: JSON.stringify(rows) }] } }] }) };
  };
  it('AI 요약: 혼잡(503)이면 한 번 더 묻고, 그래도 안 되면 다음 모델로 넘어가 끝까지 그 모델을 쓴다', async () => {
    const calls = [];
    const report = {};
    const out = await summarizeSignalsWithGemini(items, {
      apiKey: 'k',
      logger: {},
      report,
      fetchImpl: async (url, init) => {
        const model = url.match(/models\/([^:]+):/)[1];
        calls.push([model, 'temperature' in JSON.parse(init.body).generationConfig]);
        return model === GEMINI_MODELS[0] ? { ok: false, status: 503 } : answer(init);
      },
    });
    expect(calls).toEqual([[GEMINI_MODELS[0], true], [GEMINI_MODELS[0], true], [GEMINI_MODELS[1], false], [GEMINI_MODELS[1], false]]);
    expect(out).toHaveLength(14);
    expect(out.every((s) => s.aiSummarized)).toBe(true);
    expect(report).toEqual({ asked: 14, failed: 0, models: { [GEMINI_MODELS[1]]: 14 } });
  });
  it('AI 요약: 모두 실패하면 제목만 남기고 실패 건수를 적는다. 종료된 모델은 쓰지 않고, 키는 기록에 남지 않는다', async () => {
    const logs = [];
    const report = {};
    const out = await summarizeSignalsWithGemini(items.slice(0, 2), {
      apiKey: 'secret-key',
      report,
      logger: { warn: (m) => logs.push(m) },
      fetchImpl: async (url) => {
        throw new Error(`fetch failed ${url}`);
      },
    });
    expect(out.map((s) => s.aiSummarized)).toEqual([false, false]);
    expect(report.failed).toBe(2);
    expect(logs).toHaveLength(GEMINI_MODELS.length);
    expect(logs.join()).not.toContain('secret-key');
    expect(GEMINI_MODELS).not.toContain('gemini-2.0-flash');
    expect(await askGemini('m', 'p', { key: 'k', fetchImpl: async () => ({ ok: true, json: async () => ({ candidates: [{ content: { parts: [{ text: '[]' }] } }] }) }) })).toMatchObject({ rows: null, retry: false });
  });
});

describe('배포 안전장치', () => {
  it('운영 배포에서 13F 데이터를 못 받으면 빌드를 멈춘다 (미리보기·CI 는 그대로)', () => {
    expect(() => assertPublishable({ gurus: [] }, { VERCEL_ENV: 'production' })).toThrow('운영 배포를 멈춥니다');
    expect(() => assertPublishable({ gurus: Array(46).fill({}) }, { VERCEL_ENV: 'production' })).not.toThrow();
    expect(() => assertPublishable({ gurus: [] }, { VERCEL_ENV: 'preview' })).not.toThrow();
    expect(() => assertPublishable({ gurus: [] }, {})).not.toThrow();
  });
  it('노드 버전을 저장소에 적어 둔다 (Actions 와 Vercel 이 같은 버전)', () => {
    const { engines } = JSON.parse(read('package.json'));
    expect(engines.node).toBe('24.x');
    for (const [, text] of WORKFLOWS) for (const m of text.matchAll(/node-version: (\S+)/g)) expect(m[1]).toBe('24');
    expect(existsSync(path.join(ROOT, '.github/dependabot.yml'))).toBe(true);
  });
});

describe('매일 점검', () => {
  const now = new Date('2026-12-28T06:00:00Z'); // 월요일
  const fresh = { prices: '2026-12-26T08:00:00Z', timemachine: '2026-12-26T08:00:00Z', signals: '2026-12-25T16:00:00Z', snapshot: '2026-12-21T10:00:00Z' };
  it('화면: 열리지 않거나 내용이 빠졌으면 문제', () => {
    expect(pageProblems([{ path: '/', status: 200, missing: [] }])).toEqual([]);
    expect(pageProblems([{ path: '/a', status: 500 }, { path: '/b', status: 200, missing: ['버핏'] }, { path: '/c', status: 0, error: 'timeout' }]).map((p) => p.key)).toEqual(['page:/a', 'page:/b', 'page:/c']);
  });
  it('데이터: 주말 동안 쉬는 것은 정상, 나흘 넘게 멈추면 문제', () => {
    expect(freshnessProblems(fresh, fresh, now)).toEqual([]);
    expect(freshnessProblems({ ...fresh, prices: '2026-12-23T08:00:00Z', signals: null }, {}, now).map((p) => p.key)).toEqual(['data:prices', 'data:signals']);
  });
  it('저장소에는 새 데이터가 있는데 사이트가 옛것이면 배포 문제', () => {
    expect(freshnessProblems(fresh, { ...fresh, prices: '2026-12-27T20:00:00Z' }, now).map((p) => p.key)).toEqual(['deploy:prices']);
    // 방금 올라간 데이터는 배포되는 중일 수 있다
    expect(freshnessProblems(fresh, { ...fresh, prices: '2026-12-28T05:00:00Z' }, now)).toEqual([]);
  });
  it('요약 없는 소식이 이틀 넘게 쌓이면 문제', () => {
    const s = (n, over = {}) => Array.from({ length: n }, () => ({ type: 'news', aiSummarized: false, publishedAt: '2026-12-24T00:00:00Z', ...over }));
    expect(signalProblems(s(7), now)).toEqual([]);
    expect(signalProblems(s(9), now)).toHaveLength(1);
    expect(signalProblems([...s(9, { type: 'sec_13d' }), ...s(9, { publishedAt: '2026-12-28T00:00:00Z' }), ...s(9, { aiSummarized: true })], now)).toEqual([]);
  });
  it('예측 게임: 채점이 밀리거나 다음 시즌이 안 열리면 문제', () => {
    const q4 = { id: '2026Q4', period: '2026-12-31', status: 'open' }; // 13F 마감 2027-02-16
    const at = (d) => new Date(`${d}T06:00:00Z`);
    expect(predictProblems([q4], at('2027-03-03'))).toEqual([]);
    expect(predictProblems([q4], at('2027-03-04')).map((p) => p.key)).toEqual(['predict:2026Q4']);
    expect(predictProblems([{ ...q4, status: 'graded' }], at('2027-03-08')).map((p) => p.key)).toEqual(['predict:next']);
    expect(predictProblems([{ id: '2027Q1', period: '2027-03-31', status: 'open' }, { ...q4, status: 'graded' }], at('2027-03-08'))).toEqual([]);
    expect(predictProblems([], now)).toHaveLength(1);
  });
  it('메일·자동 게시 실패와 곧 만료되는 토큰', () => {
    expect(deliveryProblems({ tokens: [{ channel: 'threads', expires_at: '2027-02-10T00:00:00Z' }] }, now)).toEqual([]);
    const p = deliveryProblems({ mailFailed: 2, socialFailed: 1, tokens: [{ channel: 'threads', expires_at: '2027-01-02T07:00:00Z' }] }, now);
    expect(p.map((x) => x.key)).toEqual(['mail', 'social', 'token:threads']);
    expect(p[2].text).toContain('5일 뒤 만료');
  });
});

describe('알림 이슈', () => {
  const fakeGithub = () => {
    const issues = [];
    const log = [];
    const fetchImpl = async (url, { method, body, headers }) => {
      const p = decodeURIComponent(url.split('/repos/me/site')[1]);
      const data = body ? JSON.parse(body) : null;
      expect(headers.Authorization).toBe('Bearer t');
      log.push(`${method} ${p.split('?')[0]}`);
      const num = Number(p.match(/issues\/(\d+)/)?.[1]);
      if (method === 'GET') return { ok: true, status: 200, json: async () => issues.filter((i) => i.state === 'open') };
      if (method === 'PATCH') Object.assign(issues[num - 1], data);
      if (p === '/issues') issues.push({ number: issues.length + 1, state: 'open', ...data });
      return { ok: true, status: 201, json: async () => ({}) };
    };
    return { issues, log, client: createIssueClient({ token: 't', repo: 'me/site', fetchImpl }) };
  };
  it('처음엔 열어서 주인에게 배정하고, 같은 문제면 조용히, 달라지면 댓글, 풀리면 닫는다', async () => {
    const gh = fakeGithub();
    const a = [{ key: 'data:prices', text: '주가 멈춤' }];
    expect(await syncIssue(gh.client, healthReport([]))).toBe('none');
    expect(await syncIssue(gh.client, healthReport(a, 'https://run/1'))).toBe('opened');
    expect(gh.issues[0].assignees).toEqual(['me']);
    expect(gh.issues[0].body).toContain('주가 멈춤');
    gh.log.length = 0;
    expect(await syncIssue(gh.client, healthReport(a, 'https://run/2'))).toBe('same');
    expect(gh.log.filter((l) => l.includes('comments'))).toEqual([]);
    expect(gh.issues[0].body).toContain('https://run/2');
    expect(await syncIssue(gh.client, healthReport([...a, { key: 'db', text: 'DB' }]))).toBe('changed');
    expect(gh.log.filter((l) => l.includes('comments'))).toHaveLength(1);
    expect(await syncIssue(gh.client, healthReport([]))).toBe('closed');
    expect(gh.issues[0].state).toBe('closed');
    expect(gh.issues).toHaveLength(1);
  });
  it('자동 작업 실패: 실패·시간 초과는 알리고, 취소는 건너뛰고, 성공이면 닫는다', () => {
    const r = (conclusion) => runReport({ name: 'Sync Market Prices', conclusion, url: 'https://run/9' });
    expect(r('failure').title).toBe('[자동 점검] 주가·따라사기 타임머신 갱신 실패');
    expect(r('timed_out').body).toContain('https://run/9');
    expect(r('cancelled')).toBeNull();
    expect(r('success')).toEqual({ title: r('failure').title });
  });
});
