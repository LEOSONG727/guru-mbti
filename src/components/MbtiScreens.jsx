import React, { useState, useMemo, useDeferredValue, useEffect } from "react";
import { QUESTIONS, TYPES } from "../data/mbtiData";
import { GROUP_CONSENSUS } from "../data/groupConsensus";
import { supabase, isSupabaseConfigured, fallbackAuth } from "../utils/supabase";
import { Icon, PositionTypeBadge, ActivityBadge } from "./ui.jsx";
import { LoadingBlock, DataStatusBanner } from "./SharedViews.jsx";
import { GuruMoves } from "./GuruMoves.jsx";
import { ArcadeReport } from "./MbtiReport.jsx";
import { ROLE_MODEL, similarGurus, typeFamily } from "../lib/mbtiReport.js";
import { localPortraitUrl } from "../data/guruPortraits.js";
import { useGuruDataset } from "../lib/dataSource.js";
import { quarterLabelKr, guruPortfolioStats } from "../lib/consensus.js";
import { getStockMeta, sectorColor } from "../data/koreanStockMeta.js";
import { navigate } from "../lib/router.js";
import { track } from "../lib/events.js";

function axisLabel(axis) {
  return ({ MF: "거시 vs 종목", TC: "추세 vs 역발상", GV: "성장 vs 가치", SA: "집중 vs 분산" })[axis];
}

// ─────────────────────────────────────────
// 1. LANDING (13F ARCADE · PLAYER SELECT)
// ─────────────────────────────────────────
export function LandingScreen({ onStart }) {
  const data = useGuruDataset();
  const total = data.status === "ready" ? data.gurus.length : 47;
  return (
    <div className="w-full max-w-[1150px] mx-auto px-4 py-8 md:py-10 space-y-8">
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
        <div className="lg:col-span-7 space-y-5">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-md bg-arcade-ink text-white">
            <span className="font-arcade text-[11px] text-arcade-gold">PLAYER 1</span>
            <span className="text-[12px] font-bold">투자 DNA 진단 · 12문항</span>
          </div>
          <h1 className="text-[32px] md:text-[48px] leading-[1.18] font-black text-zinc-900 break-keep">
            내 투자 본능은 <span className="text-arcade-green">워런 버핏</span>일까,
            <br />
            <span className="text-arcade-sky">캐시 우드</span>일까?
          </h1>
          <p className="text-[15.5px] md:text-[17px] font-semibold text-zinc-700 leading-relaxed">
            거시·종목, 추세·역발상, 성장·가치, 집중·분산 — 4축으로 내 성향을 찾고, SEC 13F를 공시한 {total}곳 중 나와 닮은 거장이 이번 분기에 산 종목까지 바로 보여드려요.
          </p>
          <div className="flex flex-wrap items-center gap-4">
            <button onClick={onStart} className="arcade-btn h-14 px-7 bg-arcade-rose text-white text-[16px]">
              <span className="font-arcade text-[13px]">START</span> 내 투자 DNA 진단 <Icon name="arrow-right" size={18} />
            </button>
            <span className="text-[12.5px] font-bold text-zinc-600">2분 · 무료 · 이메일 불필요</span>
          </div>
        </div>
        <div className="lg:col-span-5">
          <div className="arcade-card overflow-hidden">
            <div className="flex items-center justify-between px-5 h-10 bg-[#15803D] text-white border-b-2 border-arcade-ink">
              <span className="text-[13px] font-black">결과 미리보기</span>
              <span className="font-arcade text-[12px]">FCVS</span>
            </div>
            <div className="p-5 flex items-center gap-4">
              <img src={localPortraitUrl("warren-buffett")} alt="" aria-hidden="true" width={96} height={96} className="w-24 h-24 rounded-lg object-cover object-top" style={{ border: "2px solid #18181B" }} />
              <div className="space-y-1">
                <div className="text-[20px] font-black text-zinc-900">냉철한 가치 스나이퍼</div>
                <div className="text-[13px] font-semibold text-zinc-600">롤모델 · 워런 버핏</div>
                <div className="text-[12px] font-bold text-zinc-700">4축 스탯 · 강점과 함정 · 닮은 거장의 이번 분기 픽</div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="space-y-4">
        <div className="flex items-end justify-between gap-3">
          <div>
            <div className="font-arcade text-[11px] text-zinc-500">16 INVESTOR DNA</div>
            <h2 className="text-[20px] md:text-[24px] font-black text-zinc-900">16가지 투자 DNA와 롤모델</h2>
          </div>
          <button onClick={onStart} className="arcade-btn hidden md:inline-flex h-10 px-4 bg-white text-zinc-900 text-[13px]">
            지금 진단하기 <Icon name="arrow-right" size={14} />
          </button>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {Object.entries(TYPES).map(([code, type]) => {
            const rm = ROLE_MODEL[code];
            const fam = typeFamily(code);
            return (
              <div key={code} className="arcade-card overflow-hidden !shadow-[3px_3px_0_#18181B]">
                <div className="h-2 border-b-2 border-arcade-ink" style={{ background: fam.color }} />
                <div className="p-3 flex items-center gap-2.5">
                  <img src={localPortraitUrl(rm.id)} alt="" aria-hidden="true" width={44} height={44} loading="lazy" className="w-11 h-11 rounded-md object-cover object-top shrink-0" style={{ border: "2px solid #18181B" }} />
                  <div className="min-w-0">
                    <div className="font-arcade text-[10px] text-zinc-500">{code}</div>
                    <div className="text-[12.5px] font-extrabold text-zinc-900 leading-tight">{type.name}</div>
                    <div className="text-[11px] font-semibold text-zinc-600 truncate">{rm.nameKr}</div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}

// ─────────────────────────────────────────
// 2. TEST (12문항)
// ─────────────────────────────────────────
export function TestScreen({ onComplete, onBack, invited = false }) {
  const [step, setStep] = useState(0);
  const [answers, setAnswers] = useState(Array(QUESTIONS.length).fill(null));
  const [selecting, setSelecting] = useState(null);
  const q = QUESTIONS[step];
  const done = step + (selecting ? 1 : 0);
  useEffect(() => {
    track("mbti_start", { once: true });
  }, []);

  function pick(choice) {
    if (selecting) return;
    setSelecting(choice);
    setTimeout(() => {
      const next = [...answers];
      next[step] = choice;
      setAnswers(next);
      if (step + 1 >= QUESTIONS.length) onComplete(next);
      else {
        setStep(step + 1);
        setSelecting(null);
      }
    }, 220);
  }

  function goBack() {
    if (step === 0) return onBack();
    setStep(step - 1);
    setSelecting(null);
  }

  return (
    <div className="w-full max-w-[820px] mx-auto px-4 py-8 space-y-5">
      {invited && (
        <p className="text-center text-[13.5px] font-extrabold text-zinc-900 bg-arcade-gold border-2 border-arcade-ink rounded-lg px-4 py-2.5 break-keep" data-testid="test-invited">
          다 답하면 친구와의 투자 궁합이 바로 나와요
        </p>
      )}
      <div className="flex items-center gap-3">
        <button onClick={goBack} className="arcade-btn h-10 w-10 bg-white text-zinc-900" aria-label="이전 문항">
          <Icon name="chevron-left" size={20} />
        </button>
        <div className="flex-1 flex gap-[3px] p-[3px] rounded bg-arcade-ink" role="progressbar" aria-valuenow={done} aria-valuemin={0} aria-valuemax={QUESTIONS.length}>
          {QUESTIONS.map((_, i) => (
            <span key={i} className="flex-1 h-3 rounded-[1px]" style={{ background: i < done ? "#E11D48" : "#52525B" }} />
          ))}
        </div>
        <span className="font-stat text-[14px] font-black text-zinc-900">
          {step + 1}/{QUESTIONS.length}
        </span>
      </div>

      <div className="arcade-card overflow-hidden">
        <div className="px-5 md:px-8 h-10 flex items-center justify-between bg-arcade-gold border-b-2 border-arcade-ink">
          <span className="font-arcade text-[11px] text-zinc-900">STAGE {step + 1}</span>
          <span className="text-[12.5px] font-extrabold text-zinc-900">{axisLabel(q.axis)}</span>
        </div>
        <div className="p-5 md:p-8 space-y-6">
          <h2 className="text-[20px] md:text-[26px] leading-[1.4] font-black text-zinc-900" style={{ wordBreak: "keep-all" }}>
            {q.q}
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {["a", "b"].map((ch) => {
              const opt = q[ch];
              const picked = selecting === ch;
              return (
                <button
                  key={ch}
                  onClick={() => pick(ch)}
                  disabled={!!selecting}
                  aria-pressed={picked}
                  className={`arcade-btn !flex-col !items-start !justify-start gap-3 p-5 text-left !font-normal ${picked ? "bg-[#FFE4E6]" : "bg-white"} ${selecting && !picked ? "opacity-50" : ""}`}
                >
                  <span className="flex items-center gap-2">
                    <span className="w-9 h-9 rounded-md border-2 border-arcade-ink bg-arcade-cream flex items-center justify-center text-zinc-900">
                      <Icon name={opt.icon} size={18} />
                    </span>
                    <span className="font-arcade text-[12px] text-zinc-700">{ch.toUpperCase()}</span>
                  </span>
                  <span className="text-[15px] md:text-[16px] leading-[1.5] font-bold text-zinc-900 whitespace-pre-line">{opt.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
      <p className="text-center text-[12.5px] font-semibold text-zinc-600">정답은 없어요. 직관적으로 더 끌리는 쪽을 골라주세요.</p>
    </div>
  );
}

// ─────────────────────────────────────────
// 3. RESULT (13F ARCADE 결과 리포트)
// ─────────────────────────────────────────
export function ResultScreen({ result, onContinue }) {
  const data = useGuruDataset();
  return (
    <ArcadeReport result={result} data={data}>
      <section className="arcade-card overflow-hidden">
        <div className="px-5 h-10 flex items-center gap-2 bg-arcade-ink text-white">
          <span className="font-arcade text-[11px] text-arcade-gold">BONUS STAGE</span>
          <span className="text-[13.5px] font-black">전체 리포트 열기</span>
        </div>
        <div className="p-5 flex flex-col md:flex-row md:items-center gap-4">
          <p className="flex-1 text-[14px] font-semibold text-zinc-700 leading-relaxed">
            같은 성향 거장들의 공동 매집 종목 전체, 업종 분포, 거장별 13F 포트폴리오를 한 번에 정리한 리포트를 가입 없이 바로 볼 수 있어요.
          </p>
          <button onClick={onContinue} className="arcade-btn h-12 px-6 bg-arcade-rose text-white text-[14.5px] shrink-0">
            전체 리포트 무료로 보기 <Icon name="arrow-right" size={15} />
          </button>
        </div>
      </section>
    </ArcadeReport>
  );
}

// ─────────────────────────────────────────
// 4. AUTH SCREEN
// ─────────────────────────────────────────
export function AuthScreen({ onLogin, onBack, result }) {
  const [isSignUp, setIsSignUp] = useState(true);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [infoMsg, setInfoMsg] = useState("");

  async function handleSocialLogin(provider) {
    if (!isSupabaseConfigured) {
      setErrorMsg("Supabase 설정이 완료되지 않았습니다. .env 파일을 설정해 주세요.");
      return;
    }
    setLoading(true);
    setErrorMsg("");
    setInfoMsg("");
    try {
      const { error } = await supabase.auth.signInWithOAuth({
        provider,
        options: {
          redirectTo: window.location.origin,
        }
      });
      if (error) throw error;
    } catch (err) {
      console.error(err);
      setErrorMsg(err.message || "소셜 로그인 중 오류가 발생했습니다.");
      setLoading(false);
    }
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (!email || !password) {
      setErrorMsg("이메일과 비밀번호를 모두 입력해주세요.");
      return;
    }
    if (password.length < 6) {
      setErrorMsg("비밀번호는 최소 6자리 이상이어야 합니다.");
      return;
    }

    setLoading(true);
    setErrorMsg("");
    setInfoMsg("");

    try {
      if (isSignUp) {
        if (isSupabaseConfigured) {
          const { data, error } = await supabase.auth.signUp({
            email,
            password,
            options: {
              data: {
                mbti_type: result?.code || "FCVS"
              }
            }
          });
          if (error) throw error;

          if (data?.session) {
            onLogin("email", data.user || data.session.user);
          } else {
            setInfoMsg("확인 메일을 보냈어요. 메일함에서 인증을 마친 뒤 로그인하시면 전체 리포트가 열립니다.");
          }
        } else {
          const { data } = await fallbackAuth.signUp(email, password, result?.code || "FCVS");
          onLogin("email", data.user);
        }
      } else {
        if (isSupabaseConfigured) {
          const { data, error } = await supabase.auth.signInWithPassword({ email, password });
          if (error) throw error;
          onLogin("email", data.user);
        } else {
          const { data } = await fallbackAuth.signIn(email, password);
          onLogin("email", data.user);
        }
      }
    } catch (err) {
      console.error(err);
      setErrorMsg(err.message || "인증 처리 중 오류가 발생했습니다.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="w-full max-w-[480px] mx-auto px-4 py-8 md:py-10">
      <div className="arcade-card overflow-hidden">
        <div className="arcade-bar">
          <span className="font-arcade text-[11px] text-arcade-gold">AUTHENTICATION</span>
          <button type="button" onClick={onBack} className="text-[12px] font-bold text-zinc-300 hover:text-white flex items-center gap-1">
            <Icon name="chevron-left" size={14} />
            <span>결과로 돌아가기</span>
          </button>
        </div>

        <div className="p-6 md:p-8 space-y-6">
          <div className="space-y-2">
            <h2 className="text-[22px] md:text-[26px] font-black leading-tight text-zinc-900 break-keep">
              {isSignUp ? "분석 리포트를 무료로 해제하세요" : "계정에 로그인하세요"}
            </h2>
            <p className="text-[13px] font-medium leading-relaxed text-zinc-600 break-keep">
              {isSignUp
                ? "간단한 가입만으로 대가들의 분기별 최신 13F 리포트를 무제한 평생 열람할 수 있습니다."
                : "등록된 계정을 통해 리포트를 바로 조회합니다."}
            </p>
          </div>

          {/* Social Authentication Buttons */}
          <div className="space-y-2.5">
            {/* Kakao Login Button */}
            <button
              type="button"
              onClick={() => handleSocialLogin("kakao")}
              disabled={loading}
              className="arcade-btn w-full h-12 text-[14.5px]"
              style={{ background: "#FEE500", color: "#18181B" }}
            >
              <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24" fill="currentColor">
                <path d="M12 3c-4.97 0-9 3.185-9 7.115 0 2.557 1.707 4.8 4.27 6.054-.297 1.01-1.074 3.654-1.229 4.213-.102.37.12.364.254.278.106-.068 1.685-1.12 4.981-3.323.324.041.654.062.99.062 4.97 0 9-3.185 9-7.115S16.97 3 12 3z" />
              </svg>
              <span>카카오톡으로 3초 로그인</span>
            </button>

            {/* Google Login Button */}
            <button
              type="button"
              onClick={() => handleSocialLogin("google")}
              disabled={loading}
              className="arcade-btn w-full h-12 bg-white text-zinc-900 text-[14.5px]"
            >
              <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24">
                <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z" />
                <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
              </svg>
              <span>Google 계정으로 로그인</span>
            </button>
          </div>

          {/* Separator */}
          <div className="flex items-center gap-3">
            <div className="flex-1 h-[2px] bg-arcade-ink/15" />
            <span className="text-[11px] font-extrabold text-zinc-500">또는 이메일로 계속하기</span>
            <div className="flex-1 h-[2px] bg-arcade-ink/15" />
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-[11px] font-extrabold text-zinc-600 mb-1.5 uppercase">이메일 주소</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="investor@domain.com"
                className="w-full h-11 px-4 rounded-lg border-2 border-arcade-ink bg-arcade-cream text-zinc-900 outline-none text-[14px] font-medium transition focus:bg-white"
              />
            </div>

            <div>
              <label className="block text-[11px] font-extrabold text-zinc-600 mb-1.5 uppercase">비밀번호 (6자 이상)</label>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••"
                className="w-full h-11 px-4 rounded-lg border-2 border-arcade-ink bg-arcade-cream text-zinc-900 outline-none text-[14px] font-medium transition focus:bg-white"
              />
            </div>

            {errorMsg && (
              <div className="text-[12px] font-bold text-rose-700 bg-arcade-rose-soft border-2 border-arcade-rose p-3.5 rounded-lg flex items-center gap-2">
                <Icon name="alert-triangle" size={14} />
                <span>{errorMsg}</span>
              </div>
            )}

            {infoMsg && (
              <div role="status" className="text-[12.5px] font-bold text-emerald-700 bg-arcade-green-soft border-2 border-arcade-green p-3.5 rounded-lg flex items-center gap-2">
                <Icon name="mail" size={14} />
                <span>{infoMsg}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="arcade-btn w-full h-[50px] bg-arcade-rose text-white text-[15px]"
            >
              {loading ? (
                <div className="w-5 h-5 rounded-full border-2 border-white/20 border-t-white animate-spin" />
              ) : (
                <span>{isSignUp ? "무료 회원가입하고 리포트 보기" : "로그인하고 리포트 보기"}</span>
              )}
            </button>
          </form>

          <div className="text-center pt-1">
            <button
              type="button"
              onClick={() => { setIsSignUp(!isSignUp); setErrorMsg(""); setInfoMsg(""); }}
              className="text-[13px] font-extrabold text-zinc-900 underline"
            >
              {isSignUp ? "이미 계정이 있으신가요? 로그인하기" : "처음이신가요? 무료 회원가입하기"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

// ─────────────────────────────────────────
// 5. RESPONSIVE UNLOCKED REPORT SCREEN
// ─────────────────────────────────────────
export function ReportScreen({ result, onRestart }) {
  const data = useGuruDataset();
  const editorial = GROUP_CONSENSUS[result.code] || GROUP_CONSENSUS.FCVS;
  const groupIds = useMemo(() => (data.status === "ready" ? similarGurus(data, result.code, 12).map((s) => s.guru.id) : []), [data, result.code]);
  const groupStats = useMemo(
    () => (data.status === "ready" ? guruPortfolioStats(groupIds.flatMap((id) => data.holdingsByGuru[id] || [])) : null),
    [data, groupIds],
  );
  const mindDotUrl = import.meta.env.VITE_MIND_DOT_URL || "https://mind-dot.vercel.app";
  if (data.status !== "ready") return <LoadingBlock />;

  return (
    <ArcadeReport result={result} data={data} onRestart={onRestart}>
      <DataStatusBanner data={data} />
      {editorial.keyThesis && (
        <section className="arcade-card p-5 space-y-1">
          <div className="font-arcade text-[11px] text-zinc-500">INVESTMENT THESIS</div>
          <p className="text-[15px] font-bold text-zinc-900 leading-relaxed">"{editorial.keyThesis}"</p>
        </section>
      )}
      {groupStats && groupStats.sectorMix.length > 0 && (
        <section className="arcade-card p-5 space-y-3">
          <h3 className="text-[16px] font-black text-zinc-900">닮은 거장들의 업종 분포</h3>
          <div className="h-4 rounded overflow-hidden flex border-2 border-arcade-ink">
            {groupStats.sectorMix.map((sec) => (
              <div key={sec.name} style={{ width: `${sec.value}%`, background: sectorColor(sec.name) }} title={`${sec.name}: ${sec.value}%`} />
            ))}
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {groupStats.sectorMix.map((sec) => (
              <div key={sec.name} className="flex items-center gap-2 text-[12.5px] min-w-0">
                <span className="w-2.5 h-2.5 shrink-0 border border-arcade-ink" style={{ background: sectorColor(sec.name) }} />
                <span className="block min-w-0 text-zinc-700 truncate">{sec.name}</span>
                <span className="ml-auto font-stat font-bold text-zinc-900 shrink-0">{sec.value}%</span>
              </div>
            ))}
          </div>
        </section>
      )}
      <section className="arcade-card p-5 flex flex-col md:flex-row md:items-center gap-4">
        <div className="flex-1 space-y-1">
          <div className="font-arcade text-[11px] text-zinc-500">MIND-DOT</div>
          <h3 className="text-[17px] font-black text-zinc-900">매 분기 거장 포트폴리오 변화를 알림으로 받아보세요</h3>
        </div>
        <a href={mindDotUrl} target="_blank" rel="noopener noreferrer" className="arcade-btn h-11 px-5 bg-white text-zinc-900 text-[13.5px] shrink-0">
          마인드닷에서 알림 설정 <Icon name="external-link" size={14} />
        </a>
      </section>
    </ArcadeReport>
  );
}

// ─────────────────────────────────────────
// 7. ABOUT SCREEN (서비스 소개)
// ─────────────────────────────────────────
export function AboutScreen({ onStart }) {
  const pillars = [
    { code: "PILLAR 01", icon: "target", title: "1. 투자 DNA 진단", body: "학술적 팩터 모형과 행동경제학 기반의 12개 질문을 통하여 매크로/기업 펀더멘털, 역발상/추세 선호 등 나의 투자 DNA 유형을 정밀 진단합니다." },
    { code: "PILLAR 02", icon: "bar-chart", title: "2. 집단 매집 감지", body: "나와 동일한 성향을 가진 수십 명의 글로벌 거장들의 포트폴리오를 실시간 결합(Consensus Overlap)하여, 대가들이 침묵 속에 모으고 있는 종목을 감지합니다." },
    { code: "PILLAR 03", icon: "dna", title: "3. 13F 정밀 분석", body: "워런 버핏, 캐시 우드 등 대가들의 SEC 13F 공시 데이터를 실시간 쿼리하여 그들이 늘리고 있는 추가매수 비중과 전량 청산 내역을 투명하게 공개합니다." },
  ];

  return (
    <div className="w-full max-w-[1150px] mx-auto px-4 py-8 md:py-10 space-y-6 animate-slide-in-right">
      {/* Hero section */}
      <div className="text-center space-y-3 max-w-[720px] mx-auto">
        <span className="inline-block px-3 py-1 rounded-md font-arcade text-[11px] bg-arcade-ink text-arcade-gold uppercase">
          OUR MISSION &amp; PHILOSOPHY
        </span>
        <h1 className="text-[28px] md:text-[40px] font-black tracking-tight text-zinc-900 leading-tight break-keep">
          이성적 투자자들을 위한<br className="sm:hidden" /> <span className="text-arcade-rose">데이터 베이스캠프</span>
        </h1>
        <p className="text-[15px] md:text-[16px] font-medium text-zinc-600 max-w-[620px] mx-auto leading-relaxed break-keep">
          13F ARCADE (GURU DNA)는 급등주 리딩방과 같이 시장의 일시적 광기에 휩쓸리는 투자가 아닌, 대가들의 공시 데이터를 분석하고 대중의 흐름을 역추적하는 투자 지성들의 정거장입니다.
        </p>
      </div>

      {/* 3 Core pillars */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5 pt-2">
        {pillars.map((p) => (
          <div key={p.code} className="arcade-card overflow-hidden">
            <div className="arcade-subbar">
              <span className="font-arcade text-[11px] text-zinc-600">{p.code}</span>
              <span className="w-7 h-7 rounded-md bg-arcade-ink text-arcade-gold flex items-center justify-center">
                <Icon name={p.icon} size={14} />
              </span>
            </div>
            <div className="p-5 space-y-2">
              <h3 className="text-[15.5px] font-black text-zinc-900 break-keep">{p.title}</h3>
              <p className="text-[13px] font-medium text-zinc-600 leading-relaxed break-keep">{p.body}</p>
            </div>
          </div>
        ))}
      </div>

      {/* Quote Banner */}
      <div className="arcade-card overflow-hidden">
        <div className="arcade-bar">
          <span className="font-arcade text-[11px] text-arcade-gold">RESEARCH NOTE</span>
          <span className="font-arcade text-[10px] text-zinc-400">SEC 13F DATA</span>
        </div>
        <div className="p-6 md:p-8 bg-arcade-cream text-center space-y-3">
          <p className="text-[15.5px] font-bold text-zinc-800 leading-relaxed max-w-[680px] mx-auto break-keep">
            "투자는 똑똑한 사람보다는 감정을 잘 통제하는 사람이 이기는 게임이다. 시장의 변동성에 흔들리지 않는 대가들의 발자취가 가장 확실한 나침반입니다."
          </p>
          <div className="text-[12px] font-bold text-zinc-600">— <span className="font-arcade text-[11px] tracking-wider">13F ARCADE</span> 리서치 센터</div>
        </div>
      </div>

      <div className="text-center pt-2">
        <button
          type="button"
          onClick={onStart}
          className="arcade-btn h-[50px] px-8 bg-arcade-rose text-white text-[15px]"
        >
          지금 무료로 투자 DNA 진단하기 <Icon name="arrow-right" size={16} />
        </button>
      </div>
    </div>
  );
}

// ─────────────────────────────────────────
// 8. 16 INVESTMENT STYLES SCREEN (16가지 투자성향)
// ─────────────────────────────────────────
export function StylesScreen() {
  const data = useGuruDataset();
  const sourceList = data.status === "ready" ? data.gurus : [];

  return (
    <div className="w-full max-w-[1150px] mx-auto px-4 py-8 md:py-10 space-y-6 animate-slide-in-right">
      <div className="space-y-2 text-center max-w-[700px] mx-auto">
        <span className="inline-block font-arcade text-[11px] bg-arcade-ink text-arcade-gold px-3 py-1 rounded-md uppercase">INVESTMENT TYPES DIRECTORY</span>
        <h1 className="text-[28px] md:text-[36px] font-black text-zinc-900 leading-tight break-keep">
          16가지 <span className="text-arcade-rose">글로벌 투자 DNA</span>
        </h1>
        <p className="text-[13.5px] font-medium text-zinc-600 leading-relaxed break-keep">
          매크로/기업가치, 추세추종/역발상, 성장/가치, 집중/분산의 4대 핵심 축을 바탕으로 도출된 16가지 투자 스타일을 소개합니다.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {Object.entries(TYPES).map(([code, style]) => {
          const gurus = sourceList.filter((g) => g.mbtiType === code);
          const fam = typeFamily(code);
          return (
            <div key={code} className="arcade-card overflow-hidden flex flex-col justify-between">
              <div>
                <div className="h-2 border-b-2 border-arcade-ink" style={{ background: fam.color }} />
                <div className="arcade-bar px-4 py-2">
                  <span className="text-lg leading-none">{style.emoji}</span>
                  <span className="font-arcade text-[11px] text-arcade-gold">{code}</span>
                </div>
                <div className="p-4 space-y-1.5">
                  <h3 className="text-[15.5px] font-black text-zinc-900 break-keep">{style.name}</h3>
                  <p className="text-[11.5px] font-bold text-zinc-700 line-clamp-1 break-keep">"{style.tagline}"</p>
                  <p className="text-[12px] font-medium text-zinc-600 leading-relaxed line-clamp-3 break-keep">
                    {style.desc}
                  </p>
                </div>
              </div>

              <div className="px-4 py-3 border-t-2 border-arcade-ink bg-arcade-cream space-y-1">
                <span className="text-[10.5px] font-extrabold text-zinc-500 tracking-wide block">소속 대표 거장</span>
                {gurus.length > 0 ? (
                  <button type="button" onClick={() => navigate("gurus", [], { mbti: code })} className="text-left text-[12px] font-extrabold text-zinc-800 hover:text-zinc-900 hover:underline">
                    {gurus.slice(0, 6).map((g) => g.nameKr).join(", ")}{gurus.length > 6 ? ` 외 ${gurus.length - 6}명` : ""} →
                  </button>
                ) : (
                  <span className="text-[12px] font-bold text-zinc-500">{data.status === "ready" ? "해당 유형 구루 없음" : "불러오는 중…"}</span>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ─────────────────────────────────────────
// 9. 13F 활동 피드 (구루별 이번 분기 매수·매도 전체 목록)
// ─────────────────────────────────────────
export function Live13fScreen() {
  const data = useGuruDataset();
  const [search, setSearch] = useState("");
  const deferredSearch = useDeferredValue(search);
  const [filterAction, setFilterAction] = useState("buy");

  const rows = useMemo(() => {
    if (data.status !== "ready") return [];
    const q = deferredSearch.trim().toLowerCase();
    return data.holdings
      .filter((h) => {
        if (data.gurusById[h.guruId]?.isStale) return false; // 지난 분기 자료에 멈춘 구루의 매매는 이번 분기 내역이 아니다
        const isBuy = h.kind === "new" || h.kind === "add";
        const isSell = h.kind === "reduce" || h.kind === "sell";
        if (filterAction === "buy" && !isBuy) return false;
        if (filterAction === "sell" && !isSell) return false;
        if (filterAction === "all" && !isBuy && !isSell) return false;
        if (!q) return true;
        const g = data.gurusById[h.guruId];
        const meta = getStockMeta(h.ticker);
        return [h.ticker, h.companyName, meta?.nameKr, g?.nameKr, g?.nameEn].some((x) => String(x || "").toLowerCase().includes(q));
      })
      .sort((a, b) => {
        const rank = { new: 0, sell: 1, add: 2, reduce: 3 };
        return (rank[a.kind] ?? 9) - (rank[b.kind] ?? 9) || b.weight - a.weight;
      });
  }, [data, deferredSearch, filterAction]);

  if (data.status !== "ready") return <LoadingBlock />;

  return (
    <div className="w-full max-w-[1150px] mx-auto px-4 py-8 md:py-10 space-y-6">
      <div className="space-y-2 pb-4 border-b-2 border-arcade-ink">
        <span className="inline-block font-arcade text-[11px] bg-arcade-ink text-arcade-gold px-2.5 py-0.5 rounded uppercase">13F ACTIVITY FEED</span>
        <h1 className="text-[26px] md:text-[32px] font-black text-zinc-900 leading-tight break-keep">
          월가 거장들의 <span className="text-arcade-rose">{quarterLabelKr(data.quarter)} 13F 매매 내역</span>
        </h1>
        <p className="text-[13.5px] font-semibold text-zinc-600 break-keep">많이 찾는 거장부터 이번 분기에 늘리고 줄인 종목을 모았습니다. 그 아래에서 전체 매매를 거장·종목 이름으로 찾을 수 있습니다.</p>
      </div>
      <DataStatusBanner data={data} />
      <GuruMoves data={data} />

      <div className="arcade-card p-4 flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between">
        <div className="relative w-full md:w-[340px]">
          <Icon name="search" size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-500" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="구루, 티커, 종목명 (한글 가능)" className="w-full h-10 pl-9 pr-4 rounded-lg border-2 border-arcade-ink bg-arcade-cream text-zinc-900 outline-none text-[13.5px] font-medium focus:bg-white" />
        </div>
        <div className="flex gap-2">
          {[["buy", "매수/추가"], ["sell", "축소/매도"], ["all", "전체 변동"]].map(([k, label]) => (
            <button key={k} type="button" onClick={() => setFilterAction(k)} aria-pressed={filterAction === k} className={`arcade-btn flex-1 md:flex-none h-10 px-4 text-[12.5px] ${filterAction === k ? "bg-arcade-ink text-arcade-gold" : "bg-white text-zinc-800"}`}>
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="arcade-card overflow-hidden">
        <div className="arcade-subbar">
          <span className="font-arcade text-[11px] text-zinc-700">QUARTERLY MOVES</span>
          <span className="font-stat text-[12px] font-black text-zinc-900">{rows.length.toLocaleString()}건</span>
        </div>
        {rows.slice(0, 300).map((h) => {
          const g = data.gurusById[h.guruId] || { nameKr: h.guruId };
          const meta = getStockMeta(h.ticker);
          return (
            <div key={`${h.guruId}-${h.ticker}-${h.positionType}`} className="flex items-center gap-3 px-4 md:px-5 py-3 border-b border-zinc-200 last:border-0 hover:bg-arcade-cream transition-colors">
              <button type="button" onClick={() => navigate("guru", [h.guruId])} className="w-[30%] md:w-[26%] min-w-0 text-left">
                <div className="text-[13px] font-extrabold text-zinc-900 truncate hover:underline">{g.nameKr}</div>
                <div className="text-[11px] font-medium text-zinc-500 truncate">{g.firmName}</div>
              </button>
              <button type="button" onClick={() => navigate("stock", [h.ticker])} className="flex items-center gap-2 flex-1 min-w-0 text-left">
                <span className="font-stat font-black text-[12px] px-2 py-0.5 rounded bg-arcade-ink text-arcade-gold shrink-0">{h.ticker}</span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[13px] font-bold text-zinc-800 truncate">{meta?.nameKr || h.companyName}</span>
                  {(h.positionType || "STOCK") !== "STOCK" && <PositionTypeBadge type={h.positionType} />}
                </span>
              </button>
              <ActivityBadge kind={h.kind} pct={h.pct} />
              <span className="hidden sm:block w-[64px] text-right font-stat text-[13px] font-black text-zinc-900">{h.weight.toFixed(2)}%</span>
            </div>
          );
        })}
        {rows.length > 300 && <div className="px-5 py-3 text-center text-[12px] font-bold text-zinc-500 bg-arcade-cream border-t border-zinc-200">상위 300건만 표시합니다. 검색으로 범위를 좁혀 주세요.</div>}
        {rows.length === 0 && <div className="py-12 text-center text-zinc-500 text-[13px] font-bold">일치하는 매매 내역이 없습니다.</div>}
      </div>
    </div>
  );
}
