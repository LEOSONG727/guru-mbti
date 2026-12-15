#!/usr/bin/env node
// 구루 투자성향(MBTI) 재분류 (운영 스크립트)
//   node scripts/classify_gurus.js            # DB 갱신
//   node scripts/classify_gurus.js --dry-run  # 변경 예정 내역만 출력
// 분류 규칙은 src/lib/mbtiClassifier.js 와 100% 동일 (프론트 배지와 같은 근거 수치)
import { pathToFileURL } from 'node:url';
import { classifyGuru } from '../src/lib/mbtiClassifier.js';
import { loadEnv, getSupabaseFromEnv, createSupabaseDb, parseArgs } from './lib/runtime.js';
import { refreshSnapshot } from './lib/sec/sync_sec_core.js';

export function planClassification(gurus, holdings) {
  const byGuru = new Map();
  for (const h of holdings) {
    if ((h.position_type || 'STOCK') !== 'STOCK') continue; // 옵션은 성향 분류에서 제외
    if (!byGuru.has(h.guru_id)) byGuru.set(h.guru_id, []);
    byGuru.get(h.guru_id).push(h);
  }
  const changes = [];
  for (const g of gurus) {
    const rows = byGuru.get(g.id) || [];
    const { code, source, metrics } = classifyGuru(g.id, rows);
    if (source === 'default' && g.mbti_type) continue; // 보유 데이터가 없으면 기존값 유지
    if (code !== g.mbti_type) changes.push({ id: g.id, name: g.name_kr, from: g.mbti_type, to: code, source, metrics });
  }
  return changes;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const db = createSupabaseDb(getSupabaseFromEnv(loadEnv()));
  const [gurus, holdings] = await Promise.all([db.listGurus(), db.listHoldings()]);
  const changes = planClassification(gurus, holdings);

  for (const c of changes) {
    const m = c.metrics;
    console.log(
      `[${c.source === 'manual' ? 'OVERRIDE' : 'AUTO'}] ${c.id} (${c.name}) ${c.from} → ${c.to}  ` +
        `종목 ${m.holdingsCount} · Top5 ${m.top5Weight}% · 테크 ${(m.techRatio * 100).toFixed(1)}% · 매크로 ${(m.macroRatio * 100).toFixed(1)}%`,
    );
    if (!args.has('--dry-run')) await db.setMbti(c.id, c.to);
  }
  console.log(`=== 분류 완료: ${gurus.length}명 중 ${changes.length}명 변경${args.has('--dry-run') ? ' (dry-run)' : ''} ===`);
  // 성향(MBTI)이 바뀌었으면 첫 화면 스냅샷에도 반영
  if (changes.length && !args.has('--dry-run')) await refreshSnapshot(db);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((err) => {
    console.error(`[FATAL] ${err.message}`);
    process.exit(1);
  });
}
