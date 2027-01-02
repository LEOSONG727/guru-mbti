import { useMemo } from 'react';
import { FEED_NOTE, FEED_OPEN_ROWS, buildGuruMoves } from '../lib/feed.js';
import { shortDateKr } from '../lib/krFormat.js';

function MoveList({ label, tone, moves }) {
  return (
    <p className="text-[13px] leading-relaxed font-semibold text-zinc-800 break-keep">
      <span className={`mr-1.5 font-extrabold ${tone}`}>{label}</span>
      {moves.length === 0
        ? '없음'
        : moves.map((m, i) => (
            <span key={`${m.ticker || m.label}-${i}`}>
              {i > 0 && ', '}
              {m.ticker ? (
                <a href={`/stock/${m.ticker}`} className="underline decoration-zinc-300 underline-offset-2 hover:decoration-zinc-900">
                  {m.nameKr || m.label}
                </a>
              ) : (
                m.label
              )}{' '}
              <span className="text-[12px] text-zinc-600 whitespace-nowrap">
                {m.change}
                {m.gone && '*'}
              </span>
            </span>
          ))}
    </p>
  );
}

function Row({ r }) {
  return (
    <li className="px-4 md:px-5 py-3 border-b border-dashed border-zinc-300 last:border-0 space-y-1" data-testid="guru-move">
      <div className="flex items-baseline justify-between gap-3">
        <a href={`/guru/${r.guru.id}`} className="text-[14.5px] font-black text-zinc-900 hover:underline break-keep">
          {r.name} <span aria-hidden="true">›</span>
        </a>
        <span className="shrink-0 text-[11.5px] font-semibold text-zinc-600">
          {r.quarter} · {shortDateKr(r.guru.filingDate)} 제출
        </span>
      </div>
      <MoveList label="늘림" tone="text-rose-700" moves={r.up} />
      <MoveList label="줄임" tone="text-sky-800" moves={r.down} />
    </li>
  );
}

/** v32: 거장별로 이번 분기에 늘린·줄인 종목 (/feed 맨 위). 접힌 줄도 문서에는 들어 있어 검색 로봇이 읽는다 */
export function GuruMoves({ data }) {
  const { rows, late } = useMemo(() => buildGuruMoves(data), [data]);
  if (!rows.length || !data.isSec) return null; // 오프라인 샘플에는 제출일이 없다
  const open = rows.slice(0, FEED_OPEN_ROWS);
  const rest = rows.slice(FEED_OPEN_ROWS);
  return (
    <section className="arcade-card overflow-hidden" data-testid="guru-moves">
      <h2 className="px-4 md:px-5 py-3 border-b-2 border-arcade-ink text-[16px] font-black text-zinc-900 break-keep">거장별로 늘린 종목·줄인 종목</h2>
      <ul>
        {open.map((r) => (
          <Row key={r.guru.id} r={r} />
        ))}
      </ul>
      {rest.length > 0 && (
        <details className="group border-t-2 border-arcade-ink">
          <summary className="cursor-pointer list-none [&::-webkit-details-marker]:hidden px-4 md:px-5 py-3 bg-arcade-cream text-center text-[13px] font-extrabold text-zinc-900">
            <span className="group-open:hidden">나머지 {rest.length}곳 모두 보기</span>
            <span className="hidden group-open:inline">접기</span>
          </summary>
          <ul className="border-t border-zinc-200">
            {rest.map((r) => (
              <Row key={r.guru.id} r={r} />
            ))}
          </ul>
        </details>
      )}
      <div className="px-4 md:px-5 py-3 border-t border-zinc-200 space-y-1 text-[12px] font-medium leading-relaxed text-zinc-600 break-keep">
        <p>
          {FEED_NOTE}{' '}
          <a href="/read/spinoff-looks-like-new-buy" className="font-bold text-zinc-800 underline">
            분사와 신규 매수의 착시
          </a>
        </p>
        {late.length > 0 && (
          <p>
            이번 분기 공시가 없는 곳:{' '}
            {late.map((r, i) => (
              <span key={r.guru.id}>
                {i > 0 && ', '}
                <a href={`/guru/${r.guru.id}`} className="font-bold text-zinc-800 underline">
                  {r.name}
                </a>
                ({r.quarter})
              </span>
            ))}
          </p>
        )}
      </div>
    </section>
  );
}
