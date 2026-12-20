// v13 공유받은 투자 DNA 페이지 (/mbti/FCVS) — X·카카오톡 공유 링크가 열리는 곳.
// 친구의 유형 카드를 보여 주고, 방문자가 바로 자기 테스트를 시작하게 한다.
import React, { useMemo } from 'react';
import { Icon } from './ui.jsx';
import { ShareCard } from './MbtiReport.jsx';
import { axisStats, roleModelFor, typeFamily } from '../lib/mbtiReport.js';
import { shareTypeInfo } from '../lib/mbtiShare.js';
import { TYPES } from '../data/mbtiData';
import { useGuruDataset } from '../lib/dataSource.js';
import { navigate } from '../lib/router.js';

export function MbtiShareView({ code, savedCode = null }) {
  const data = useGuruDataset();
  const info = shareTypeInfo(code);
  const stats = useMemo(() => axisStats(code, {}), [code]);
  if (!info) return null;
  const fam = typeFamily(code);
  const role = roleModelFor(code, data);
  const result = { code, ...TYPES[code] };
  const hasOwn = savedCode && TYPES[savedCode];

  return (
    <div className="w-full max-w-[1100px] mx-auto px-4 py-8 md:py-10 space-y-6" data-testid="mbti-share-view">
      <div className="text-center space-y-1">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-md bg-arcade-ink text-white">
          <span className="font-arcade text-[11px]">SHARED</span>
          <span className="text-[12px] font-bold">친구가 공유한 투자 DNA 결과</span>
        </div>
      </div>

      <ShareCard result={result} role={role} stats={stats} fam={fam} shared />

      {/* 테스트로 이어지기 */}
      <section className="arcade-card overflow-hidden" data-testid="share-cta">
        <div className="px-5 h-10 flex items-center gap-2 bg-arcade-ink text-white">
          <span className="font-arcade text-[11px] text-arcade-gold">PLAYER 2</span>
          <span className="text-[13.5px] font-black">나는 어떤 거장과 닮았을까?</span>
        </div>
        <div className="p-5 flex flex-col md:flex-row md:items-center gap-4">
          <p className="flex-1 text-[14px] font-semibold text-zinc-700 leading-relaxed">
            12문항이면 내 투자 DNA와 롤모델 거장, 그 거장들이 이번 분기 SEC 13F에서 새로 산 종목까지 바로 볼 수 있어요. 2분 · 무료 · 이메일 불필요.
          </p>
          <div className="flex flex-wrap gap-3 shrink-0">
            <button onClick={() => navigate('mbti', ['test'])} className="arcade-btn h-12 px-6 bg-arcade-rose text-white text-[14.5px]">
              <span className="font-arcade text-[12px]">START</span> 나도 진단하기 <Icon name="arrow-right" size={15} />
            </button>
            {hasOwn && (
              <button onClick={() => navigate('mbti', ['result'])} className="arcade-btn h-12 px-5 bg-white text-zinc-900 text-[14px]">
                내 결과 보기 · {savedCode}
              </button>
            )}
          </div>
        </div>
      </section>

      {/* 유형 설명 */}
      <section className="grid md:grid-cols-2 gap-5">
        <div className="arcade-card p-5 space-y-3">
          <div className="font-arcade text-[11px] text-zinc-500">ABOUT {code}</div>
          <p className="text-[14.5px] font-semibold text-zinc-800 leading-relaxed">{info.desc}</p>
          {info.strengths.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {info.strengths.map((s) => (
                <span key={s} className="px-2 py-1 rounded border-2 border-arcade-ink bg-[#DCFCE7] text-[12.5px] font-extrabold text-zinc-900">
                  {s}
                </span>
              ))}
            </div>
          )}
          {info.weakness && (
            <p className="text-[13px] font-semibold text-zinc-700">
              <span className="font-extrabold text-[#BE123C]">조심할 함정 · </span>
              {info.weakness}
            </p>
          )}
        </div>
        <div className="arcade-card p-5 space-y-3">
          <div className="font-arcade text-[11px] text-zinc-500">ROLE MODEL</div>
          <p className="text-[14.5px] font-semibold text-zinc-800 leading-relaxed">
            이 유형의 롤모델은 <strong>{role.nameKr}</strong>({role.firmName})이에요. 최신 SEC 13F 공시로 지금 무엇을 들고 있는지 볼 수 있어요.
          </p>
          <div className="flex flex-wrap gap-3">
            <button onClick={() => navigate('guru', [role.id])} className="arcade-btn h-10 px-4 bg-white text-zinc-900 text-[13px]">
              {role.nameKr} 포트폴리오 <Icon name="arrow-right" size={14} />
            </button>
            <button onClick={() => navigate('mbti')} className="arcade-btn h-10 px-4 bg-white text-zinc-900 text-[13px]">
              16가지 유형 모두 보기
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}

export default MbtiShareView;
