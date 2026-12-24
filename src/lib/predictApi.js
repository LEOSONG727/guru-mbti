// v23 예측 게임: 서버(Supabase 함수)와 브라우저 저장소
//   참가 기록은 브라우저가 만든 무작위 토큰으로만 구분한다 (가입·이름·이메일 없음).
//   서버를 못 쓰면(점검·마이그레이션 전) 이 브라우저에만 저장하고, 공시가 나오면 화면에서 직접 채점한다.
import { FIRST_SEASON } from '../data/predictSeasons.js';
import { mapSeasonRow, randomNick } from './predict.js';
import { filingDeadline } from './season.js';

const KEY = 'arcade.predict.v1';
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function store() {
  try {
    return typeof window === 'undefined' ? null : window.localStorage;
  } catch {
    return null;
  }
}

function uuid() {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
  const b = globalThis.crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

/** { token, nick, entries: { '2026Q4': { picks, tiebreak, at, synced } } } */
export function readPlayer(storage = store()) {
  let p = null;
  try {
    p = JSON.parse(storage?.getItem(KEY) || 'null');
  } catch {
    p = null;
  }
  if (!p || !UUID_RE.test(p.token || '')) p = { token: uuid(), nick: randomNick(), entries: {} };
  if (!p.entries || typeof p.entries !== 'object') p.entries = {};
  if (!p.nick) p.nick = randomNick();
  return p;
}
export function savePlayer(player, storage = store()) {
  try {
    storage?.setItem(KEY, JSON.stringify(player));
    return true;
  } catch {
    return false;
  }
}

export const fallbackSeason = () => ({ ...FIRST_SEASON, deadline: filingDeadline(FIRST_SEASON.period) });

/** 최근 시즌 목록 (최신 먼저). 서버를 못 읽으면 첫 시즌 문제로 */
export async function loadSeasons(client) {
  if (client) {
    try {
      const { data, error } = await client.from('predict_seasons').select('id, period, questions, tiebreak, opens_at, closes_at, status, answers, tiebreak_answer').order('period', { ascending: false }).limit(4);
      const list = error ? [] : (data || []).map(mapSeasonRow).filter(Boolean);
      if (list.length) return { seasons: list, online: true };
    } catch {
      /* 아래 기본값 */
    }
  }
  return { seasons: [fallbackSeason()], online: false };
}

/** @returns {{ status: 'ok'|'closed'|'busy'|'invalid'|'offline', participants?: number }} */
export async function submitPicks(client, { season, token, nick, picks, tiebreak }) {
  if (!client) return { status: 'offline' };
  try {
    const { data, error } = await client.rpc('predict_submit', { p_season: season.id, p_token: token, p_nick: nick, p_picks: picks, p_tiebreak: tiebreak });
    if (error || !data?.status) return { status: 'offline' };
    return data.status === 'no_season' ? { status: 'offline' } : data;
  } catch {
    return { status: 'offline' };
  }
}

export async function loadStats(client, seasonId) {
  if (!client) return null;
  try {
    const { data, error } = await client.rpc('predict_stats', { p_season: seasonId });
    return error ? null : data;
  } catch {
    return null;
  }
}

export async function loadBoard(client, seasonId, token = null) {
  if (!client) return null;
  try {
    const { data, error } = await client.rpc('predict_board', { p_season: seasonId, p_token: token, p_limit: 20 });
    return error ? null : data;
  } catch {
    return null;
  }
}
