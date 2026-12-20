// ─────────────────────────────────────────────────────────────
// v16 30초 아케이드 퀴즈 (/quiz)
// ─────────────────────────────────────────────────────────────
import React, { useEffect, useMemo, useState } from 'react';
import { Icon } from './ui.jsx';
import { LoadingBlock } from './SharedViews.jsx';
import { buildQuizRound, quizGrade } from '../lib/arcadeQuiz.js';
import { quarterLabelKr } from '../lib/consensus.js';
import { navigate } from '../lib/router.js';
import { buildShareUrl, copyShareText, openXShare, shareNative } from '../lib/share.js';
import { AlertSignup } from './AlertSignup.jsx';

const CHOICE_KEYS = ['A', 'B', 'C', 'D'];
const ROUND_SECONDS = 30;
const KST_OFFSET_MS = 9 * 60 * 60 * 1000;

/** 한국 표준시(KST) 기준 YYYYMMDD 정수 일일 시드 */
// eslint-disable-next-line react-refresh/only-export-components
export function dailyKstSeed(date = new Date()) {
  const kst = new Date(date.getTime() + KST_OFFSET_MS);
  const y = kst.getUTCFullYear();
  const m = kst.getUTCMonth() + 1;
  const d = kst.getUTCDate();
  return y * 10000 + m * 100 + d;
}

function formatSeedDate(seed) {
  const s = String(Math.floor(Number(seed) || 0));
  if (!/^\d{8}$/.test(s)) return null;
  return `${s.slice(0, 4)}.${s.slice(4, 6)}.${s.slice(6, 8)}`;
}

function XGlyph({ size = 14 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" fill="currentColor">
      <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
    </svg>
  );
}

export function ArcadeQuizView({ data, initialSeed = null }) {
  const dailySeed = useMemo(() => dailyKstSeed(), []);
  const [seed, setSeed] = useState(() => (initialSeed !== null && initialSeed !== undefined ? initialSeed : dailySeed));
  const [stageIdx, setStageIdx] = useState(0);
  const [selectedIdx, setSelectedIdx] = useState(null);
  const [answers, setAnswers] = useState([]);
  const [secondsLeft, setSecondsLeft] = useState(ROUND_SECONDS);
  const [copied, setCopied] = useState(false);
  const dailyDateLabel = formatSeedDate(dailySeed);

  const questions = useMemo(() => {
    if (data?.status !== 'ready') return [];
    return buildQuizRound(data, { seed, count: 5 });
  }, [data, seed]);

  const total = questions.length;
  const finished = total > 0 && stageIdx >= total;
  const currentQ = !finished ? questions[stageIdx] : null;
  const score = answers.filter((a) => a.correct).length;
  const points = score * 100;

  useEffect(() => {
    if (data?.status !== 'ready' || finished || total === 0) return undefined;
    const id = setInterval(() => {
      setSecondsLeft((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(id);
  }, [data?.status, finished, total, seed]);

  if (data?.status !== 'ready') return <LoadingBlock />;

  if (total === 0) {
    return (
      <div className="w-full max-w-[1150px] mx-auto px-4 py-8 md:py-10 space-y-6">
        <div className="arcade-card p-6 text-center text-[14px] font-bold text-zinc-700 break-keep">
          퀴즈를 생성할 SEC 13F 데이터가 아직 부족합니다.
        </div>
      </div>
    );
  }

  function handlePickChoice(choiceIdx) {
    if (selectedIdx !== null || !currentQ) return;
    setSelectedIdx(choiceIdx);
    const correct = choiceIdx === currentQ.answerIndex;
    setAnswers((prev) => [...prev, { id: currentQ.id, prompt: currentQ.prompt, correct, chosen: choiceIdx, answerIndex: currentQ.answerIndex }]);
  }

  function handleNextStage() {
    setSelectedIdx(null);
    setStageIdx((prev) => prev + 1);
  }

  function handleReplay() {
    setSeed((s) => s + 13);
    setStageIdx(0);
    setSelectedIdx(null);
    setAnswers([]);
    setSecondsLeft(ROUND_SECONDS);
    setCopied(false);
  }

  const grade = quizGrade(score, total);
  const rankTextCls = grade.rank === 'S' ? 'text-arcade-ink' : 'text-white';

  function makeQuizShareUrl(source) {
    return buildShareUrl('/quiz', {
      source,
      medium: 'share',
      campaign: 'arcade_quiz',
      content: `rank_${grade.rank.toLowerCase()}`,
    });
  }

  async function handleShareNative() {
    const url = makeQuizShareUrl('native');
    const text = `오늘의 13F 퀴즈 결과: ${grade.rank}랭크 (${score}/${total}, ${points}점) · "${grade.title}"`;
    const ok = await shareNative({ title: '오늘의 13F 퀴즈 | 13F ARCADE', text, url });
    if (!ok) {
      const didCopy = await copyShareText(`${text}\n${url}`);
      if (didCopy) {
        setCopied(true);
        setTimeout(() => setCopied(false), 2500);
      }
    }
  }

  function handleShareX() {
    const text = `13F ARCADE 30초 퀴즈 결과: ${grade.rank}랭크 (${score}/${total}, ${points}점) · "${grade.title}"\n너도 월가 거장 포트폴리오 실력을 테스트해 봐! #13F #미국주식`;
    openXShare({ text, url: makeQuizShareUrl('x') });
  }

  async function handleCopyLink() {
    const text = `13F ARCADE 30초 퀴즈 ${grade.rank}랭크 (${score}/${total}) 도전하기: ${makeQuizShareUrl('copy_link')}`;
    const ok = await copyShareText(text);
    if (ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } else {
      setCopied(false);
    }
  }

  return (
    <div className="w-full max-w-[1150px] mx-auto px-4 py-8 md:py-10 space-y-6" data-testid="arcade-quiz-view">
      <header className="text-center space-y-2">
        <div className="flex flex-wrap items-center justify-center gap-2">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-md bg-arcade-ink text-white">
            <span className="font-arcade text-[11px] text-arcade-gold">30S QUIZ</span>
            <span className="text-[12px] font-bold">{quarterLabelKr(data.quarter)} SEC 13F</span>
          </div>
          {dailyDateLabel && (
            <span
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-md border-2 border-arcade-ink bg-arcade-gold text-zinc-900 text-[12px] font-black font-stat"
              data-testid="quiz-daily-badge"
            >
              오늘의 13F 퀴즈 · {dailyDateLabel}
            </span>
          )}
        </div>
        <h1 className="text-[26px] md:text-[36px] font-black text-zinc-900 leading-tight break-keep">
          30초 아케이드 13F 퀴즈
        </h1>
        <p className="text-[14px] font-semibold text-zinc-600 break-keep">
          실제 SEC 13F 공시 데이터로 출제되는 5단계 스피드 퀴즈! 월가 거장들의 진짜 픽을 맞혀 보세요.
        </p>
      </header>

      <div className="max-w-[780px] mx-auto">
        {!finished && currentQ ? (
          <section className="arcade-card overflow-hidden" data-testid="quiz-cabinet">
            {/* 게임기 상단 상태바 */}
            <div className="bg-arcade-ink text-white px-5 py-2.5 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span className="font-arcade text-[11px] text-arcade-gold" data-testid="quiz-stage">
                  STAGE <span className="font-stat">{stageIdx + 1}/{total}</span>
                </span>
                <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-zinc-800 text-zinc-200 border border-zinc-700">
                  {currentQ.stageLabel}
                </span>
              </div>
              <div className="flex items-center gap-3 font-arcade text-[11px]">
                <span className={`font-stat ${secondsLeft <= 5 ? 'text-[#F43F5E]' : 'text-zinc-300'}`} data-testid="quiz-timer">
                  {secondsLeft}s
                </span>
                <span className="text-arcade-gold" data-testid="quiz-score">
                  SCORE <span className="font-stat">{String(points).padStart(3, '0')}</span>
                </span>
              </div>
            </div>

            {/* 진행 바 */}
            <div className="bg-arcade-cream border-b-2 border-arcade-ink px-5 py-3 flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5" aria-hidden="true">
                {questions.map((q, i) => {
                  const ans = answers[i];
                  let bg = 'bg-zinc-200';
                  if (ans) bg = ans.correct ? 'bg-arcade-green' : 'bg-arcade-rose';
                  else if (i === stageIdx) bg = 'bg-arcade-gold';
                  return <span key={q.id} className={`w-7 h-2.5 rounded-sm border border-arcade-ink ${bg}`} />;
                })}
              </div>
              <span className="font-stat text-[12px] font-bold text-zinc-600">
                정답 <span className="text-zinc-900 font-black">{score}</span> / {total}
              </span>
            </div>

            {/* 질문 & 보기 */}
            <div className="p-5 md:p-7 space-y-5">
              <div className="space-y-3">
                <h2 className="text-[19px] md:text-[22px] font-black text-zinc-900 leading-snug break-keep" data-testid="quiz-prompt">
                  {currentQ.prompt}
                </h2>
                <div className="arcade-inset px-4 py-3 flex items-start gap-2.5">
                  <span className="font-arcade text-[10px] px-2 py-0.5 rounded bg-arcade-ink text-arcade-gold shrink-0 mt-0.5">
                    CLUE
                  </span>
                  <p className="text-[13px] font-bold text-zinc-800 leading-relaxed break-keep" data-testid="quiz-clue">
                    {currentQ.clue}
                  </p>
                </div>
              </div>

              <div className="space-y-2.5" role="group" aria-label="퀴즈 선택지">
                {currentQ.choices.map((choice, idx) => {
                  const isAnswered = selectedIdx !== null;
                  const isCorrect = idx === currentQ.answerIndex;
                  const isChosen = idx === selectedIdx;

                  let btnCls = 'bg-white text-zinc-900 hover:bg-arcade-cream';
                  if (isAnswered) {
                    if (isCorrect) btnCls = 'bg-arcade-green-soft text-arcade-green border-arcade-green';
                    else if (isChosen) btnCls = 'bg-arcade-rose-soft text-arcade-rose border-arcade-rose';
                    else btnCls = 'bg-zinc-100 text-zinc-500';
                  }

                  return (
                    <button
                      key={`${currentQ.id}-${idx}`}
                      type="button"
                      disabled={isAnswered}
                      onClick={() => handlePickChoice(idx)}
                      data-testid={`quiz-choice-${idx}`}
                      className={`arcade-btn w-full !justify-between px-4 py-3 text-left text-[14px] ${btnCls}`}
                    >
                      <span className="flex items-center gap-3 min-w-0">
                        <span className="font-arcade text-[11px] w-7 h-7 rounded border-2 border-arcade-ink bg-arcade-gold text-zinc-900 flex items-center justify-center shrink-0">
                          {CHOICE_KEYS[idx]}
                        </span>
                        <span className="font-extrabold break-keep">{choice}</span>
                      </span>
                      {isAnswered && isCorrect && <span className="font-arcade text-[10px] shrink-0">OK</span>}
                      {isAnswered && isChosen && !isCorrect && <span className="font-arcade text-[10px] shrink-0">MISS</span>}
                    </button>
                  );
                })}
              </div>

              {selectedIdx !== null && (
                <div
                  className={`arcade-inset p-4 space-y-3 ${
                    selectedIdx === currentQ.answerIndex ? 'bg-arcade-green-soft' : 'bg-arcade-rose-soft'
                  }`}
                  data-testid="quiz-feedback"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`font-arcade text-[11px] ${
                        selectedIdx === currentQ.answerIndex ? 'text-arcade-green' : 'text-arcade-rose'
                      }`}
                    >
                      {selectedIdx === currentQ.answerIndex ? '✓ 정답! +100 PTS' : '✕ 아쉽네요!'}
                    </span>
                    <span className="font-stat text-[12px] font-bold text-zinc-600">
                      정답: {CHOICE_KEYS[currentQ.answerIndex]}
                    </span>
                  </div>
                  <p className="text-[13.5px] font-bold text-zinc-800 leading-relaxed break-keep">
                    {currentQ.explanation}
                  </p>
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={handleNextStage}
                      className="arcade-btn h-10 px-5 bg-arcade-ink text-arcade-gold text-[13.5px]"
                      data-testid="quiz-next"
                    >
                      {stageIdx + 1 >= total ? '최종 성적표 보기 →' : '다음 스테이지 →'}
                    </button>
                  </div>
                </div>
              )}
            </div>
          </section>
        ) : (
          <section className="arcade-card overflow-hidden" data-testid="quiz-grade-card">
            <div className="bg-arcade-ink text-white px-5 py-2.5 flex items-center justify-between gap-2">
              <span className="font-arcade text-[11px] text-arcade-gold">GAME CLEAR · FINAL GRADE</span>
              <span className="font-arcade text-[11px] text-white">
                SCORE <span className="font-stat text-arcade-gold">{String(points).padStart(3, '0')}</span>
              </span>
            </div>

            <div className="p-6 md:p-8 space-y-6 text-center">
              <div className="flex flex-col items-center gap-3">
                <div
                  className={`w-24 h-24 rounded-xl border-2 border-arcade-ink flex flex-col items-center justify-center ${rankTextCls}`}
                  style={{ background: grade.badgeColor, boxShadow: '4px 4px 0 #18181B' }}
                  data-testid="quiz-rank"
                >
                  <span className="font-arcade text-[10px]">RANK</span>
                  <span className="font-arcade text-[38px] leading-none">{grade.rank}</span>
                </div>
                <div className="space-y-1">
                  <h2 className="text-[24px] md:text-[28px] font-black text-zinc-900 break-keep">{grade.title}</h2>
                  <p className="font-stat text-[15px] font-black text-zinc-700">
                    {score} / {total} 정답 · {points}점
                  </p>
                  <p className="text-[13.5px] font-semibold text-zinc-600 max-w-[520px] mx-auto break-keep">
                    {grade.summary}
                  </p>
                </div>
              </div>

              <div className="arcade-inset p-4 text-left space-y-2">
                <div className="font-arcade text-[10.5px] text-zinc-600">STAGE LOG</div>
                <ul className="divide-y divide-dashed divide-zinc-300">
                  {answers.map((a, i) => (
                    <li key={a.id} className="py-2 flex items-center justify-between gap-3 text-[12.5px]">
                      <span className="font-bold text-zinc-800 truncate">
                        <span className="font-stat mr-1.5 text-zinc-500">Q{i + 1}.</span>
                        {a.prompt}
                      </span>
                      <span className={`font-arcade text-[10.5px] shrink-0 ${a.correct ? 'text-arcade-green' : 'text-arcade-rose'}`}>
                        {a.correct ? 'PASS' : 'MISS'}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="flex flex-wrap justify-center gap-3">
                <button
                  type="button"
                  onClick={handleReplay}
                  className="arcade-btn h-11 px-5 bg-arcade-rose text-white text-[13.5px]"
                  data-testid="quiz-replay"
                >
                  <Icon name="rotate-ccw" size={15} /> 다시 도전하기
                </button>
                <button
                  type="button"
                  onClick={handleShareNative}
                  className="arcade-btn h-11 px-5 bg-arcade-gold text-zinc-900 text-[13.5px]"
                  data-testid="quiz-share-native"
                >
                  <Icon name="share-2" size={15} /> 공유하기
                </button>
                <button
                  type="button"
                  onClick={handleShareX}
                  className="arcade-btn h-11 px-5 bg-arcade-ink text-white text-[13.5px]"
                  data-testid="quiz-share-x"
                >
                  <XGlyph /> X에 공유
                </button>
                <button
                  type="button"
                  onClick={handleCopyLink}
                  className={`arcade-btn h-11 px-5 text-[13.5px] ${copied ? 'bg-arcade-green text-white' : 'bg-white text-zinc-900'}`}
                  data-testid="quiz-copy-link"
                >
                  <Icon name={copied ? 'check' : 'share-2'} size={15} /> {copied ? '복사 완료!' : '결과 링크 복사'}
                </button>
              </div>

              <nav className="pt-2 flex flex-wrap justify-center gap-2" aria-label="다음 탐색 링크">
                <a
                  href="/mbti"
                  onClick={(e) => {
                    e.preventDefault();
                    navigate('mbti');
                  }}
                  className="arcade-btn h-9 px-3.5 bg-arcade-cream text-zinc-800 text-[12.5px]"
                >
                  투자성향 MBTI
                </a>
                <a
                  href="/vs"
                  onClick={(e) => {
                    e.preventDefault();
                    navigate('vs');
                  }}
                  className="arcade-btn h-9 px-3.5 bg-arcade-cream text-zinc-800 text-[12.5px]"
                >
                  구루 VS 대결
                </a>
                <a
                  href="/gurus"
                  onClick={(e) => {
                    e.preventDefault();
                    navigate('gurus');
                  }}
                  className="arcade-btn h-9 px-3.5 bg-arcade-cream text-zinc-800 text-[12.5px]"
                >
                  구루 도감 보기
                </a>
                <a
                  href="/themes"
                  onClick={(e) => {
                    e.preventDefault();
                    navigate('themes');
                  }}
                  className="arcade-btn h-9 px-3.5 bg-arcade-cream text-zinc-800 text-[12.5px]"
                >
                  테마별 월가 픽
                </a>
              </nav>

              <div className="pt-4 text-left">
                <AlertSignup sourcePage="home" />
              </div>
            </div>
          </section>
        )}
      </div>
    </div>
  );
}

export default ArcadeQuizView;
