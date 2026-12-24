#!/usr/bin/env node
// ─────────────────────────────────────────────────────────────
// v23 13F 예측 게임 운영 (SEC 동기화 뒤에 실행 — sync-sec-13f.yml)
//   node scripts/run_predict.js            # 채점하고, 필요하면 다음 시즌 열기
//   node scripts/run_predict.js --dry-run  # 무엇을 할지 출력만
//
//   1) 마감이 지난 시즌: 문제에 나온 기관이 모두 공시했으면 채점한다. 13F 마감 7일 뒤에는 남은 문제를 모두 정답으로 치고 확정한다.
//   2) 채점이 끝났고 진행 중인 시즌이 없으면, 최신 분기 데이터로 다음 시즌 문제를 만들어 연다.
// ─────────────────────────────────────────────────────────────
import { pathToFileURL } from 'node:url';
import { mapGuruRow, mapHoldingRow, latestSnapshotOnly } from '../src/lib/consensus.js';
import { expandCompactSnapshot, finalizeDataset } from '../src/lib/datasetCore.js';
import { buildPredictSeason, canFinalize, mapSeasonRow, resolveSeason } from '../src/lib/predict.js';
import { addDays, todayKst } from '../src/lib/season.js';
import { getSupabaseFromEnv, loadEnv, parseArgs } from './lib/runtime.js';

export const ENTRY_KEEP_DAYS = 400;

/** 무엇을 할지 정한다 (순수 함수). @returns {{ grade: [{ season, resolved }], open: season|null }} */
export function planPredict({ seasons, data, now = new Date() }) {
  const today = todayKst(now);
  const grade = [];
  for (const s of seasons) {
    if (s.status === 'graded' || now.getTime() < new Date(s.closesAt).getTime()) continue;
    const resolved = resolveSeason(s, data, { today });
    if (canFinalize(s, resolved, today)) grade.push({ season: s, resolved });
  }
  const gradedNow = new Set(grade.map((g) => g.season.id));
  const unfinished = seasons.some((s) => s.status !== 'graded' && !gradedNow.has(s.id));
  let open = null;
  if (!unfinished) {
    const next = buildPredictSeason(data, { now });
    // 이미 있는 시즌이거나, 마감까지 7일도 안 남았으면 열지 않는다
    if (next && !seasons.some((s) => s.id === next.id) && new Date(next.closesAt).getTime() - now.getTime() > 7 * 86400000) open = next;
  }
  return { grade, open };
}

async function must(promise, label) {
  const { data, error } = await promise;
  if (error) throw new Error(`${label}: ${error.message}`);
  return data;
}

async function main() {
  const dry = parseArgs(process.argv.slice(2)).has('--dry-run');
  const db = getSupabaseFromEnv(loadEnv());
  const seasons = (await must(db.from('predict_seasons').select('*').order('period', { ascending: false }).limit(8), 'predict_seasons')).map(mapSeasonRow).filter(Boolean);
  const snap = await must(db.from('dataset_snapshots').select('payload').eq('id', 'latest').single(), 'dataset_snapshots');
  const e = expandCompactSnapshot(snap.payload);
  if (!e) throw new Error('스냅샷 형식이 맞지 않습니다');
  const data = finalizeDataset({ gurus: e.gurus.map(mapGuruRow), holdings: latestSnapshotOnly(e.holdings.map(mapHoldingRow)), lastSyncedAt: e.lastSyncedAt }, 'live');

  const plan = planPredict({ seasons, data });
  for (const { season, resolved } of plan.grade) {
    console.log(`[predict] ${season.id} 채점: 확인된 문제 ${resolved.resolved}/${resolved.total}, 동점 문제 답 ${resolved.tiebreak}`, resolved.answers);
    if (!dry) console.log(`[predict] ${await must(db.rpc('predict_grade', { p_season: season.id, p_answers: resolved.answers, p_tiebreak: resolved.tiebreak }), 'predict_grade')}명 채점 완료`);
  }
  if (plan.open) {
    const s = plan.open;
    console.log(`[predict] 다음 시즌 ${s.id} 열기 (마감 ${s.closesAt})`, s.questions.map((q) => q.title));
    if (!dry) await must(db.from('predict_seasons').insert({ id: s.id, period: s.period, questions: s.questions, tiebreak: s.tiebreak, opens_at: s.opensAt, closes_at: s.closesAt }), 'predict_seasons insert');
  }
  // 개인정보처리방침대로 오래된 참가 기록은 지운다
  const oldBefore = addDays(todayKst(), -ENTRY_KEEP_DAYS);
  const old = seasons.filter((s) => s.period < oldBefore).map((s) => s.id);
  if (old.length) {
    console.log(`[predict] ${ENTRY_KEEP_DAYS}일 지난 시즌 참가 기록 삭제: ${old.join(', ')}`);
    if (!dry) await must(db.from('predict_entries').delete().in('season_id', old), 'predict_entries delete');
  }
  if (!plan.grade.length && !plan.open) console.log('[predict] 할 일이 없습니다 (진행 중인 시즌 유지)');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((err) => {
    console.error(`[predict] 실패: ${err.message}`);
    process.exit(1);
  });
}
