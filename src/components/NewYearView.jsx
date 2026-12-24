// v24 새해 투자 카드 (/newyear · /newyear/<유형>?m=<미션>)
import React, { useEffect, useMemo, useState } from 'react';
import { Icon } from './ui.jsx';
import { ShareBar } from './ShareBar.jsx';
import { Sheep } from './NewYearBanner.jsx';
import { TYPES } from '../data/mbtiData.js';
import { SHEEP_H, SHEEP_W, sheepCells } from '../data/sheepSprite.js';
import { localPortraitUrl } from '../data/guruPortraits.js';
import { TYPE_CODES, duoPath } from '../lib/duo.js';
import { track } from '../lib/events.js';
import { shareTypeInfo } from '../lib/mbtiShare.js';
import {
  NEWYEAR, dealThree, loadDraw, newYearCard, newYearOgImage, newYearShareText, newYearShareUrl, rememberNewYearReturn, saveDraw,
} from '../lib/newYear.js';
import { helperFacts } from '../lib/newYearFacts.js';
import { navigate } from '../lib/router.js';
import { SITE_HOST } from '../lib/site.js';

const store = () => {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
};

const Title = ({ children, sub }) => (
  <div className="text-center space-y-3">
    <Sheep width={104} className="mx-auto" />
    <div className="inline-flex items-center gap-2 px-3 py-1 rounded-md bg-arcade-ink text-white">
      <span className="font-arcade text-[11px] text-arcade-gold">NEW YEAR {NEWYEAR.year}</span>
      <span className="text-[12px] font-bold">{NEWYEAR.label}</span>
    </div>
    <h1 className="text-[28px] sm:text-[38px] font-black text-zinc-900 leading-tight break-keep">{children}</h1>
    {sub && <p className="text-[15px] font-semibold text-zinc-700 break-keep">{sub}</p>}
  </div>
);

/** 유형을 모를 때: 테스트로 보내거나, 아는 사람은 바로 고른다 */
function PickType({ onPick }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Title sub="투자 성향을 알면 올해의 미션과 도와줄 거장이 정해져요.">
        올해 나를 도와줄
        <br />
        투자 거장은 누구?
      </Title>
      <section className="arcade-card p-5 sm:p-7 text-center space-y-3">
        <button
          type="button"
          onClick={() => {
            rememberNewYearReturn(store());
            navigate('mbti', ['test']);
          }}
          className="arcade-btn w-full sm:w-auto h-[52px] px-7 bg-arcade-rose text-white text-[16px]"
          data-testid="newyear-test"
        >
          12문항으로 시작하기 <Icon name="arrow-right" size={17} />
        </button>
        <p className="text-[13px] font-bold text-zinc-600">2분이면 끝나고, 바로 카드를 뽑아요.</p>
        <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} className="text-[14px] font-extrabold text-zinc-800 underline underline-offset-4 py-2" data-testid="newyear-know">
          내 투자 MBTI를 이미 알아요
        </button>
        {open && (
          <ul className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-1 text-left" data-testid="newyear-types">
            {TYPE_CODES.map((c) => {
              const t = shareTypeInfo(c);
              return (
                <li key={c}>
                  <button type="button" onClick={() => onPick(c)} className="arcade-btn w-full h-auto !justify-start gap-2 p-2 bg-white text-left">
                    <img src={localPortraitUrl(t.role.id)} alt="" width={40} height={40} className="w-10 h-10 shrink-0 rounded-md object-cover object-top border-2 border-arcade-ink" />
                    <span className="min-w-0">
                      <span className="block font-arcade text-[12px] text-zinc-900">{c}</span>
                      <span className="block text-[11.5px] font-bold text-zinc-700 truncate">{t.role.nameKr.split(' ').pop()}형</span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </>
  );
}

const POSITIONS = ['왼쪽', '가운데', '오른쪽'];

/** 뒤집힌 카드 세 장 → 하나를 고르면 뒤집히고 결과로 넘어간다 */
function Draw({ code, onDone, onChangeType }) {
  const [three] = useState(() => dealThree(code));
  const [picked, setPicked] = useState(null);
  const t = shareTypeInfo(code);
  useEffect(() => {
    if (picked === null) return undefined;
    const calm = typeof window.matchMedia !== 'function' || window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const id = setTimeout(() => onDone(three[picked]), calm ? 0 : 1100);
    return () => clearTimeout(id);
  }, [picked, three, onDone]);
  return (
    <>
      <Title sub={`${t.role.nameKr}형(${code})을 위한 카드 세 장이에요.`}>
        마음이 가는 카드를
        <br />
        한 장 골라 주세요
      </Title>
      <div className="grid grid-cols-3 gap-3 sm:gap-6 max-w-[620px] mx-auto" data-testid="newyear-draw">
        {three.map((id, i) => (
          <button
            key={id}
            type="button"
            disabled={picked !== null}
            onClick={() => setPicked(i)}
            aria-label={`${POSITIONS[i]} 카드 고르기`}
            className={`ny-card group ${picked === i ? 'is-open' : ''} ${picked !== null && picked !== i ? 'opacity-40' : ''}`}
            data-testid={`newyear-card-${i}`}
          >
            <span className="ny-inner">
              <span className="ny-face bg-arcade-rose">
                <span className="absolute inset-[7px] rounded-md border-2 border-arcade-gold/80 grid place-items-center">
                  <span className="space-y-2 sm:space-y-4 text-center">
                    <span className="grid place-items-center w-[58px] h-[58px] sm:w-[92px] sm:h-[92px] rounded-full bg-arcade-gold mx-auto">
                      <Sheep width={42} className="sm:scale-150" />
                    </span>
                    <span className="block font-arcade text-[13px] sm:text-[17px] text-arcade-gold">{NEWYEAR.year}</span>
                  </span>
                </span>
              </span>
              <span className="ny-face ny-back bg-arcade-gold grid place-items-center p-2">
                <span className="text-[14px] sm:text-[20px] font-black text-zinc-900 leading-tight break-keep">{picked === i ? newYearCard(code, id).mission.title : ''}</span>
              </span>
            </span>
          </button>
        ))}
      </div>
      <p className="text-center">
        <button type="button" onClick={onChangeType} className="text-[13.5px] font-bold text-zinc-700 underline underline-offset-4 py-2">
          다른 유형으로 뽑기
        </button>
      </p>
    </>
  );
}

function storySpec(card) {
  return {
    accent: '#E11D48',
    onAccent: '#FFFFFF',
    kicker: `NEW YEAR ${NEWYEAR.year}`,
    code: card.code,
    blocks: [
      { type: 'pixels', w: SHEEP_W, h: SHEEP_H, cells: sheepCells(), cell: 13 },
      { type: 'text', text: '내 올해의 투자 카드', size: 40, weight: 800, color: '#52525B' },
      { type: 'text', text: card.mission.title, size: 88, weight: 900, lh: 1.2 },
      { type: 'pill', text: card.mission.text, size: 42 },
      { type: 'portraits', items: [{ src: localPortraitUrl(card.helper.role.id), label: `도와줄 거장 ${card.helper.role.nameKr}`, bg: card.helper.family.frame }], size: 300 },
      { type: 'text', text: `조심할 습관: ${card.watch}`, size: 36, weight: 700, color: '#3F3F46' },
    ],
    cta: '너는 무슨 카드가 나올까?',
    url: `${SITE_HOST}/newyear`,
    note: '재미로 보는 새해 카드 · 투자 권유 아님',
  };
}

function Result({ card, mine, data, onAgain, onDrawMine }) {
  const facts = useMemo(() => (data?.status === 'ready' ? helperFacts(data, card.helper.role.id) : null), [data, card]);
  return (
    <>
      <section className="arcade-card overflow-hidden" data-testid="newyear-result">
        <div className="flex items-center justify-between px-5 h-11 bg-arcade-rose text-white border-b-2 border-arcade-ink">
          <span className="font-arcade text-[12px]">NEW YEAR {NEWYEAR.year}</span>
          <span className="font-arcade text-[13px]">{card.code}</span>
        </div>
        <div className="px-5 pt-6 pb-7 sm:px-8 text-center space-y-4">
          <Sheep width={92} className="mx-auto" />
          <p className="text-[14px] font-extrabold text-zinc-600">{mine ? '올해 내가 뽑은 투자 카드' : `${card.type.role.nameKr}형 친구가 뽑은 투자 카드`}</p>
          <h1 className="text-[34px] sm:text-[46px] font-black text-zinc-900 leading-none break-keep">{card.mission.title}</h1>
          <p className="inline-block px-4 py-2.5 rounded-lg border-2 border-arcade-ink bg-arcade-gold text-[17px] sm:text-[20px] font-black text-zinc-900 break-keep">{card.mission.text}</p>
          <p className="text-[14.5px] font-semibold text-zinc-700 break-keep">{card.mission.why}</p>
        </div>
        <div className="border-t-2 border-arcade-ink p-5 sm:p-6 flex items-start gap-4 bg-arcade-cream">
          <img
            src={localPortraitUrl(card.helper.role.id)}
            alt={`${card.helper.role.nameKr} 초상`}
            width={96}
            height={96}
            className="w-20 h-20 sm:w-24 sm:h-24 shrink-0 rounded-xl object-cover object-top border-2 border-arcade-ink"
            style={{ background: card.helper.family.frame }}
          />
          <div className="min-w-0 space-y-1">
            <h2 className="text-[17px] sm:text-[19px] font-black text-zinc-900 break-keep">도와줄 거장: {card.helper.role.nameKr}</h2>
            <p className="text-[14px] font-semibold text-zinc-700 leading-relaxed break-keep">{card.helpText}</p>
          </div>
        </div>
        <div className="border-t-2 border-arcade-ink px-5 sm:px-6 py-4">
          <h2 className="text-[14px] font-black text-zinc-900">올해 조심할 습관</h2>
          <p className="text-[15.5px] font-bold text-zinc-800 break-keep">{card.watch}</p>
        </div>
        <div className="px-5 py-2 border-t-2 border-dashed border-zinc-300 flex justify-between gap-3 text-[11px] font-bold text-zinc-600">
          <span>재미로 보는 새해 카드 · 투자 권유 아님</span>
          <span className="font-stat">{SITE_HOST}</span>
        </div>
      </section>

      {mine ? (
        <>
          <ShareBar
            testId="newyear-share"
            primary="내 카드 보내기"
            title={`${NEWYEAR.year} 새해 투자 카드`}
            text={newYearShareText(card)}
            url={(source) => newYearShareUrl(card, source)}
            kakao={{ title: `내 ${NEWYEAR.year} 투자 카드는 "${card.mission.title}"`, description: `올해의 미션: ${card.mission.text}`, imageUrl: newYearOgImage(card.code), buttonTitle: '나도 뽑기' }}
            story={{ filename: `13f-newyear-${card.code}-${card.mission.id}.png`, spec: () => storySpec(card) }}
            onShare={(channel) => track('newyear_share', { channel })}
          />
          <p className="text-center">
            <button type="button" onClick={onAgain} className="text-[13.5px] font-bold text-zinc-700 underline underline-offset-4 py-2" data-testid="newyear-again">
              다시 뽑기
            </button>
          </p>
        </>
      ) : (
        <button type="button" onClick={onDrawMine} className="arcade-btn w-full h-[54px] bg-arcade-rose text-white text-[17px]" data-testid="newyear-draw-mine">
          나도 {NEWYEAR.year} 카드 뽑기 <Icon name="arrow-right" size={18} />
        </button>
      )}

      {facts && (
        <section className="arcade-card p-5 sm:p-6 space-y-3" data-testid="newyear-facts">
          <h2 className="text-[17px] font-black text-zinc-900 break-keep">{facts.name}의 실제 포트폴리오</h2>
          <p className="text-[14.5px] font-semibold text-zinc-700 leading-relaxed break-keep">
            {facts.quarter} 말 기준 가장 크게 담은 종목은 {facts.top.name}({Math.round(facts.top.weight * 10) / 10}%)이에요.{' '}
            {facts.fresh ? `새로 산 종목은 ${facts.fresh}개이고, 그중 ${facts.freshTop.name}의 비중이 가장 커요.` : '이 분기에 새로 산 종목은 없었어요.'}
          </p>
          <div className="flex flex-wrap gap-2.5">
            <a href={`/guru/${card.helper.role.id}`} className="arcade-btn h-11 px-4 bg-white text-zinc-900 text-[14px]">
              매매 전체 보기 <Icon name="arrow-right" size={15} />
            </a>
            <a href={duoPath(card.code, card.helper.code)} className="arcade-btn h-11 px-4 bg-arcade-gold text-zinc-900 text-[14px]">
              둘의 투자 궁합 보기
            </a>
          </div>
        </section>
      )}
    </>
  );
}

export function NewYearView({ slug = null, mission = null, data = null, savedCode = null }) {
  const shared = useMemo(() => {
    const card = slug ? newYearCard(slug, mission) : null;
    return card?.mission ? card : null;
  }, [slug, mission]);
  const [draw, setDraw] = useState(() => loadDraw(store()));
  // 친구 카드로 들어왔어도 내가 뽑은 것과 같은 카드면 내 카드로 본다
  const [viewingFriend, setViewingFriend] = useState(() => Boolean(shared && !(draw && draw.code === shared.code && draw.mission === shared.mission.id)));
  const known = savedCode && TYPES[savedCode] ? savedCode : null;
  // v26: 공유하다 ?m= 이 잘려 /newyear/FCVS 만 남으면 유형 고르기 대신 그 유형의 카드 뽑기로 잇는다 (유형은 화면에서 바꿀 수 있다)
  const [code, setCode] = useState(() => draw?.code || known || newYearCard(slug)?.code || null);
  useEffect(() => {
    track('newyear_open', { once: true });
  }, []);

  const onDone = React.useCallback(
    (id) => {
      const next = { code, mission: id };
      saveDraw(next, store());
      setDraw(next);
      track('newyear_draw', { once: true });
      window.scrollTo?.({ top: 0 });
    },
    [code],
  );

  let body;
  if (viewingFriend)
    body = (
      <Result
        card={shared}
        mine={false}
        data={data}
        onDrawMine={() => {
          setViewingFriend(false);
          navigate('newyear', []);
        }}
      />
    );
  else if (draw)
    body = (
      <Result
        card={newYearCard(draw.code, draw.mission)}
        mine
        data={data}
        onAgain={() => {
          saveDraw(null, store());
          setCode(known || draw.code);
          setDraw(null);
        }}
      />
    );
  else if (code) body = <Draw key={code} code={code} onDone={onDone} onChangeType={() => setCode(null)} />;
  else body = <PickType onPick={setCode} />;

  return (
    <div className="w-full max-w-[720px] mx-auto px-4 py-7 md:py-10 space-y-6" data-testid="newyear-view">
      {body}
    </div>
  );
}

export default NewYearView;
