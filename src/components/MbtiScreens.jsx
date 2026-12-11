import React, { useState, useEffect, useRef, useMemo } from "react";
import { QUESTIONS, TYPES } from "../data/mbtiData";
import { GROUP_CONSENSUS } from "../data/groupConsensus";
import { supabase, isSupabaseConfigured, fallbackAuth } from "../utils/supabase";
import { Icon, GuruAvatar, ActivityBadge, SectorBadge, MbtiBadge, TickerBox, PositionTypeBadge } from "./ui.jsx";
import { MbtiGuruPicks, LoadingBlock, DataStatusBanner } from "./DataromaViews.jsx";
import { useGuruDataset } from "../lib/dataSource.js";
import { topPicksForGurus, quarterLabelKr, guruPortfolioStats } from "../lib/consensus.js";
import { getStockMeta, sectorColor } from "../data/koreanStockMeta.js";
import { navigate } from "../lib/router.js";

function axisLabel(axis) {
  return ({ MF: "거시 vs 기업분석", TC: "추세 vs 역발상", GV: "성장 vs 가치", SA: "집중 vs 분산" })[axis];
}

// ─────────────────────────────────────────
// 1. RESPONSIVE LANDING SCREEN
// ─────────────────────────────────────────
export function LandingScreen({ onStart, theme }) {
  const [mounted, setMounted] = useState(false);
  const data = useGuruDataset();
  const totalGuruCount = data.status === "ready" ? data.gurus.length : "80+";

  useEffect(() => {
    setMounted(true);
  }, []);

  return (
    <div className="w-full max-w-[1100px] mx-auto px-4 py-8 md:py-16">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
        {/* Left Column - Headline & CTA */}
        <div className="lg:col-span-7 text-left space-y-6">
          <div className={`inline-flex items-center gap-2 transition-all duration-700 ${mounted ? "opacity-100 translate-y-0" : "opacity-0 -translate-y-2"}`}>
            <span className="px-3.5 py-1.5 rounded-full text-[12.5px] font-bold" style={{ background: theme.accentSoft, color: theme.accent }}>
              13F 공시 실시간 분석 연동
            </span>
          </div>

          <h1 className={`text-[32px] md:text-[50px] leading-[1.2] font-extrabold tracking-[-0.03em] transition-all duration-700 delay-100 ${mounted ? "opacity-100 translate-y-0" : "opacity-0 translate-y-3"}`} style={{ color: theme.textStrong }}>
            내 투자 본능은 <span style={{ color: theme.accent }}>워렌 버핏</span>일까,<br />
            아니면 <span style={{ color: theme.accent2 }}>캐시 우드</span>일까?
          </h1>

          <p className={`text-[15.5px] md:text-[18px] leading-relaxed transition-all duration-700 delay-200 ${mounted ? "opacity-100 translate-y-0" : "opacity-0 translate-y-3"}`} style={{ color: theme.textMute }}>
            12가지 투자 심리 기획 질문을 통해 나의 투자 DNA 유형을 찾고,<br className="hidden md:block" />
            나와 매칭되는 글로벌 대가 집단의 실제 포트폴리오(13F)를 실시간 분석해 보세요.
          </p>

          <div className={`pt-4 space-y-3 transition-all duration-700 delay-300 ${mounted ? "opacity-100 translate-y-0" : "opacity-0 translate-y-3"}`}>
            <button
              onClick={onStart}
              className="h-[56px] px-8 rounded-2xl text-[16px] font-extrabold text-white transition-all hover:scale-[1.01] hover:shadow-lg active:scale-[0.99] flex items-center justify-center gap-3 shadow-md"
              style={{ background: theme.accent }}
            >
              <span>나의 투자 본능 진단 시작</span>
              <Icon name="arrow-right" size={18} />
            </button>
            {/* Trust micro-copy */}
            <div className="flex items-center gap-3 text-[12px] font-semibold" style={{ color: theme.textMute }}>
              <span className="flex items-center gap-1"><Icon name="clock" size={12} /> 2분 소요</span>
              <span className="w-1 h-1 rounded-full bg-slate-300"></span>
              <span className="flex items-center gap-1"><Icon name="lock" size={12} /> 이메일 불필요</span>
              <span className="w-1 h-1 rounded-full bg-slate-300"></span>
              <span className="flex items-center gap-1"><Icon name="zap" size={12} /> 무료</span>
            </div>
          </div>
        </div>

        {/* Right Column - Visual Mockup Card Stack */}
        <div className={`lg:col-span-5 relative transition-all duration-1000 delay-300 ${mounted ? "opacity-100 translate-y-0 scale-100" : "opacity-0 translate-y-4 scale-95"}`}>
          <div className="rounded-[32px] p-6 md:p-8 shadow-2xl relative overflow-hidden border border-slate-100" style={{ background: theme.surface }}>
            <div className="absolute -top-12 -right-12 w-44 h-44 rounded-full opacity-40" style={{ background: `radial-gradient(closest-side, ${theme.accentSoft}, transparent)` }}></div>
            
            <div className="relative space-y-6">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold tracking-wider" style={{ color: theme.textMute }}>INVESTOR PROFILE</span>
                <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-lg" style={{ background: theme.bg2, color: theme.textMute }}>FCVS</span>
              </div>
              
              <div>
                <h3 className="text-[24px] font-extrabold" style={{ color: theme.textStrong }}>냉철한 가치 스나이퍼</h3>
                <p className="text-[13px] mt-1" style={{ color: theme.textMute }}>Warren Buffett · 가치투자형 집중 헌터</p>
              </div>

              {/* Traits visual block */}
              <div className="space-y-2">
                {[
                  { label: "기업분석 지향", value: 85 },
                  { label: "역발상 매수성향", value: 72 },
                  { label: "안전마진 가치지향", value: 90 },
                  { label: "소수종목 집중투자", value: 80 }
                ].map((t) => (
                  <div key={t.label} className="space-y-1">
                    <div className="flex justify-between text-[11px] font-bold" style={{ color: theme.textStrong }}>
                      <span>{t.label}</span>
                      <span>{t.value}%</span>
                    </div>
                    <div className="h-1.5 rounded-full bg-slate-100 overflow-hidden">
                      <div className="h-full rounded-full" style={{ width: `${t.value}%`, background: theme.accent }}></div>
                    </div>
                  </div>
                ))}
              </div>

              {/* 13F Matching Item preview */}
              <div className="rounded-2xl p-4 flex items-center justify-between border border-slate-100" style={{ background: theme.bg }}>
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl flex items-center justify-center font-bold text-[14px]" style={{ background: theme.accentSoft, color: theme.accent }}>
                    GOOGL
                  </div>
                  <div>
                    <div className="text-[13px] font-bold" style={{ color: theme.textStrong }}>Alphabet Inc.</div>
                    <div className="text-[11px]" style={{ color: theme.textMute }}>워렌 버핏 신규 +204% 대량 매집</div>
                  </div>
                </div>
                <span className="text-[11px] font-bold text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded">NEW</span>
              </div>
            </div>
          </div>

          {/* Floating badge elements */}
          <div className="absolute -left-6 top-16 bg-white shadow-xl rounded-2xl p-3 flex items-center gap-2 rotate-[-6deg] border border-slate-100">
            <span className="text-xl">📈</span>
            <div>
              <div className="text-[11.5px] font-extrabold" style={{ color: theme.textStrong }}>+34.2%</div>
              <div className="text-[9.5px] text-slate-400">집단 연평균 성과</div>
            </div>
          </div>

          <div className="absolute -right-4 bottom-12 bg-white shadow-xl rounded-2xl p-3 flex items-center gap-2 rotate-[4deg] border border-slate-100">
            <span className="text-xl">🧬</span>
            <div>
              <div className="text-[11.5px] font-extrabold" style={{ color: theme.textStrong }}>16가지 성향 매칭</div>
              <div className="text-[9.5px] text-slate-400">인문학적 설계 기반</div>
            </div>
          </div>
        </div>
      </div>

      {/* Feature Bullets Grid */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5 mt-16 md:mt-24">
        {[
          { icon: "🧬", title: "16가지 투자 스타일 분류", desc: "매크로/기업분석, 추세/역발상, 성장/가치, 집중/분산의 4축 성향 진단" },
          { icon: "👑", title: `${totalGuruCount}인 글로벌 투자 거장 매칭`, desc: `버핏, 레이 달리오, 캐시 우드 등 월가의 전설적인 ${totalGuruCount}명 매니저와 직접 비교` },
          { icon: "📊", title: "2단계 정밀 분석 리포트 제공", desc: "성향이 일치하는 집단의 공통 종목(Consensus)부터 개별 13F 상세 드릴다운까지" }
        ].map((f) => (
          <div key={f.title} className="p-6 rounded-3xl border border-slate-100 shadow-sm" style={{ background: theme.surface }}>
            <div className="w-12 h-12 rounded-2xl flex items-center justify-center text-2xl mb-4" style={{ background: theme.bg }}>{f.icon}</div>
            <h4 className="text-[15.5px] font-bold mb-1.5" style={{ color: theme.textStrong }}>{f.title}</h4>
            <p className="text-[13px] leading-relaxed" style={{ color: theme.textMute }}>{f.desc}</p>
          </div>
        ))}
      </div>

      {/* DNA Types Preview Strip */}
      <div className="mt-16 md:mt-24 space-y-5">
        <div className="flex items-center justify-between">
          <div>
            <span className="text-[11px] font-extrabold tracking-widest uppercase" style={{ color: theme.accent }}>16 INVESTOR DNA TYPES</span>
            <h3 className="text-[18px] md:text-[22px] font-extrabold mt-1" style={{ color: theme.textStrong }}>나는 어떤 투자 거장과 닮았을까?</h3>
          </div>
          <button onClick={onStart} className="hidden md:flex items-center gap-1.5 text-[13px] font-extrabold px-4 py-2 rounded-xl" style={{ background: theme.accentSoft, color: theme.accent }}>
            지금 진단하기 <Icon name="arrow-right" size={13} />
          </button>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {Object.entries(TYPES).map(([code, type]) => (
            <div key={code} className="p-4 rounded-2xl border border-slate-100 bg-white hover:border-indigo-200 hover:shadow-sm transition-all cursor-default">
              <div className="flex items-center gap-2.5 mb-2">
                <span className="text-2xl">{type.emoji}</span>
                <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-lg" style={{ background: theme.accentSoft, color: theme.accent }}>{code}</span>
              </div>
              <div className="text-[12.5px] font-bold leading-tight mb-1" style={{ color: theme.textStrong }}>{type.name}</div>
              <div className="text-[11px]" style={{ color: theme.textMute }}>{type.guruKr}</div>
            </div>
          ))}
        </div>
        <div className="flex justify-center pt-2">
          <button onClick={onStart} className="flex items-center gap-2 h-[48px] px-7 rounded-2xl text-[15px] font-extrabold text-white shadow-md hover:scale-[1.01] transition-all" style={{ background: theme.accent }}>
            내 유형 찾기 <Icon name="arrow-right" size={16} />
          </button>
        </div>
      </div>
    </div>
  );
}

// ─────────────────────────────────────────
// 2. RESPONSIVE TEST SCREEN
// ─────────────────────────────────────────
export function TestScreen({ onComplete, onBack, theme }) {
  const [step, setStep] = useState(0);
  const [answers, setAnswers] = useState(Array(QUESTIONS.length).fill(null));
  const [selecting, setSelecting] = useState(null);

  const q = QUESTIONS[step];
  const progress = ((step + (selecting ? 1 : 0)) / QUESTIONS.length) * 100;

  function pick(choice) {
    if (selecting) return;
    setSelecting(choice);
    
    setTimeout(() => {
      const next = [...answers];
      next[step] = choice;
      setAnswers(next);
      
      if (step + 1 >= QUESTIONS.length) {
        onComplete(next);
      } else {
        setStep(step + 1);
        setSelecting(null);
      }
    }, 250);
  }

  function goBack() {
    if (step === 0) {
      onBack();
      return;
    }
    setStep(step - 1);
    setSelecting(null);
  }

  return (
    <div className="w-full max-w-[800px] mx-auto px-4 py-8 flex flex-col space-y-6">
      {/* Test Header & Progress */}
      <div className="flex items-center gap-4">
        <button onClick={goBack} className="w-10 h-10 flex items-center justify-center rounded-full hover:bg-slate-200/50" style={{ color: theme.textStrong }}>
          <Icon name="chevron-left" size={24} />
        </button>
        
        <div className="flex-1 h-[7px] rounded-full overflow-hidden" style={{ background: theme.bg2 }}>
          <div className="h-full rounded-full transition-all duration-300 ease-out"
            style={{ width: `${progress}%`, background: theme.accent }}></div>
        </div>
        
        <span className="text-[14px] font-bold tabular-nums" style={{ color: theme.textStrong }}>
          {step + 1}<span style={{ color: theme.textMute }}>/{QUESTIONS.length}</span>
        </span>
      </div>

      {/* Question Card */}
      <div className="rounded-3xl p-6 md:p-10 border border-slate-100 shadow-xl space-y-8" style={{ background: theme.surface }}>
        <div className="text-center md:text-left space-y-2">
          <span className="text-[12px] font-extrabold tracking-wider uppercase" style={{ color: theme.accent }}>
            Q{step + 1} · {axisLabel(q.axis)}
          </span>
          <h2 className="text-[20px] md:text-[28px] leading-[1.35] font-extrabold tracking-[-0.015em]" style={{ color: theme.textStrong, wordBreak: "keep-all" }}>
            {q.q}
          </h2>
        </div>

        {/* Options Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {["a", "b"].map((ch) => {
            const opt = q[ch];
            const isPicked = selecting === ch;
            const isDimmed = selecting && selecting !== ch;

            return (
              <button 
                key={ch} 
                onClick={() => pick(ch)} 
                disabled={!!selecting}
                className="w-full text-left rounded-2xl p-5 md:p-6 transition-all duration-200 flex flex-col gap-4 border-2 outline-none group hover:scale-[1.01]"
                style={{
                  background: isPicked ? theme.accentSoft : theme.surface,
                  borderColor: isPicked ? theme.accent : "rgba(226, 232, 240, 0.6)",
                  opacity: isDimmed ? 0.45 : 1,
                  boxShadow: isPicked ? `0 8px 24px -6px ${theme.accent}33` : "none",
                }}
              >
                <div className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0" 
                  style={{ 
                    background: isPicked ? "#fff" : theme.bg, 
                    color: isPicked ? theme.accent : theme.textStrong 
                  }}
                >
                  <Icon name={opt.icon} size={20} />
                </div>
                
                <div className="space-y-1.5">
                  <div className="text-[10px] font-extrabold tracking-widest uppercase" style={{ color: isPicked ? theme.accent : theme.textMute }}>
                    선택지 {ch.toUpperCase()}
                  </div>
                  <div className="text-[14.5px] md:text-[16px] leading-[1.5] font-bold whitespace-pre-line" style={{ color: theme.textStrong }}>
                    {opt.label}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>
      
      <p className="text-center text-[12.5px]" style={{ color: theme.textMute }}>
        스스로의 주관에 비추어 직관적으로 이끌리는 한 쪽을 골라주세요.
      </p>
    </div>
  );
}

// ─────────────────────────────────────────
// 3. RESPONSIVE RESULT SCREEN
// ─────────────────────────────────────────
export function ResultScreen({ result, onContinue, theme }) {
  const [revealed, setRevealed] = useState(false);
  const [copied, setCopied] = useState(false);
  const [saving, setSaving] = useState(false);
  const shareCardRef = useRef(null);
  useEffect(() => { setRevealed(true); }, []);

  const consensus = GROUP_CONSENSUS[result.code] || GROUP_CONSENSUS.FCVS;
  const data = useGuruDataset();
  const groupGurus = data.status === "ready" ? data.gurus.filter((g) => g.mbtiType === result.code) : [];
  const topPick = data.status === "ready"
    ? topPicksForGurus(data.holdings, groupGurus.map((g) => g.id), 1).items[0]
    : null;
  const scores = result.scores || {};
  const sc = (k) => scores[k] ?? 0;

  function copyText(t) {
    navigator.clipboard?.writeText(t).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    });
  }

  async function handleShare() {
    const text = `나는 ${result.name} (${result.code})\n롤모델: ${result.guruKr || '워렌 버핏'}\n\n"${result.tagline}"\n\n▶ GURU DNA로 내 투자 성향 진단하기`;
    const url = window.location.origin;
    if (navigator.share) {
      try {
        await navigator.share({ title: `GURU DNA · ${result.name}`, text, url });
      } catch (e) {
        if (e.name !== 'AbortError') copyText(text + '\n' + url);
      }
    } else {
      copyText(text + '\n' + url);
    }
  }

  async function handleSaveImage() {
    if (!shareCardRef.current || saving) return;
    setSaving(true);
    try {
      const html2canvas = (await import("html2canvas")).default;
      const canvas = await html2canvas(shareCardRef.current, {
        scale: 2,
        useCORS: true,
        backgroundColor: null,
        logging: false,
      });
      const link = document.createElement("a");
      link.download = `guru-dna-${result.code}.png`;
      link.href = canvas.toDataURL("image/png");
      link.click();
    } catch (e) {
      console.error("Image save failed:", e);
    }
    setSaving(false);
  }

  return (
    <div className="w-full max-w-[1100px] mx-auto px-4 py-8 space-y-8">
      {/* Top title info */}
      <div className="text-center space-y-3">
        <span className="text-[11px] font-extrabold tracking-widest uppercase" style={{ color: theme.accent }}>
          YOUR INVESTOR DNA TYPE · {result.code}
        </span>
        <h1 className="text-[32px] md:text-[46px] font-extrabold tracking-[-0.03em]" style={{ color: theme.textStrong }}>
          당신은 <span style={{ color: theme.accent }}>{result.name}</span>
        </h1>
        <p className="text-[15.5px] md:text-[18px] font-semibold" style={{ color: theme.textMute }}>
          {result.tagline}
        </p>

        {/* Share button */}
        <div className="flex items-center justify-center gap-2.5 pt-1 flex-wrap">
          <button
            onClick={handleShare}
            className="flex items-center gap-2 px-5 py-2.5 rounded-full text-[13px] font-extrabold border-2 transition-all active:scale-[0.97]"
            style={copied
              ? { background: "#10B981", color: "#fff", borderColor: "#10B981" }
              : { background: theme.accentSoft, color: theme.accent, borderColor: theme.accent + "40" }
            }
          >
            <Icon name={copied ? "check" : "share-2"} size={14} />
            <span>{copied ? "클립보드에 복사됨!" : "결과 공유하기"}</span>
          </button>
          <button
            onClick={handleSaveImage}
            disabled={saving}
            className="flex items-center gap-2 px-5 py-2.5 rounded-full text-[13px] font-extrabold border-2 transition-all active:scale-[0.97] disabled:opacity-60"
            style={{ background: theme.accentSoft, color: theme.accent, borderColor: theme.accent + "40" }}
          >
            <Icon name="download" size={14} />
            <span>{saving ? "저장 중..." : "이미지 저장"}</span>
          </button>
        </div>
      </div>

      {/* Shareable visual card (screenshot-friendly) */}
      <div
        ref={shareCardRef}
        className="rounded-[28px] p-6 md:p-8 relative overflow-hidden border border-indigo-100 shadow-lg"
        style={{ background: `linear-gradient(135deg, ${theme.accent} 0%, ${theme.accent2} 100%)` }}
      >
        {/* Background decoration */}
        <div className="absolute -top-10 -right-10 w-40 h-40 rounded-full bg-white/5 pointer-events-none" />
        <div className="absolute -bottom-14 -left-8 w-52 h-52 rounded-full bg-white/5 pointer-events-none" />

        <div className="relative flex flex-col md:flex-row md:items-center gap-5">
          {/* Left: GURU DNA branding + type */}
          <div className="flex-1 space-y-2">
            <div className="flex items-center gap-2">
              <span className="text-[9px] font-black tracking-[0.2em] text-white/50 uppercase">GURU DNA LAB</span>
              <span className="text-[9px] font-black px-2 py-0.5 rounded-full bg-white/15 text-white/80 tracking-wider uppercase">
                {result.code}
              </span>
            </div>
            <div>
              <div className="text-white/70 text-[13px] font-semibold mb-0.5">나의 투자 DNA 유형</div>
              <div className="text-white text-[26px] md:text-[30px] font-extrabold leading-tight tracking-tight">
                {result.name}
              </div>
            </div>
            <p className="text-white/75 text-[13px] leading-relaxed max-w-[380px]">
              {result.tagline}
            </p>
          </div>

          {/* Right: Guru match */}
          <div className="flex flex-col items-start md:items-end gap-1.5 shrink-0">
            <div className="text-white/50 text-[10px] font-extrabold tracking-widest uppercase">롤모델 거장</div>
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-2xl bg-white/15 border border-white/20 flex items-center justify-center text-3xl shrink-0">
                {result.emoji}
              </div>
              <div>
                <div className="text-white text-[18px] font-extrabold">{result.guruKr || "워렌 버핏"}</div>
                <div className="text-white/60 text-[11px] font-medium">{result.guruFirm || "Berkshire Hathaway"}</div>
              </div>
            </div>
            <div className="text-white/40 text-[10px] font-bold mt-1">guru-mbti.vercel.app</div>
          </div>
        </div>
      </div>

      {/* Main Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left Column */}
        <div className="lg:col-span-7 space-y-6">
          {/* Main Description */}
          <div className="rounded-3xl p-6 md:p-8 border border-slate-100 shadow-sm space-y-6" style={{ background: theme.surface }}>
            <p className="text-[15px] md:text-[16px] leading-[1.7]" style={{ color: theme.textStrong }}>
              {result.desc}
            </p>
            
            {/* Strengths & Weakness */}
            <div className="border-t pt-5 space-y-5" style={{ borderColor: theme.bg2 }}>
              <div>
                <span className="text-[12px] font-bold text-slate-400 uppercase tracking-wide block mb-2">대표적인 강점</span>
                <div className="flex flex-wrap gap-2">
                  {result.strengths.map((s) => (
                    <span key={s} className="px-3.5 py-1.5 rounded-xl text-[13px] font-bold" 
                      style={{ background: theme.accentSoft, color: theme.accent }}>
                      {s}
                    </span>
                  ))}
                </div>
              </div>

              <div>
                <span className="text-[12px] font-bold text-slate-400 uppercase tracking-wide block mb-1.5">주의해야 할 리스크</span>
                <p className="text-[14px] leading-relaxed font-semibold" style={{ color: theme.textStrong }}>
                  {result.weakness}
                </p>
              </div>
            </div>
          </div>

          {/* Tier 1 Free consensus sample */}
          <div className="rounded-3xl p-6 md:p-8 border-2 border-emerald-500/20 shadow-sm space-y-4" style={{ background: theme.surface }}>
            <div className="flex items-center gap-2">
              <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-100 text-emerald-800">FREE UNLOCKED</span>
              <span className="text-[12px]" style={{ color: theme.textMute }}>집단 스타일 공통점 일부 리포트</span>
            </div>
            
            <div>
              <h3 className="text-[18px] font-extrabold" style={{ color: theme.textStrong }}>
                {consensus.groupName}의 대표 매집 종목
              </h3>
              <p className="text-[13px] mt-1" style={{ color: theme.textMute }}>
                당신과 닮은 글로벌 대가 그룹이 포트폴리오에서 가장 많이 오버랩 보유 중인 1위 종목입니다.
              </p>
            </div>

            {topPick ? (
              <button onClick={() => navigate("stock", [topPick.ticker])} className="w-full text-left flex items-center gap-4 p-4 rounded-2xl hover:ring-2 hover:ring-emerald-200 transition" style={{ background: theme.bg }}>
                <TickerBox ticker={topPick.ticker} size={48} />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="text-[14.5px] font-extrabold text-slate-900 truncate">{topPick.nameKr || topPick.companyName}</span>
                    <SectorBadge sector={topPick.sector} />
                  </div>
                  <div className="text-[12px] text-slate-500 truncate">
                    같은 성향 구루 {topPick.holders.filter((h) => groupGurus.some((g) => g.id === h.guruId)).length}명 보유 · {quarterLabelKr(data.quarter)} 13F
                  </div>
                </div>
                <Icon name="chevron-right" size={18} className="text-slate-400" />
              </button>
            ) : data.status !== "ready" ? (
              <LoadingBlock label="실시간 13F 불러오는 중…" />
            ) : (
              <p className="text-[13px] text-slate-400">이 유형으로 분류된 구루의 13F 데이터가 아직 없습니다.</p>
            )}
          </div>
        </div>

        {/* Right Column */}
        <div className="lg:col-span-5 space-y-6">
          {/* Guru Match Card */}
          <div className="rounded-[30px] p-6 md:p-8 text-white relative overflow-hidden"
            style={{ background: `linear-gradient(135deg, ${theme.accent}, ${theme.accent2})` }}>
            <div className="absolute -top-16 -right-16 w-48 h-48 rounded-full bg-white/5"></div>
            <div className="absolute -bottom-16 -left-12 w-52 h-52 rounded-full bg-white/5"></div>

            <div className="relative space-y-4">
              <span className="text-[11px] font-bold tracking-widest text-white/70 uppercase">롤모델 거장 매칭</span>

              <div className="flex items-center justify-between">
                <div>
                  <div className="text-[12px] text-white/60 font-bold mb-0.5">대표 거장</div>
                  <h3 className="text-[24px] font-extrabold leading-tight">{result.guruKr || "워렌 버핏"}</h3>
                  <p className="text-[12px] text-white/75 font-medium">{result.guru || "Warren Buffett"} · {result.guruFirm || ""}</p>
                </div>
                <div className="w-16 h-16 rounded-2xl bg-white/10 flex items-center justify-center text-4xl border border-white/20 shadow-inner shrink-0">
                  {result.emoji}
                </div>
              </div>

              {/* All gurus in this type */}
              {(() => {
                return groupGurus.length > 0 ? (
                  <div className="border-t border-white/20 pt-3 space-y-2">
                    <div className="text-[10px] font-extrabold tracking-wider text-white/55 uppercase">
                      동일 성향 거장 · 총 {groupGurus.length}명
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {groupGurus.map(g => (
                        <button key={g.id} onClick={() => navigate("guru", [g.id])} className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-white/15 text-white border border-white/20 hover:bg-white/25">
                          {g.nameKr}
                        </button>
                      ))}
                    </div>
                  </div>
                ) : null;
              })()}

              {/* Trait Scales */}
              <div className="space-y-2.5 pt-1">
                {[
                  { label: "거시 vs 기업분석", l: "거시", r: "기업", value: (sc("F") - sc("M") + 3) / 6 },
                  { label: "추세 vs 역발상", l: "추세", r: "역발상", value: (sc("C") - sc("T") + 3) / 6 },
                  { label: "성장 vs 가치", l: "성장", r: "가치", value: (sc("V") - sc("G") + 3) / 6 },
                  { label: "분산 vs 집중", l: "분산", r: "집중", value: (sc("S") - sc("A") + 3) / 6 },
                ].map((bar) => (
                  <div key={bar.label} className="space-y-1">
                    <div className="flex justify-between text-[11px] text-white/70 font-bold uppercase tracking-wider">
                      <span>{bar.l}</span>
                      <span>{bar.r}</span>
                    </div>
                    <div className="h-2 rounded-full bg-white/15 relative overflow-hidden">
                      <div className="absolute top-0 left-0 h-full rounded-full bg-white transition-all duration-1000 ease-out"
                        style={{ width: revealed ? `${Math.max(8, Math.min(92, bar.value * 100))}%` : "0%" }}></div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Premium blocker stack */}
          <div className="rounded-3xl p-6 md:p-8 bg-slate-900 text-white relative overflow-hidden">
            <div className="absolute -top-16 -right-16 w-36 h-36 rounded-full bg-white/5"></div>

            <div className="relative space-y-5">
              <div className="flex items-center gap-2">
                <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-indigo-600 text-white">PREMIUM</span>
                <span className="text-[12px] text-slate-400">회원가입 시 무료 즉시 해제</span>
              </div>

              <h4 className="text-[18px] font-bold leading-snug">
                대가 그룹의 나머지 핵심 오버랩 종목들과<br />
                개별 거장들의 상세 13F 리포트 열기
              </h4>

              {/* Blurred items preview */}
              <div className="space-y-2.5">
                <div className="flex items-center gap-3 p-3 rounded-xl bg-white/5 filter blur-[3.5px] select-none">
                  <div className="w-8 h-8 rounded-lg bg-white/10"></div>
                  <div className="flex-1 space-y-1">
                    <div className="h-3 w-16 bg-white/20 rounded"></div>
                    <div className="h-2.5 w-32 bg-white/10 rounded"></div>
                  </div>
                </div>
                <div className="flex items-center gap-3 p-3 rounded-xl bg-white/5 filter blur-[3.5px] select-none">
                  <div className="w-8 h-8 rounded-lg bg-white/10"></div>
                  <div className="flex-1 space-y-1">
                    <div className="h-3 w-20 bg-white/20 rounded"></div>
                    <div className="h-2.5 w-24 bg-white/10 rounded"></div>
                  </div>
                </div>
              </div>

              {/* Primary CTA: internal auth → report */}
              <button
                onClick={onContinue}
                className="w-full h-[52px] rounded-xl font-extrabold text-[15px] transition-all hover:opacity-95 active:scale-[0.99] flex items-center justify-center gap-2"
                style={{ background: theme.accent, color: "#fff" }}
              >
                <Icon name="lock" size={16} />
                <span>전체 리포트 무료로 보기</span>
                <Icon name="arrow-right" size={16} />
              </button>

              {/* Secondary: mind-dot */}
              <a
                href={import.meta.env.VITE_MIND_DOT_URL || "https://mind-dot.vercel.app"}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full text-center text-[12px] transition flex items-center justify-center gap-1"
                style={{ color: theme.accentLite || "#818CF8" }}
              >
                <Icon name="external-link" size={11} />
                마인드닷(Mind-Dot)으로 이동
              </a>
            </div>
          </div>

          {/* mind-dot quarterly update CTA */}
          <div className="rounded-3xl p-5 border border-indigo-200/40 bg-indigo-50/10 space-y-3">
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-xl bg-indigo-600 flex items-center justify-center text-white text-base shrink-0">🔔</div>
              <div>
                <div className="text-[13.5px] font-extrabold text-slate-800">매 분기 포트폴리오 업데이트 알림 받기</div>
                <div className="text-[12px] text-slate-500 mt-0.5">구루들의 13F가 공시될 때마다 내 성향에 맞는 변화를 분석해 알려드립니다.</div>
              </div>
            </div>
            <a
              href={import.meta.env.VITE_MIND_DOT_URL || "https://mind-dot.vercel.app"}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center justify-between w-full px-4 py-3 rounded-xl border border-indigo-300/50 bg-white hover:bg-indigo-50 transition text-[13px] font-bold text-indigo-700"
            >
              <span>마인드닷에서 알림 설정하기</span>
              <Icon name="external-link" size={13} />
            </a>
          </div>
        </div>
      </div>

      {/* 실시간 구루 데이터 연결: 같은 성향 구루 Top 5 */}
      <MbtiGuruPicks code={result.code} data={data} theme={theme} />
    </div>
  );
}

// ─────────────────────────────────────────
// 4. AUTH SCREEN
// ─────────────────────────────────────────
export function AuthScreen({ onLogin, onBack, theme, result }) {
  const [isSignUp, setIsSignUp] = useState(true);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  async function handleSocialLogin(provider) {
    if (!isSupabaseConfigured) {
      setErrorMsg("Supabase 설정이 완료되지 않았습니다. .env 파일을 설정해 주세요.");
      return;
    }
    setLoading(true);
    setErrorMsg("");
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
          
          if (data?.user) {
            await supabase
              .from('profiles')
              .update({ mbti_type: result?.code || "FCVS" })
              .eq('id', data.user.id);
          }
          
          onLogin("email", data.user);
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
    <div className="w-full max-w-[480px] mx-auto px-4 py-8">
      <div className="rounded-[32px] p-6 md:p-10 border border-slate-100 shadow-2xl space-y-6" style={{ background: theme.surface }}>
        <button onClick={onBack} className="text-[13px] font-bold text-slate-400 hover:text-slate-600 flex items-center gap-1">
          <Icon name="chevron-left" size={16} />
          <span>결과로 돌아가기</span>
        </button>

        <div className="space-y-2">
          <span className="text-[10px] font-extrabold tracking-widest uppercase" style={{ color: theme.accent }}>AUTHENTICATION</span>
          <h2 className="text-[22px] md:text-[26px] font-extrabold leading-tight" style={{ color: theme.textStrong }}>
            {isSignUp ? "분석 리포트를 무료로 해제하세요" : "계정에 로그인하세요"}
          </h2>
          <p className="text-[13px] leading-relaxed" style={{ color: theme.textMute }}>
            {isSignUp 
              ? "간단한 가입만으로 대가들의 분기별 최신 13F 리포트를 무제한 평생 열람할 수 있습니다." 
              : "등록된 계정을 통해 리포트를 바로 조회합니다."
            }
          </p>
        </div>

        {/* Social Authentication Buttons */}
        <div className="space-y-2.5">
          {/* Kakao Login Button */}
          <button
            onClick={() => handleSocialLogin("kakao")}
            disabled={loading}
            className="w-full h-12 rounded-xl flex items-center justify-center gap-2.5 font-bold text-[14.5px] transition hover:opacity-90 active:scale-[0.99] border-none shadow-sm"
            style={{ background: "#FEE500", color: "#191919" }}
          >
            <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24" fill="currentColor">
              <path d="M12 3c-4.97 0-9 3.185-9 7.115 0 2.557 1.707 4.8 4.27 6.054-.297 1.01-1.074 3.654-1.229 4.213-.102.37.12.364.254.278.106-.068 1.685-1.12 4.981-3.323.324.041.654.062.99.062 4.97 0 9-3.185 9-7.115S16.97 3 12 3z" />
            </svg>
            <span>카카오톡으로 3초 로그인</span>
          </button>

          {/* Google Login Button */}
          <button
            onClick={() => handleSocialLogin("google")}
            disabled={loading}
            className="w-full h-12 rounded-xl flex items-center justify-center gap-2.5 font-bold text-[14.5px] transition hover:bg-slate-50 active:scale-[0.99] border border-slate-200 shadow-sm"
            style={{ background: "#FFFFFF", color: theme.textStrong }}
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
          <div className="flex-1 h-[1px] bg-slate-200/60"></div>
          <span className="text-[11px] font-bold text-slate-400">또는 이메일로 계속하기</span>
          <div className="flex-1 h-[1px] bg-slate-200/60"></div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-[11px] font-bold text-slate-400 mb-1.5 uppercase">이메일 주소</label>
            <input 
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="investor@domain.com"
              className="w-full h-11 px-4 rounded-xl border border-slate-200 outline-none text-[14px] transition focus:border-slate-400"
              style={{ background: theme.surface, color: theme.textStrong }}
            />
          </div>

          <div>
            <label className="block text-[11px] font-bold text-slate-400 mb-1.5 uppercase">비밀번호 (6자 이상)</label>
            <input 
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••"
              className="w-full h-11 px-4 rounded-xl border border-slate-200 outline-none text-[14px] transition focus:border-slate-400"
              style={{ background: theme.surface, color: theme.textStrong }}
            />
          </div>

          {errorMsg && (
            <div className="text-[12px] font-bold text-red-600 bg-red-50 p-3.5 rounded-xl flex items-center gap-2">
              <Icon name="alert-triangle" size={14} />
              <span>{errorMsg}</span>
            </div>
          )}

          <button 
            type="submit" 
            disabled={loading}
            className="w-full h-[50px] rounded-xl text-white font-extrabold text-[15px] transition-all active:scale-[0.99] flex items-center justify-center gap-2"
            style={{ background: theme.accent }}
          >
            {loading ? (
              <div className="w-5 h-5 rounded-full border-2 border-white/20 border-t-white animate-spin"></div>
            ) : (
              <span>{isSignUp ? "무료 회원가입하고 리포트 보기" : "로그인하고 리포트 보기"}</span>
            )}
          </button>
        </form>

        <div className="text-center pt-2">
          <button 
            onClick={() => { setIsSignUp(!isSignUp); setErrorMsg(""); }}
            className="text-[13px] font-bold underline"
            style={{ color: theme.accent }}
          >
            {isSignUp ? "이미 계정이 있으신가요? 로그인하기" : "처음이신가요? 무료 회원가입하기"}
          </button>
        </div>
      </div>
    </div>
  );
}

// ─────────────────────────────────────────
// 5. RESPONSIVE UNLOCKED REPORT SCREEN
// ─────────────────────────────────────────
export function ReportScreen({ result, onRestart, theme }) {
  const data = useGuruDataset();
  const editorial = GROUP_CONSENSUS[result.code] || GROUP_CONSENSUS.FCVS;
  const groupGurus = useMemo(
    () => (data.status === "ready" ? data.gurus.filter((g) => g.mbtiType === result.code) : []),
    [data, result.code],
  );
  const picks = useMemo(
    () => (data.status === "ready" ? topPicksForGurus(data.holdings, groupGurus.map((g) => g.id), 8) : { items: [] }),
    [data, groupGurus],
  );
  const groupStats = useMemo(
    () => (data.status === "ready" ? guruPortfolioStats(groupGurus.flatMap((g) => data.holdingsByGuru[g.id] || [])) : null),
    [data, groupGurus],
  );
  const ids = new Set(groupGurus.map((g) => g.id));
  const mindDotUrl = import.meta.env.VITE_MIND_DOT_URL || "https://mind-dot.vercel.app";

  if (data.status !== "ready") return <LoadingBlock />;

  return (
    <div className="w-full max-w-[1150px] mx-auto px-4 py-8 space-y-8">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-4 border-b border-slate-200">
        <div className="space-y-2">
          <div className="flex items-center gap-2">
            <MbtiBadge code={result.code} />
            <span className="text-[12px] text-slate-400">{quarterLabelKr(data.quarter)} 13F 기준</span>
          </div>
          <h1 className="text-[26px] md:text-[36px] font-extrabold tracking-[-0.025em] leading-tight" style={{ color: theme.textStrong }}>
            {editorial.groupName} <span style={{ color: theme.accent }}>분석 리포트</span>
          </h1>
          <p className="text-[13.5px]" style={{ color: theme.textMute }}>
            동일 투자성향 구루 {groupGurus.length}명의 실제 13F 포트폴리오를 합산한 공통 매집 종목(Consensus)입니다.
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <a href={mindDotUrl} className="h-10 px-4 rounded-xl text-[13px] font-bold text-white flex items-center justify-center gap-1.5 transition" style={{ backgroundColor: theme.accent }}>
            <Icon name="external-link" size={14} />
            <span>마인드닷(Mind-Dot)</span>
          </a>
          <button onClick={onRestart} className="h-10 px-4 rounded-xl text-[13px] font-bold border border-slate-200 flex items-center justify-center gap-1.5 bg-white text-slate-600 hover:bg-slate-50 transition shrink-0">
            <Icon name="rotate-ccw" size={14} />
            <span>다시 진단</span>
          </button>
        </div>
      </div>

      <DataStatusBanner data={data} />

      {editorial.keyThesis && (
        <div className="rounded-2xl px-5 py-4 border-l-4" style={{ background: theme.accentSoft, borderColor: theme.accent }}>
          <span className="text-[10px] font-extrabold tracking-widest uppercase mb-1 block" style={{ color: theme.accent }}>INVESTMENT THESIS</span>
          <p className="text-[14px] font-bold leading-relaxed" style={{ color: theme.textStrong }}>"{editorial.keyThesis}"</p>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <section className="lg:col-span-7 rounded-3xl p-6 md:p-8 border border-slate-100 shadow-sm space-y-4 bg-white">
          <h3 className="text-[15.5px] font-extrabold text-slate-900">이번 분기 공동 매집 종목</h3>
          {picks.items.length === 0 && <p className="text-[13px] text-slate-400">이 유형의 13F 데이터가 아직 없습니다.</p>}
          {picks.items.map((s, i) => {
            const groupHolders = s.holders.filter((h) => ids.has(h.guruId));
            const buyers = groupHolders.filter((h) => h.kind === "new" || h.kind === "add");
            return (
              <button key={s.ticker} onClick={() => navigate("stock", [s.ticker])} className="w-full text-left p-4 rounded-2xl border border-slate-100 bg-slate-50 hover:border-indigo-200 flex items-center gap-3">
                <span className="w-5 text-center text-[13px] font-black text-indigo-600">{i + 1}</span>
                <TickerBox ticker={s.ticker} />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="text-[13.5px] font-bold text-slate-900 truncate">{s.nameKr || s.companyName}</span>
                    <SectorBadge sector={s.sector} />
                  </div>
                  <div className="text-[11.5px] text-slate-500 truncate">
                    보유 {groupHolders.length}명{buyers.length ? ` · 매수 ${buyers.length}명` : ""} · {groupHolders.map((h) => data.gurusById[h.guruId]?.nameKr).slice(0, 3).join(", ")}
                  </div>
                  {getStockMeta(s.ticker)?.desc && <div className="text-[11.5px] text-slate-400 truncate">{getStockMeta(s.ticker).desc}</div>}
                </div>
                {buyers[0] ? <ActivityBadge kind={buyers[0].kind} pct={buyers[0].pct} /> : <ActivityBadge kind={groupHolders[0]?.kind} pct={groupHolders[0]?.pct} />}
              </button>
            );
          })}
          {groupStats && groupStats.sectorMix.length > 0 && (
            <div className="border-t pt-5 space-y-3">
              <h3 className="text-[13px] font-bold text-slate-400 uppercase tracking-wider">집단 포트폴리오 업종 분포</h3>
              <div className="h-4 rounded-xl overflow-hidden flex">
                {groupStats.sectorMix.map((sec) => (
                  <div key={sec.name} style={{ width: `${sec.value}%`, background: sectorColor(sec.name) }} title={`${sec.name}: ${sec.value}%`} />
                ))}
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 pt-1">
                {groupStats.sectorMix.map((sec) => (
                  <div key={sec.name} className="flex items-center gap-2 text-[12px]">
                    <div className="w-2.5 h-2.5 rounded-sm shrink-0" style={{ background: sectorColor(sec.name) }} />
                    <span className="text-slate-600 truncate">{sec.name}</span>
                    <span className="ml-auto font-bold tabular-nums text-slate-900">{sec.value}%</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>

        <section className="lg:col-span-5 rounded-3xl p-6 md:p-8 border border-slate-100 shadow-sm bg-white space-y-4">
          <div>
            <h3 className="text-[15.5px] font-extrabold" style={{ color: theme.textStrong }}>개별 구루 13F 포트폴리오</h3>
            <p className="text-[12px] text-slate-400 mt-1">구루를 선택하면 전체 보유 종목·투자성향 근거 페이지로 이동합니다.</p>
          </div>
          <div className="grid grid-cols-2 gap-3">
            {groupGurus.map((guru) => (
              <button key={guru.id} onClick={() => navigate("guru", [guru.id])} className="p-4 rounded-2xl border border-slate-200/60 text-left transition hover:border-indigo-300 active:scale-[0.98] space-y-2">
                <div className="flex items-center gap-2.5">
                  <GuruAvatar guru={guru} size={36} />
                  <div className="min-w-0">
                    <div className="text-[12.5px] font-bold text-slate-800 truncate">{guru.nameKr}</div>
                    <div className="text-[10px] text-slate-400 truncate">{guru.firmName}</div>
                  </div>
                </div>
                <div className="text-[10.5px] font-bold text-slate-500">종목 {(data.holdingsByGuru[guru.id] || []).filter((h) => h.weight > 0).length}개 →</div>
              </button>
            ))}
            {groupGurus.length === 0 && <p className="col-span-2 text-[13px] text-slate-400">이 유형으로 분류된 구루가 아직 없습니다.</p>}
          </div>
        </section>
      </div>

      <div className="rounded-[28px] overflow-hidden border border-indigo-200/40 shadow-sm" style={{ background: `linear-gradient(135deg, ${theme.accentSoft}, #f0f4ff)` }}>
        <div className="p-6 md:p-8 flex flex-col md:flex-row items-center gap-6 md:gap-10">
          <div className="flex-1 space-y-2 text-center md:text-left">
            <div className="text-[10px] font-extrabold tracking-widest uppercase" style={{ color: theme.accent }}>MIND-DOT · 투자 인사이트 플랫폼</div>
            <h3 className="text-[20px] md:text-[22px] font-extrabold text-slate-800 leading-snug">매 분기 구루 포트폴리오 변화를 가장 먼저 받아보세요</h3>
            <p className="text-[13px] text-slate-500 leading-relaxed">13F 공시 이후 내 투자 성향에 맞는 핵심 변화만 선별해 알림으로 전달됩니다.</p>
          </div>
          <a href={mindDotUrl} target="_blank" rel="noopener noreferrer" className="h-[52px] px-7 rounded-xl font-extrabold text-[15px] text-white flex items-center justify-center gap-2 transition hover:opacity-90 shadow-lg shrink-0" style={{ background: theme.accent }}>
            <span>마인드닷 무료 가입하기</span>
            <Icon name="arrow-right" size={16} />
          </a>
        </div>
      </div>
    </div>
  );
}

// ─────────────────────────────────────────
// 7. ABOUT SCREEN (서비스 소개)
// ─────────────────────────────────────────
export function AboutScreen({ theme, onStart }) {
  return (
    <div className="w-full max-w-[900px] mx-auto px-4 py-12 space-y-12 animate-slide-in-right">
      {/* Hero section */}
      <div className="text-center space-y-4">
        <span className="px-3.5 py-1.5 rounded-full text-[12px] font-extrabold bg-indigo-50 text-indigo-700 tracking-wider uppercase">
          OUR MISSION & PHILOSOPHY
        </span>
        <h1 className="text-[28px] md:text-[40px] font-black tracking-tight text-slate-900 leading-tight">
          이성적 투자자들을 위한<br className="sm:hidden" /> <span style={{ color: theme.accent }}>데이터 베이스캠프</span>
        </h1>
        <p className="text-[15px] md:text-[16px] text-slate-500 max-w-[620px] mx-auto leading-relaxed">
          GURU DNA는 급등주 리딩방과 같이 시장의 일시적 광기에 휩쓸리는 투자가 아닌, 대가들의 공시 데이터를 분석하고 대중의 흐름을 역추적하는 투자 지성들의 정거장입니다.
        </p>
      </div>

      {/* 3 Core pillars */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 pt-6">
        <div className="bg-white p-6 rounded-[24px] border border-slate-100 shadow-sm space-y-3">
          <div className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center text-lg font-bold">🎯</div>
          <h3 className="text-[15px] font-bold text-slate-800">1. 투자 DNA 진단</h3>
          <p className="text-[12.5px] text-slate-500 leading-relaxed">
            학술적 팩터 모형과 행동경제학 기반의 12개 질문을 통하여 매크로/기업 펀더멘털, 역발상/추세 선호 등 나의 투자 DNA 유형을 정밀 진단합니다.
          </p>
        </div>
        <div className="bg-white p-6 rounded-[24px] border border-slate-100 shadow-sm space-y-3">
          <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center text-lg font-bold">📊</div>
          <h3 className="text-[15px] font-bold text-slate-800">2. 집단 매집 감지</h3>
          <p className="text-[12.5px] text-slate-500 leading-relaxed">
            나와 동일한 성향을 가진 수십 명의 글로벌 거장들의 포트폴리오를 실시간 결합(Consensus Overlap)하여, 대가들이 침묵 속에 모으고 있는 종목을 감지합니다.
          </p>
        </div>
        <div className="bg-white p-6 rounded-[24px] border border-slate-100 shadow-sm space-y-3">
          <div className="w-10 h-10 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center text-lg font-bold">🧬</div>
          <h3 className="text-[15px] font-bold text-slate-800">3. 13F 정밀 분석</h3>
          <p className="text-[12.5px] text-slate-500 leading-relaxed">
            워렌 버핏, 캐시 우드 등 대가들의 SEC 13F 공시 데이터를 실시간 쿼리하여 그들이 늘리고 있는 추가매수 비중과 전량 청산 내역을 투명하게 공개합니다.
          </p>
        </div>
      </div>

      {/* Quote Banner */}
      <div className="rounded-[28px] p-8 text-center space-y-4 border border-indigo-100 bg-indigo-50/20">
        <p className="text-[15.5px] font-serif italic text-slate-700 leading-relaxed max-w-[680px] mx-auto">
          "투자는 똑똑한 사람보다는 감정을 잘 통제하는 사람이 이기는 게임이다. 시장의 변동성에 흔들리지 않는 대가들의 발자취가 가장 확실한 나침반입니다."
        </p>
        <div className="text-[12px] font-bold text-indigo-600">— GURU DNA 리서치 센터</div>
      </div>

      <div className="text-center pt-4">
        <button 
          onClick={onStart}
          className="h-[50px] px-8 rounded-xl text-white font-extrabold text-[15px] transition-all hover:scale-[1.01] hover:shadow-lg active:scale-[0.99]"
          style={{ background: theme.accent }}
        >
          지금 무료로 투자 DNA 진단하기
        </button>
      </div>
    </div>
  );
}

// ─────────────────────────────────────────
// 8. 16 INVESTMENT STYLES SCREEN (16가지 투자성향)
// ─────────────────────────────────────────
export function StylesScreen({ theme }) {
  const data = useGuruDataset();
  const sourceList = data.status === "ready" ? data.gurus : [];

  return (
    <div className="w-full max-w-[1150px] mx-auto px-4 py-8 space-y-8 animate-slide-in-right">
      <div className="space-y-2 text-center max-w-[700px] mx-auto">
        <span className="text-[10px] font-extrabold tracking-wider text-indigo-600 uppercase">INVESTMENT TYPES DIRECTORY</span>
        <h1 className="text-[28px] md:text-[36px] font-black text-slate-900 leading-tight">
          16가지 <span style={{ color: theme.accent }}>글로벌 투자 DNA</span>
        </h1>
        <p className="text-[13.5px] text-slate-500 leading-relaxed">
          매크로/기업가치, 추세추종/역발상, 성장/가치, 집중/분산의 4대 핵심 축을 바탕으로 도출된 16가지 프리미엄 투자 스타일을 소개합니다.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
        {Object.entries(TYPES).map(([code, style]) => {
          const gurus = sourceList.filter(g => g.mbtiType === code);
          return (
            <div key={code} className="bg-white rounded-3xl p-6 border border-slate-100 shadow-sm flex flex-col justify-between space-y-4 hover:border-indigo-200 transition">
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-2xl">{style.emoji}</span>
                  <span className="text-[11px] font-black font-mono bg-indigo-50 text-indigo-700 px-2 py-0.5 rounded-md">
                    {code}
                  </span>
                </div>
                <h3 className="text-[15.5px] font-bold text-slate-800">{style.name}</h3>
                <p className="text-[11px] font-medium text-indigo-600 line-clamp-1">"{style.tagline}"</p>
                <p className="text-[12px] text-slate-500 leading-relaxed line-clamp-3">
                  {style.desc}
                </p>
              </div>

              <div className="pt-3 border-t border-slate-100 space-y-1">
                <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wide block">소속 대표 거장</span>
                {gurus.length > 0 ? (
                  <button onClick={() => navigate("gurus", [], { mbti: code })} className="text-left text-[12px] font-bold text-slate-700 hover:text-indigo-600">
                    {gurus.slice(0, 6).map(g => g.nameKr).join(", ")}{gurus.length > 6 ? ` 외 ${gurus.length - 6}명` : ""} →
                  </button>
                ) : (
                  <span className="text-[12px] font-bold text-slate-400">{data.status === "ready" ? "해당 유형 구루 없음" : "불러오는 중…"}</span>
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
export function Live13fScreen({ theme }) {
  const data = useGuruDataset();
  const [search, setSearch] = useState("");
  const [filterAction, setFilterAction] = useState("buy");

  const rows = useMemo(() => {
    if (data.status !== "ready") return [];
    const q = search.trim().toLowerCase();
    return data.holdings
      .filter((h) => {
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
  }, [data, search, filterAction]);

  if (data.status !== "ready") return <LoadingBlock />;

  return (
    <div className="w-full max-w-[1150px] mx-auto px-4 py-8 space-y-6">
      <div className="space-y-2 pb-4 border-b border-slate-200">
        <span className="text-[11px] font-extrabold tracking-widest uppercase" style={{ color: theme.accent }}>13F ACTIVITY FEED</span>
        <h1 className="text-[26px] md:text-[32px] font-black text-slate-900 leading-tight">
          구루들의 <span style={{ color: theme.accent }}>{quarterLabelKr(data.quarter)} 매매 내역</span>
        </h1>
        <p className="text-[13.5px] text-slate-500">모든 구루의 신규 매수·비중 확대·축소·전량 매도를 한 화면에서 필터링합니다.</p>
      </div>
      <DataStatusBanner data={data} />

      <div className="flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between bg-white p-4 rounded-[20px] border border-slate-100 shadow-sm">
        <div className="relative w-full md:w-[340px]">
          <Icon name="search" size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="구루, 티커, 종목명 (한글 가능)" className="w-full h-10 pl-9 pr-4 rounded-xl border border-slate-200 outline-none text-[13.5px] focus:border-indigo-400" />
        </div>
        <div className="flex gap-2">
          {[["buy", "🟢 매수/추가"], ["sell", "🔴 축소/매도"], ["all", "전체 변동"]].map(([k, label]) => (
            <button key={k} onClick={() => setFilterAction(k)} className={`flex-1 md:flex-none h-10 px-4 rounded-xl text-[12.5px] font-bold border transition ${filterAction === k ? "bg-slate-900 text-white border-slate-900" : "bg-slate-50 text-slate-600 border-slate-200/60 hover:bg-slate-100"}`}>
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="bg-white rounded-[24px] border border-slate-100 shadow-sm overflow-hidden">
        <div className="px-5 py-3 text-[12px] font-bold text-slate-400 border-b border-slate-100">{rows.length.toLocaleString()}건</div>
        {rows.slice(0, 300).map((h) => {
          const g = data.gurusById[h.guruId] || { nameKr: h.guruId };
          const meta = getStockMeta(h.ticker);
          return (
            <div key={`${h.guruId}-${h.ticker}-${h.positionType}`} className="flex items-center gap-3 px-4 md:px-5 py-3 border-b border-slate-50 last:border-0">
              <button onClick={() => navigate("guru", [h.guruId])} className="w-[30%] md:w-[26%] min-w-0 text-left">
                <div className="text-[13px] font-extrabold text-slate-900 truncate hover:text-indigo-600">{g.nameKr}</div>
                <div className="text-[11px] text-slate-400 truncate">{g.firmName}</div>
              </button>
              <button onClick={() => navigate("stock", [h.ticker])} className="flex items-center gap-2 flex-1 min-w-0 text-left">
                <span className="font-black font-mono text-[12px] px-2 py-0.5 rounded bg-slate-100 text-slate-800 shrink-0">{h.ticker}</span>
                <span className="text-[13px] font-bold text-slate-700 truncate">{meta?.nameKr || h.companyName}</span>
              </button>
              {(h.positionType || "STOCK") !== "STOCK" && <PositionTypeBadge type={h.positionType} />}
              <ActivityBadge kind={h.kind} pct={h.pct} />
              <span className="hidden sm:block w-[64px] text-right text-[13px] font-black tabular-nums text-slate-900">{h.weight.toFixed(2)}%</span>
            </div>
          );
        })}
        {rows.length > 300 && <div className="px-5 py-3 text-center text-[12px] text-slate-400">상위 300건만 표시합니다. 검색으로 범위를 좁혀 주세요.</div>}
        {rows.length === 0 && <div className="py-12 text-center text-slate-400 text-[13px]">일치하는 매매 내역이 없습니다.</div>}
      </div>
    </div>
  );
}
