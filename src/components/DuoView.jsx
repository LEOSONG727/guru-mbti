// v23 투자 MBTI 궁합 (/duo · /duo/<유형> 초대장 · /duo/<유형>-<유형> 결과)
import React, { useEffect, useMemo, useState } from 'react';
import { Icon, TickerBox } from './ui.jsx';
import { ShareBar } from './ShareBar.jsx';
import { TYPES } from '../data/mbtiData.js';
import { localPortraitUrl } from '../data/guruPortraits.js';
import { ROLE_MODEL } from '../lib/mbtiReport.js';
import { shareTypeInfo } from '../lib/mbtiShare.js';
import {
  TYPE_CODES, buildDuo, duoCommonStocks, duoInviteText, duoInviteUrl, duoOgImage, duoPath, duoResultText, duoResultUrl, duoSlug,
  parseDuoSlug, rankedMatches, rememberInvite,
} from '../lib/duo.js';
import { track } from '../lib/events.js';
import { navigate } from '../lib/router.js';
import { SITE_HOST } from '../lib/site.js';
import { quarterLabelKr } from '../lib/consensus.js';
import { useCountUp } from '../lib/useCountUp.js';

const Shell = ({ children, testId }) => (
  <div className="w-full max-w-[860px] mx-auto px-4 py-7 md:py-10 space-y-6" data-testid={testId}>
    {children}
  </div>
);

const Badge = ({ en, kr }) => (
  <div className="inline-flex items-center gap-2 px-3 py-1 rounded-md bg-arcade-ink text-white">
    <span className="font-arcade text-[11px] text-arcade-gold">{en}</span>
    <span className="text-[12px] font-bold">{kr}</span>
  </div>
);

/** 초대 공유 버튼 (내 유형이 정해진 사람) */
export function DuoInviteShare({ code, primary = '친구에게 궁합 신청', align = 'center' }) {
  const t = shareTypeInfo(code);
  return (
    <ShareBar
      testId="duo-invite"
      align={align}
      primary={primary}
      title="투자 궁합 신청"
      text={duoInviteText(code)}
      url={(source) => duoInviteUrl(code, source)}
      kakao={{ title: '우리 투자 궁합 몇 %일까?', description: `나는 "${t.name}" · 롤모델 ${t.role.nameKr}. 12문항이면 바로 나와요.`, imageUrl: duoOgImage(code), buttonTitle: '궁합 보기' }}
      story={{
        filename: `13f-duo-invite-${code}.png`,
        spec: () => ({
          accent: t.family.color,
          onAccent: t.family.onColor,
          kicker: 'INVESTOR DUO',
          code,
          blocks: [
            { type: 'text', text: '나랑 투자 궁합 볼 사람?', size: 66, weight: 900 },
            { type: 'portraits', items: [{ src: localPortraitUrl(t.role.id), label: `${t.role.nameKr}형`, bg: t.family.frame }, { label: '너는 어떤 형?', bg: '#FDE68A', glyph: '?' }], joiner: '×' },
            { type: 'pill', text: t.name, fill: '#FDE68A' },
            { type: 'text', text: t.tagline, size: 40, weight: 700, color: '#3F3F46' },
          ],
          cta: '12문항이면 궁합이 나와요',
          url: `${SITE_HOST}/duo/${code}`,
        }),
      }}
      onShare={(channel) => track('duo_invite', { channel })}
    />
  );
}

function PlayerFace({ info, tag, size = 'lg' }) {
  const box = size === 'lg' ? 'w-[116px] h-[116px] sm:w-[156px] sm:h-[156px]' : 'w-[72px] h-[72px]';
  return (
    <div className="flex flex-col items-center gap-2 min-w-0 flex-1 basis-0">
      <div className="relative">
        <img
          src={localPortraitUrl(info.role.id)}
          alt={`${info.role.nameKr} 초상`}
          width={156}
          height={156}
          className={`${box} rounded-xl object-cover object-top`}
          style={{ border: '2px solid #18181B', boxShadow: '4px 4px 0 #18181B', background: info.family.frame }}
        />
        {tag && <span className="absolute -top-2 -left-2 font-arcade text-[11px] px-2 py-0.5 rounded border-2 border-arcade-ink bg-arcade-gold text-zinc-900">{tag}</span>}
      </div>
      <div className="text-center min-w-0 w-full pt-1">
        <div className="text-[15px] sm:text-[17px] font-black text-zinc-900 break-keep leading-tight">{info.role.nameKr}형</div>
        <div className="font-arcade text-[11px] text-zinc-600">{info.code}</div>
      </div>
    </div>
  );
}

// ── 결과 ─────────────────────────────────────────────────────
function DuoResult({ a, b, data, savedCode }) {
  const duo = useMemo(() => buildDuo(a, b), [a, b]);
  const common = useMemo(() => duoCommonStocks(data, a, b, 3), [data, a, b]);
  const shown = useCountUp(duo.score);
  const mine = savedCode && (savedCode === a || savedCode === b);
  const tagOf = (code) => (duo.sameType || !mine ? null : code === savedCode ? '나' : '친구');
  useEffect(() => {
    track('duo_result', { once: true });
  }, []);

  const story = () => ({
    accent: duo.tier.color,
    onAccent: duo.tier.onColor,
    kicker: 'INVESTOR DUO',
    code: `RANK ${duo.tier.grade}`,
    blocks: [
      { type: 'portraits', items: [duo.a, duo.b].map((x) => ({ src: localPortraitUrl(x.role.id), label: `${x.role.nameKr}형`, sub: x.name, bg: x.family.frame })), joiner: '×' },
      { type: 'text', text: '우리 투자 궁합', size: 44, weight: 800, color: '#52525B' },
      { type: 'big', value: `${duo.score}%`, color: duo.tier.color === '#D97706' ? '#18181B' : duo.tier.color },
      { type: 'pill', text: duo.tier.title },
      { type: 'text', text: duo.good[0].text, size: 38, weight: 700, color: '#3F3F46' },
    ],
    cta: '너랑 나는 몇 %?',
    url: `${SITE_HOST}/duo`,
  });

  return (
    <Shell testId="duo-result">
      <div className="text-center">
        <Badge en="DUO RESULT" kr="투자 MBTI 궁합" />
      </div>

      <section className="arcade-card overflow-hidden" data-testid="duo-card">
        <div className="flex items-center justify-between px-5 h-11 border-b-2 border-arcade-ink" style={{ background: duo.tier.color, color: duo.tier.onColor }}>
          <span className="font-arcade text-[12px]">13F ARCADE · INVESTOR DUO</span>
          <span className="font-arcade text-[13px]">RANK {duo.tier.grade}</span>
        </div>
        <div className="px-4 py-6 sm:p-8 space-y-5">
          <div className="flex items-start justify-center gap-2 sm:gap-6 max-w-[480px] mx-auto">
            <PlayerFace info={duo.a} tag={tagOf(a)} />
            <span className="font-arcade shrink-0 mt-9 sm:mt-14 w-11 h-11 rounded-full border-2 border-arcade-ink bg-arcade-gold grid place-items-center text-[20px]" aria-hidden="true">×</span>
            <PlayerFace info={duo.b} tag={tagOf(b)} />
          </div>
          <div className="text-center space-y-2">
            <div className="text-[13px] font-extrabold text-zinc-600">투자 궁합</div>
            <div className="font-arcade text-[72px] sm:text-[92px] leading-none text-zinc-900" data-testid="duo-score" aria-label={`투자 궁합 ${duo.score}%`}>
              {Math.round(shown)}<span className="text-[0.55em]">%</span>
            </div>
            <div className="flex gap-[3px] p-[3px] rounded bg-arcade-ink max-w-[340px] mx-auto" aria-hidden="true">
              {Array.from({ length: 10 }, (_, i) => (
                <span key={i} className="flex-1 h-3 rounded-[1px]" style={{ background: i < Math.round(shown / 10) ? '#FDE68A' : '#52525B' }} />
              ))}
            </div>
            <h1 className="text-[24px] sm:text-[30px] font-black text-zinc-900 break-keep leading-tight pt-1">{duo.tier.title}</h1>
            <p className="text-[14.5px] font-semibold text-zinc-700 break-keep">{duo.tier.summary}</p>
          </div>
        </div>
        <div className="px-5 py-2 border-t-2 border-dashed border-zinc-300 flex justify-between text-[11px] font-bold text-zinc-600">
          <span>재미로 보는 투자 성향 궁합 · 투자 권유 아님</span>
          <span className="font-stat">{SITE_HOST}</span>
        </div>
      </section>

      {mine || savedCode ? (
        <ShareBar
          testId="duo-share"
          primary="결과 보내기"
          title={`투자 궁합 ${duo.score}%`}
          text={duoResultText(a, b)}
          url={(source) => duoResultUrl(a, b, source)}
          kakao={{ title: `투자 궁합 ${duo.score}% · ${duo.tier.title}`, description: `${duo.a.role.nameKr}형 × ${duo.b.role.nameKr}형`, imageUrl: duoOgImage(a, b), buttonTitle: '우리 궁합 보기' }}
          story={{ filename: `13f-duo-${duo.slug}.png`, spec: story }}
          onShare={(channel) => track('duo_share', { channel })}
        />
      ) : (
        <div className="arcade-card p-5 flex flex-col sm:flex-row sm:items-center gap-4 bg-arcade-gold" data-testid="duo-visitor-cta">
          <p className="flex-1 text-[15px] font-extrabold text-zinc-900 break-keep">나는 어떤 거장형일까? 12문항만 답하면 친구와의 궁합도 볼 수 있어요.</p>
          <button type="button" onClick={() => navigate('mbti', ['test'])} className="arcade-btn h-12 px-6 bg-arcade-rose text-white text-[14.5px]">
            내 유형 알아보기 <Icon name="arrow-right" size={16} />
          </button>
        </div>
      )}

      <section className="grid sm:grid-cols-2 gap-5">
        {[
          ['CHEMISTRY', '잘 맞는 점', duo.good, '#DCFCE7', '#15803D'],
          ['CRASH', '부딪히는 순간', duo.bad, '#FFE4E6', '#E11D48'],
        ].map(([en, kr, items, bg, dot]) => (
          <div key={en} className="arcade-card overflow-hidden">
            <div className="px-5 h-10 flex items-center gap-2 border-b-2 border-arcade-ink" style={{ background: bg }}>
              <span className="font-arcade text-[11px] text-zinc-900">{en}</span>
              <h2 className="text-[14px] font-black text-zinc-900">{kr}</h2>
            </div>
            <ul className="p-5 space-y-3">
              {items.map((x) => (
                <li key={x.text} className="flex gap-2.5 text-[14px] font-semibold text-zinc-800 leading-relaxed break-keep">
                  <span className="mt-1 w-4 h-4 shrink-0 rounded-[3px] border-2 border-arcade-ink" style={{ background: dot }} aria-hidden="true" />
                  {x.text}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </section>

      <section className="arcade-card overflow-hidden" data-testid="duo-axes">
        <div className="arcade-bar">
          <span className="font-arcade text-[11px] text-arcade-gold">4 AXES</span>
          <span className="text-[13px] font-black">네 가지 투자 습관 비교</span>
        </div>
        <ul>
          {duo.axes.map((x) => (
            <li key={x.key} className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 px-4 sm:px-6 py-3 border-b border-dashed border-zinc-300 last:border-0">
              <span className="text-[14px] font-extrabold text-zinc-900">
                <span className="font-arcade text-[12px] mr-1.5 text-zinc-600">{x.a.letter}</span>
                {x.a.label}
              </span>
              <span className="text-center">
                <span className="block text-[11.5px] font-bold text-zinc-600">{x.title}</span>
                <span className={`inline-block mt-0.5 text-[11.5px] font-black px-2 py-0.5 rounded border-2 border-arcade-ink ${x.same ? 'bg-[#DCFCE7]' : 'bg-arcade-gold'} text-zinc-900`}>{x.same ? '같아요' : '달라요'}</span>
              </span>
              <span className="text-[14px] font-extrabold text-zinc-900 text-right">
                {x.b.label}
                <span className="font-arcade text-[12px] ml-1.5 text-zinc-600">{x.b.letter}</span>
              </span>
            </li>
          ))}
        </ul>
        <div className="arcade-subbar !border-b-0 !border-t-2 border-arcade-ink text-[13px] font-bold text-zinc-800 flex-wrap">
          <span className="font-black">둘이 같이 투자한다면</span>
          <span className="break-keep">
            {duo.a.role.nameKr}형은 {duo.a.duty}, {duo.b.role.nameKr}형은 {duo.b.duty}
          </span>
        </div>
      </section>

      {common.length > 0 && (
        <section className="arcade-card overflow-hidden" data-testid="duo-common">
          <div className="px-5 pt-5 pb-3">
            <div className="font-arcade text-[11px] text-zinc-600">SHARED LOOT</div>
            <h2 className="text-[18px] font-black text-zinc-900 break-keep">두 유형의 거장이 함께 담은 종목</h2>
            <p className="text-[12.5px] font-semibold text-zinc-600 break-keep">{quarterLabelKr(data.quarter)} SEC 13F 기준이에요. 추천이 아니라 실제 보유 기록이에요.</p>
          </div>
          <ol className="border-t-2 border-arcade-ink">
            {common.map((s) => (
              <li key={s.ticker} className="border-b border-dashed border-zinc-300 last:border-0">
                <a href={`/stock/${s.ticker}`} className="flex items-center gap-3 px-5 py-3 hover:bg-arcade-paper">
                  <TickerBox ticker={s.ticker} size={38} />
                  <span className="min-w-0 flex-1">
                    <span className="block text-[14.5px] font-extrabold text-zinc-900 truncate">{s.nameKr}</span>
                    <span className="block text-[12px] font-semibold text-zinc-600 break-keep">
                      {[s.a, s.b].map((h) => `${data.gurusById[h.guruId]?.nameKr} ${h.weight < 0.1 ? '0.1% 미만' : `${Math.round(h.weight * 10) / 10}%`}`).join(' · ')}
                    </span>
                  </span>
                  <Icon name="chevron-right" size={16} className="text-zinc-500 shrink-0" />
                </a>
              </li>
            ))}
          </ol>
        </section>
      )}

      {savedCode && TYPES[savedCode] && (
        <section className="arcade-card p-5 space-y-4 text-center" data-testid="duo-next-invite">
          <h2 className="text-[18px] font-black text-zinc-900 break-keep">다른 친구와도 해 보기</h2>
          <DuoInviteShare code={savedCode} />
        </section>
      )}
      <MatchTable code={savedCode && TYPES[savedCode] ? savedCode : a} mine={Boolean(savedCode && TYPES[savedCode])} />
    </Shell>
  );
}

/** 잘 맞는 유형 3 · 조심할 유형 2 */
export function MatchTable({ code, mine = true }) {
  const list = rankedMatches(code);
  const rows = [...list.slice(0, 3).map((x) => ({ ...x, kind: 'best' })), ...list.slice(-2).map((x) => ({ ...x, kind: 'worst' }))];
  return (
    <section className="arcade-card overflow-hidden" data-testid="duo-matches">
      <div className="arcade-bar">
        <span className="font-arcade text-[11px] text-arcade-gold">MATCH TABLE</span>
        <h2 className="text-[13px] font-black">{mine ? '나와 잘 맞는 유형, 조심할 유형' : `${ROLE_MODEL[code].nameKr}형과 잘 맞는 유형`}</h2>
      </div>
      <ul>
        {rows.map((r) => (
          <li key={r.code} className="border-b border-dashed border-zinc-300 last:border-0">
            <a href={duoPath(code, r.code)} className="flex items-center gap-3 px-4 sm:px-5 py-2.5 hover:bg-arcade-paper">
              <span className={`shrink-0 w-[46px] text-center text-[11.5px] font-black px-1.5 py-0.5 rounded border-2 border-arcade-ink ${r.kind === 'best' ? 'bg-[#DCFCE7]' : 'bg-[#FFE4E6]'} text-zinc-900`}>{r.kind === 'best' ? '찰떡' : '조심'}</span>
              <img src={localPortraitUrl(r.role.id)} alt="" aria-hidden="true" width={40} height={40} loading="lazy" className="w-10 h-10 rounded-md object-cover object-top shrink-0" style={{ border: '2px solid #18181B', background: r.family.frame }} />
              <span className="min-w-0 flex-1">
                <span className="block text-[14px] font-extrabold text-zinc-900 truncate">{r.role.nameKr}형</span>
                <span className="block text-[12px] font-semibold text-zinc-600 truncate">{r.name}</span>
              </span>
              <span className="font-stat text-[17px] font-black text-zinc-900">{r.score}%</span>
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}

// ── 초대장 ───────────────────────────────────────────────────
function DuoInvite({ code, savedCode }) {
  const t = shareTypeInfo(code);
  useEffect(() => {
    track('duo_open', { once: true });
  }, []);
  function start() {
    try {
      rememberInvite(code, window.localStorage);
    } catch {
      /* 저장소를 못 쓰면 결과 화면에서 직접 고르면 된다 */
    }
    navigate('mbti', ['test']);
  }
  const has = savedCode && TYPES[savedCode];
  return (
    <Shell testId="duo-invite-view">
      <div className="text-center">
        <Badge en="NEW CHALLENGER" kr="투자 궁합 신청이 왔어요" />
      </div>
      <section className="arcade-card overflow-hidden">
        <div className="h-3 border-b-2 border-arcade-ink" style={{ background: t.family.color }} />
        <div className="px-5 py-7 sm:p-9 space-y-6 text-center">
          <h1 className="text-[26px] sm:text-[36px] font-black text-zinc-900 leading-tight break-keep">
            {t.role.nameKr}형 친구가
            <br />
            투자 궁합을 신청했어요
          </h1>
          <div className="flex items-start justify-center gap-3 sm:gap-6 max-w-[480px] mx-auto">
            <PlayerFace info={t} tag="친구" />
            <span className="font-arcade shrink-0 mt-9 sm:mt-14 w-11 h-11 rounded-full border-2 border-arcade-ink bg-arcade-gold grid place-items-center text-[20px]" aria-hidden="true">×</span>
            {has ? (
              <PlayerFace info={shareTypeInfo(savedCode)} tag="나" />
            ) : (
              <div className="flex flex-col items-center gap-2 flex-1 basis-0">
                <div className="w-[116px] h-[116px] sm:w-[156px] sm:h-[156px] rounded-xl bg-arcade-gold grid place-items-center font-arcade text-[54px] text-zinc-900" style={{ border: '2px solid #18181B', boxShadow: '4px 4px 0 #18181B' }}>
                  ?
                </div>
                <div className="pt-1 text-[15px] sm:text-[17px] font-black text-zinc-900">나는 어떤 형?</div>
              </div>
            )}
          </div>
          <p className="text-[14.5px] font-semibold text-zinc-700 break-keep">
            친구는 <b className="font-black text-zinc-900">{t.name}</b>. &ldquo;{t.tagline}&rdquo;
          </p>
          {has ? (
            <div className="space-y-3">
              <button type="button" onClick={() => navigate('duo', [duoSlug(code, savedCode)])} className="arcade-btn w-full sm:w-auto h-14 px-8 bg-arcade-rose text-white text-[16px]" data-testid="duo-open-result">
                우리 궁합 바로 보기 <Icon name="arrow-right" size={18} />
              </button>
              <button type="button" onClick={start} className="block mx-auto text-[13px] font-bold text-zinc-700 underline">
                테스트 다시 하고 보기
              </button>
            </div>
          ) : (
            <div className="space-y-2">
              <button type="button" onClick={start} className="arcade-btn w-full sm:w-auto h-14 px-8 bg-arcade-rose text-white text-[16px]" data-testid="duo-start">
                <span className="font-arcade text-[13px]">START</span> 12문항 답하고 궁합 보기
              </button>
              <p className="text-[12.5px] font-bold text-zinc-600">2분 · 무료 · 가입 없음</p>
            </div>
          )}
        </div>
      </section>
    </Shell>
  );
}

// ── 안내 · 직접 고르기 ────────────────────────────────────────
function TypeSelect({ id, label, value, onChange }) {
  return (
    <label htmlFor={id} className="block min-w-0">
      <span className="block text-[12.5px] font-extrabold text-zinc-700 mb-1.5">{label}</span>
      <select id={id} value={value} onChange={(e) => onChange(e.target.value)} className="w-full h-12 px-3 rounded-lg bg-white border-2 border-arcade-ink text-[14px] font-extrabold text-zinc-900">
        {TYPE_CODES.map((c) => (
          <option key={c} value={c}>
            {ROLE_MODEL[c].nameKr}형 · {TYPES[c].name}
          </option>
        ))}
      </select>
    </label>
  );
}

function DuoHome({ savedCode }) {
  const has = savedCode && TYPES[savedCode];
  const [a, setA] = useState(has ? savedCode : 'FCVS');
  const [b, setB] = useState('FTGS');
  return (
    <Shell testId="duo-home">
      <div className="text-center space-y-3">
        <Badge en="INVESTOR DUO" kr="투자 MBTI 궁합" />
        <h1 className="text-[30px] sm:text-[44px] font-black text-zinc-900 leading-[1.15] break-keep">우리 투자 궁합, 몇 %일까?</h1>
        <p className="text-[15px] font-semibold text-zinc-700 break-keep">친구·연인·동료에게 링크를 보내면, 상대가 12문항을 마치는 순간 둘의 궁합이 나와요.</p>
      </div>
      <section className="arcade-card p-5 sm:p-7 space-y-5 text-center">
        <div className="flex items-start justify-center gap-3 sm:gap-6 max-w-[480px] mx-auto">
          <PlayerFace info={shareTypeInfo(has ? savedCode : 'FCVS')} tag={has ? '나' : null} />
          <span className="font-arcade shrink-0 mt-9 sm:mt-14 w-11 h-11 rounded-full border-2 border-arcade-ink bg-arcade-gold grid place-items-center text-[20px]" aria-hidden="true">×</span>
          <PlayerFace info={shareTypeInfo('FTGS')} />
        </div>
        {has ? (
          <DuoInviteShare code={savedCode} />
        ) : (
          <div className="space-y-2">
            <button type="button" onClick={() => navigate('mbti', ['test'])} className="arcade-btn w-full sm:w-auto h-14 px-8 bg-arcade-rose text-white text-[16px]" data-testid="duo-home-start">
              <span className="font-arcade text-[13px]">START</span> 내 유형부터 알아보기
            </button>
            <p className="text-[12.5px] font-bold text-zinc-600">2분 · 무료 · 가입 없음</p>
          </div>
        )}
      </section>
      <section className="arcade-card p-5 sm:p-6 space-y-4">
        <h2 className="text-[17px] font-black text-zinc-900">두 유형을 알고 있다면 바로 보기</h2>
        <div className="grid sm:grid-cols-2 gap-3">
          <TypeSelect id="duo-a" label="내 유형" value={a} onChange={setA} />
          <TypeSelect id="duo-b" label="상대 유형" value={b} onChange={setB} />
        </div>
        <button type="button" onClick={() => navigate('duo', [duoSlug(a, b)])} className="arcade-btn w-full sm:w-auto h-12 px-6 bg-arcade-ink text-white text-[14px]" data-testid="duo-pick-go">
          궁합 보기 <Icon name="arrow-right" size={16} />
        </button>
      </section>
      <MatchTable code={has ? savedCode : 'FCVS'} mine={Boolean(has)} />
    </Shell>
  );
}

export function DuoView({ slug = null, data, savedCode = null }) {
  const parsed = slug ? parseDuoSlug(slug) : null;
  // 순서가 뒤집힌 주소·소문자 주소는 대표 주소로
  useEffect(() => {
    if (!parsed) return;
    const want = parsed.b ? duoSlug(parsed.a, parsed.b) : parsed.a;
    if (slug !== want) navigate('duo', [want], Object.fromEntries(new URLSearchParams(window.location.search)), { replace: true });
  }, [slug, parsed]);
  if (!parsed) return <DuoHome savedCode={savedCode} />;
  if (!parsed.b) return <DuoInvite code={parsed.a} savedCode={savedCode} />;
  const [a, b] = duoSlug(parsed.a, parsed.b).split('-');
  return <DuoResult key={`${a}-${b}`} a={a} b={b} data={data} savedCode={savedCode} />;
}

export default DuoView;
