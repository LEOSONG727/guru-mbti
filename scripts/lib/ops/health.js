// v25 하루 한 번 점검: 무엇을 보고 언제 문제로 치는지 (순수 함수 — 받아 오는 일은 scripts/check_health.js)
import { addDays, filingDeadline } from '../../../src/lib/season.js';

const HOUR = 3600000;

/** 운영 주소에서 열려야 하는 화면과, 그 안에 있어야 하는 글자 (빈 껍데기로 배포된 것을 잡는다) */
export const LIVE_PAGES = [
  { path: '/', must: ['id="root"', '거장'] },
  { path: '/gurus', must: ['워런 버핏', '국민연금'] },
  { path: '/guru/warren-buffett', must: ['버핏', '버크셔'] },
  { path: '/stock/AAPL', must: ['애플'] },
  { path: '/consensus', must: ['/stock/'] },
  { path: '/predict', must: ['문제'] },
  { path: '/timemachine', must: ['<table'] },
  { path: '/mbti', must: ['MBTI'] },
  { path: '/quarters', must: ['/quarters/20', '워런 버핏'] }, // v27: 분기 기록이 빠진 채 배포된 것을 잡는다
  { path: '/read', must: ['/read/copy-13f-one-year'] },
  { path: '/privacy', must: ['개인정보'] },
  { path: '/robots.txt', must: ['Sitemap:'] },
];
export const MIN_SITEMAP_URLS = 80; // v30: 심사 동안 약 130개 (indexing.js). 검색엔진 알림(ping_indexnow.js)도 같은 값을 쓴다

/** 데이터 파일이 이보다 오래되면 문제. 주말(약 72시간)과 GitHub 예약 지연(반나절)을 넉넉히 뺀 값 */
export const MAX_AGE_HOURS = { prices: 100, timemachine: 100, signals: 100, snapshot: 9 * 24 };
const LABEL = { prices: '주가', timemachine: '따라사기 타임머신', signals: '거장 소식(레이더)', snapshot: '13F 공시 데이터' };

const ageHours = (iso, now) => {
  const t = new Date(iso || '').getTime();
  return Number.isFinite(t) ? (now.getTime() - t) / HOUR : null;
};
const days = (h) => `${(h / 24).toFixed(1)}일`;

/** pages: [{ path, status, missing: [글자], error }] */
export function pageProblems(pages) {
  if (pages.length > 1 && pages.every((p) => p.error || p.status !== 200)) return [{ key: 'site', text: `사이트가 통째로 열리지 않습니다 (${pages[0].error || `HTTP ${pages[0].status}`})` }];
  return pages.flatMap((p) => {
    if (p.error || p.status !== 200) return [{ key: `page:${p.path}`, text: `화면이 열리지 않습니다: ${p.path} (${p.error || `HTTP ${p.status}`})` }];
    if (p.missing?.length) return [{ key: `page:${p.path}`, text: `화면에 있어야 할 내용이 없습니다: ${p.path} (${p.missing.join(', ')})` }];
    return [];
  });
}

/** updated: { prices: ISO|null, ... } (운영 사이트에 올라가 있는 파일 기준), repo: 저장소 main 의 같은 값 */
export function freshnessProblems(updated, repo = {}, now = new Date()) {
  const out = [];
  for (const [k, max] of Object.entries(MAX_AGE_HOURS)) {
    const age = ageHours(updated[k], now);
    if (age === null) out.push({ key: `data:${k}`, text: `${LABEL[k]} 파일을 읽지 못했습니다` });
    else if (age > max) out.push({ key: `data:${k}`, text: `${LABEL[k]}이(가) ${days(age)}째 갱신되지 않았습니다` });
    // 저장소에는 새 데이터가 있는데 사이트가 옛것이면 배포가 막힌 것이다
    const repoAt = new Date(repo[k] || '').getTime();
    if (age !== null && Number.isFinite(repoAt) && repoAt - new Date(updated[k]).getTime() > 6 * HOUR && now.getTime() - repoAt > 3 * HOUR) {
      out.push({ key: `deploy:${k}`, text: `새 ${LABEL[k]} 데이터가 사이트에 배포되지 않았습니다 (Vercel 배포 확인 필요)` });
    }
  }
  return out;
}

/** AI 요약 없이 영어 제목만 남은 소식이 쌓였는지 (이틀 넘은 것만 센다) */
export function signalProblems(signals = [], now = new Date()) {
  const left = signals.filter((s) => s && !s.aiSummarized && !['sec_13d', 'sec_form4'].includes(s.type) && ageHours(s.publishedAt, now) > 48).length;
  return left >= 8 ? [{ key: 'signals:ai', text: `거장 소식 ${left}건이 이틀 넘게 한국어 요약 없이 보입니다 (Gemini 키·모델 확인 필요)` }] : [];
}

/** seasons: predict_seasons 행 (최신 먼저) */
export function predictProblems(seasons, now = new Date()) {
  const today = now.toISOString().slice(0, 10);
  if (!seasons?.length) return [{ key: 'predict:none', text: '예측 게임 시즌이 하나도 없습니다' }];
  const out = [];
  for (const s of seasons) {
    // 13F 마감 7일 뒤의 첫 동기화에서 확정 채점한다. 그때는 월요일에만 동기화하므로 최대 일주일 더 걸린다
    if (s.status !== 'graded' && today > addDays(filingDeadline(s.period), 15)) out.push({ key: `predict:${s.id}`, text: `예측 게임 ${s.id} 시즌이 아직 채점되지 않았습니다` });
  }
  if (seasons.every((s) => s.status === 'graded') && today > addDays(filingDeadline(seasons[0].period), 17)) out.push({ key: 'predict:next', text: '예측 게임의 다음 시즌이 열리지 않았습니다' });
  return out;
}

/** mailFailed·socialFailed: 최근 8일 실패 건수, tokens: [{ channel, expires_at }] */
export function deliveryProblems({ mailFailed = 0, socialFailed = 0, tokens = [] }, now = new Date()) {
  const out = [];
  if (mailFailed) out.push({ key: 'mail', text: `최근 8일 동안 알림 메일 ${mailFailed}건을 보내지 못했습니다` });
  if (socialFailed) out.push({ key: 'social', text: `최근 8일 동안 자동 게시 ${socialFailed}건이 실패했습니다` });
  for (const t of tokens) {
    const left = ageHours(t.expires_at, now);
    if (left !== null && -left < 10 * 24) out.push({ key: `token:${t.channel}`, text: `${t.channel} 연결이 ${left > 0 ? '만료됐습니다' : `${Math.max(0, Math.floor(-left / 24))}일 뒤 만료됩니다`} — 토큰을 새로 받아 넣어 주세요` });
  }
  return out;
}

export const HEALTH_TITLE = '[자동 점검] 사이트 점검에서 문제 발견';

/** 문제 목록 → syncIssue 에 넘길 값 */
export function healthReport(problems, url = '') {
  if (!problems.length) return { title: HEALTH_TITLE };
  return {
    title: HEALTH_TITLE,
    signature: problems.map((p) => p.key).sort().join(','),
    body: [`오늘 점검에서 확인이 필요한 것이 ${problems.length}가지 있습니다.`, problems.map((p) => `- ${p.text}`).join('\n'), url ? `점검 기록: ${url}` : '', '모두 정상으로 돌아오면 이 이슈는 스스로 닫힙니다.'].filter(Boolean).join('\n\n'),
  };
}
