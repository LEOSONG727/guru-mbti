import React, { useState, useEffect, lazy, Suspense } from "react";
import { Analytics } from "@vercel/analytics/react";
import { HomeView, GuruDexGrid } from "./components/GuruDex";
import { AppShell } from "./components/AppShell";
import { ErrorBoundary } from "./components/ErrorBoundary";
import { NotFoundView } from "./components/NotFoundView";
import { calculateType, TYPES } from "./data/mbtiData";
import { supabase, isSupabaseConfigured, fallbackAuth } from "./utils/supabase";
import { useGuruDataset } from "./lib/dataSource";
import { useMarketPrices } from "./lib/priceSource";
import { useGuruSignals } from "./lib/signalSource";
import { useRoute, navigate } from "./lib/router";
import { useDocumentMeta } from "./lib/useDocumentMeta";
import { QUARTER_SLUG_RE } from "./lib/seo";
import { analyticsPath, analyticsRoute, beforeSendAnalytics } from "./lib/analytics";
import { normalizeTypeCode } from "./lib/mbtiShare";
import { DUO_INVITE_KEY, duoSlug, takeInvite } from "./lib/duo";
import { takeNewYearReturn } from "./lib/newYear";
import { track } from "./lib/events";

// v15: 첫 화면(/) 외 서브 라우트는 필요할 때만 불러온다 — 메인 번들 크기 최소화
const LandingScreen = lazy(() => import("./components/MbtiScreens").then((m) => ({ default: m.LandingScreen })));
const TestScreen = lazy(() => import("./components/MbtiScreens").then((m) => ({ default: m.TestScreen })));
const ResultScreen = lazy(() => import("./components/MbtiScreens").then((m) => ({ default: m.ResultScreen })));
const AuthScreen = lazy(() => import("./components/MbtiScreens").then((m) => ({ default: m.AuthScreen })));
const ReportScreen = lazy(() => import("./components/MbtiScreens").then((m) => ({ default: m.ReportScreen })));
const StylesScreen = lazy(() => import("./components/MbtiScreens").then((m) => ({ default: m.StylesScreen })));
const Live13fScreen = lazy(() => import("./components/MbtiScreens").then((m) => ({ default: m.Live13fScreen })));
const MbtiShareView = lazy(() => import("./components/MbtiShareView").then((m) => ({ default: m.default || m.MbtiShareView })));
const GuruMatchView = lazy(() => import("./components/GuruMatchView").then((m) => ({ default: m.default || m.GuruMatchView })));
const ConsensusView = lazy(() => import("./components/ConsensusView").then((m) => ({ default: m.default || m.ConsensusView })));
const StockSearchView = lazy(() => import("./components/StockSearchView").then((m) => ({ default: m.default || m.StockSearchView })));
const GuruDetailV4 = lazy(() => import("./components/GuruDetailV4").then((m) => ({ default: m.GuruDetailV4 })));
const StockHistoryView = lazy(() => import("./components/GuruDetailV4").then((m) => ({ default: m.StockHistoryView })));
const GuruQuarterView = lazy(() => import("./components/QuarterViews").then((m) => ({ default: m.GuruQuarterView })));
const QuartersView = lazy(() => import("./components/QuarterViews").then((m) => ({ default: m.QuartersView })));
const RankingView = lazy(() => import("./components/RankingView").then((m) => ({ default: m.default || m.RankingView })));
const SeasonView = lazy(() => import("./components/SeasonView").then((m) => ({ default: m.default || m.SeasonView })));
const RadarView = lazy(() => import("./components/RadarView").then((m) => ({ default: m.default || m.RadarView })));
const GuruVsView = lazy(() => import("./components/GuruVsView").then((m) => ({ default: m.default || m.GuruVsView })));
const ThemesView = lazy(() => import("./components/ThemesView").then((m) => ({ default: m.default || m.ThemesView })));
const DuoView = lazy(() => import("./components/DuoView").then((m) => ({ default: m.default || m.DuoView })));
const PredictView = lazy(() => import("./components/PredictView").then((m) => ({ default: m.default || m.PredictView })));
const NewYearView = lazy(() => import("./components/NewYearView").then((m) => ({ default: m.default || m.NewYearView })));
const TimeMachineView = lazy(() => import("./components/TimeMachineView").then((m) => ({ default: m.default || m.TimeMachineView })));
const ArcadeQuizView = lazy(() => import("./components/ArcadeQuizView").then((m) => ({ default: m.default || m.ArcadeQuizView })));

// v8: 안내 페이지(텍스트 위주)는 처음 열 때만 불러온다 — 메인 번들 크기 유지
const GuidePage = lazy(() => import("./components/InfoPages").then((m) => ({ default: m.GuidePage })));
const PrivacyPage = lazy(() => import("./components/InfoPages").then((m) => ({ default: m.PrivacyPage })));
const ReadIndex = lazy(() => import("./components/ReadViews").then((m) => ({ default: m.ReadIndex })));
const ReadArticle = lazy(() => import("./components/ReadViews").then((m) => ({ default: m.ReadArticle })));
const UnsubscribePage = lazy(() => import("./components/UnsubscribePage").then((m) => ({ default: m.UnsubscribePage })));
const KoreaFundsView = lazy(() => import("./components/KoreaFundsView").then((m) => ({ default: m.KoreaFundsView })));
const SeohakView = lazy(() => import("./components/SeohakView").then((m) => ({ default: m.SeohakView })));
const ServiceAboutPage = lazy(() => import("./components/InfoPages").then((m) => ({ default: m.ServiceAboutPage })));

const safeStorage = {
  getItem(key) {
    try {
      return typeof localStorage !== "undefined" ? localStorage.getItem(key) : null;
    } catch {
      return null;
    }
  },
  setItem(key, value) {
    try {
      if (typeof localStorage !== "undefined") localStorage.setItem(key, value);
    } catch {
      /* 스토리지 차단 브라우저 무시 */
    }
  },
  removeItem(key) {
    try {
      if (typeof localStorage !== "undefined") localStorage.removeItem(key);
    } catch {
      /* 스토리지 차단 브라우저 무시 */
    }
  },
};

// Brand theme: Premium Fintech Indigo & Deep Slate
const BRAND_THEME = {
  name: "GuruDex",
  bg: "#F8F9FB",
  bg2: "#E5E7EB",
  surface: "#FFFFFF",
  accent: "#111827", // 잉크 (차가운 보라 대신 중립)
  accent2: "#E11D48", // 코랄 포인트
  accentSoft: "#F3F4F6",
  accent2Soft: "#FFF1F2",
  accentLite: "#9CA3AF",
  textStrong: "#111827",
  textMute: "#6B7280",
};

const goMbti = (step) => navigate("mbti", step ? [step] : []);

function saveProfileMbti(user, code) {
  if (!user) return;
  if (isSupabaseConfigured) {
    supabase
      .from("profiles")
      .update({ mbti_type: code })
      .eq("id", user.id)
      .then(({ error }) => {
        // v25: 저장에 실패했으면 임시 결과를 지우지 않는다 (다음 로그인 때 다시 저장)
        if (!error) safeStorage.removeItem("guru_mbti_temp_result");
      })
      .catch(() => {});
  } else {
    fallbackAuth.updateProfileMbti(code);
  }
}

/** 저장된 4축 점수 (유형과 맞을 때만 사용 — 다르면 리포트가 유형 기준 추정치로 표시) */
function savedScores(code) {
  try {
    const sc = JSON.parse(safeStorage.getItem("guru_mbti_scores") || "null");
    if (!sc) return {};
    const c = (sc.F >= sc.M ? "F" : "M") + (sc.C >= sc.T ? "C" : "T") + (sc.V >= sc.G ? "V" : "G") + (sc.S >= sc.A ? "S" : "A");
    return c === code ? sc : {};
  } catch {
    return {};
  }
}

function App() {
  const route = useRoute();
  const data = useGuruDataset();
  const prices = useMarketPrices();
  const signals = useGuruSignals();
  useDocumentMeta(route, data); // v10: 화면마다 제목·설명·대표 주소
  const [answers, setAnswers] = useState(null);
  const [resultCode, setResultCode] = useState(
    () => safeStorage.getItem("guru_mbti_result") || safeStorage.getItem("guru_mbti_temp_result") || null,
  );
  const [user, setUser] = useState(null);

  // v13: 공유 유형 주소를 소문자로 열면(/mbti/fcvs) 대표 주소(/mbti/FCVS)로 바꾼다 (utm 등 쿼리 유지)
  useEffect(() => {
    if (route.name !== "mbti") return;
    const code = normalizeTypeCode(route.params[0]);
    if (code && route.params[0] !== code) navigate("mbti", [code], route.query, { replace: true });
  }, [route]);

  // Auth 세션 감시 (기존 로그인 기능 유지)
  useEffect(() => {
    if (!isSupabaseConfigured) {
      setUser(fallbackAuth.getUser());
      return undefined;
    }
    const syncCachedResult = (loggedInUser) => {
      const cached = safeStorage.getItem("guru_mbti_temp_result");
      if (loggedInUser && cached) {
        saveProfileMbti(loggedInUser, cached);
        goMbti("report");
      }
    };
    supabase.auth
      .getSession()
      .then(({ data: { session } }) => {
        setUser(session?.user ?? null);
        syncCachedResult(session?.user);
      })
      .catch(() => {}); // 로그인 서버가 쉬어도 로그인하지 않은 상태로 계속 쓴다
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      const loggedInUser = session?.user ?? null;
      setUser(loggedInUser);
      if (loggedInUser && (event === "SIGNED_IN" || event === "USER_UPDATED")) syncCachedResult(loggedInUser);
    });
    return () => subscription.unsubscribe();
  }, []);

  function completeTest(ans) {
    setAnswers(ans);
    const calculated = calculateType(ans);
    setResultCode(calculated.code);
    safeStorage.setItem("guru_mbti_temp_result", calculated.code);
    safeStorage.setItem("guru_mbti_result", calculated.code);
    safeStorage.setItem("guru_mbti_scores", JSON.stringify(calculated.scores)); // v7: 4축 스탯 바를 새로고침 후에도 유지
    track("mbti_complete");
    if (user) saveProfileMbti(user, calculated.code);
    // v23: 친구의 궁합 신청을 받고 시작한 테스트면 결과 대신 궁합 화면으로
    const inviter = takeInvite(safeStorage);
    const toNewYear = takeNewYearReturn(safeStorage); // v24: 새해 카드에서 시작했으면 카드 뽑기로
    if (inviter) {
      navigate("duo", [duoSlug(inviter, calculated.code)]);
    } else if (toNewYear) {
      navigate("newyear");
    } else if (user) {
      goMbti("report");
    } else {
      goMbti("result");
    }
  }

  function authLogin(provider, loggedInUser) {
    setUser(loggedInUser);
    saveProfileMbti(loggedInUser, resultCode || "FCVS");
    goMbti("report");
  }

  async function handleLogOut() {
    try {
      if (isSupabaseConfigured) await supabase.auth.signOut();
      else await fallbackAuth.signOut();
    } catch {
      /* 서버에 못 알려도 이 기기에서는 로그아웃한다 */
    }
    safeStorage.removeItem("guru_mbti_temp_result");
    setUser(null);
    navigate("home");
  }

  function restart() {
    setAnswers(null);
    setResultCode(null);
    safeStorage.removeItem("guru_mbti_temp_result");
    safeStorage.removeItem("guru_mbti_result");
    safeStorage.removeItem("guru_mbti_scores");
    goMbti();
  }

  const activeResult =
    !answers && resultCode && TYPES[resultCode]
      ? { code: resultCode, scores: savedScores(resultCode), ...TYPES[resultCode] }
      : calculateType(answers || Array(12).fill("a"));

  function renderMbti(step) {
    // v13: 공유된 유형 페이지 (/mbti/FCVS). 소문자로 들어오면 대표 주소(대문자)로 바꾼다.
    const sharedCode = normalizeTypeCode(step);
    if (sharedCode) {
      return <MbtiShareView code={sharedCode} savedCode={resultCode} />;
    }
    // 결과가 없는데 결과/리포트 URL로 들어오면 테스트 시작 화면으로
    if ((step === "result" || step === "auth" || step === "report") && !resultCode) {
      return <LandingScreen onStart={() => goMbti("test")} theme={BRAND_THEME} />;
    }
    switch (step) {
      case "test":
        return <TestScreen onComplete={completeTest} onBack={() => goMbti()} theme={BRAND_THEME} invited={Boolean(safeStorage.getItem(DUO_INVITE_KEY))} />;
      case "result":
        return <ResultScreen result={activeResult} onContinue={() => goMbti("report")} theme={BRAND_THEME} />;
      case "auth":
        return <AuthScreen onLogin={authLogin} onBack={() => goMbti("result")} theme={BRAND_THEME} result={activeResult} />;
      case "report":
        return <ReportScreen result={activeResult} onRestart={restart} theme={BRAND_THEME} />;
      default:
        return <LandingScreen onStart={() => goMbti("test")} theme={BRAND_THEME} />;
    }
  }

  let page;
  switch (route.name) {
    case "consensus":
      page = <ConsensusView key={route.query.nps || "all"} data={data} theme={BRAND_THEME} savedMbti={resultCode} initialNps={route.query.nps || "all"} />;
      break;
    case "search":
      page = <StockSearchView data={data} prices={prices} signals={signals} query={route.query.q || ""} />;
      break;
    case "stock":
      page = <StockSearchView data={data} prices={prices} signals={signals} ticker={route.params[0]} />;
      break;
    case "radar":
      page = <RadarView data={data} prices={prices} signals={signals} initialTab={route.query.tab || "discount"} />;
      break;
    case "vs":
      page = <GuruVsView key={route.params[0] || "vs"} data={data} pair={route.params[0] || null} />;
      break;
    case "themes":
      page = <ThemesView key={route.params[0] || "themes"} data={data} slug={route.params[0] || null} />;
      break;
    case "quiz":
      page = <ArcadeQuizView data={data} />;
      break;
    case "duo":
      page = <DuoView key={route.params[0] || "duo"} slug={route.params[0] || null} data={data} savedCode={resultCode} />;
      break;
    case "newyear":
      page = <NewYearView key={`${route.params[0] || "newyear"}.${route.query.m || ""}`} slug={route.params[0] || null} mission={route.query.m || null} data={data} savedCode={resultCode} />;
      break;
    case "predict":
      page = <PredictView data={data} vs={route.query.vs || null} />;
      break;
    case "timemachine":
      page = <TimeMachineView data={data} query={route.query} />;
      break;
    case "gurus":
      page = (
        <div className="w-full max-w-[1150px] mx-auto px-4 py-8 md:py-10">
          {data.status === "ready" ? (
            <GuruDexGrid
              key={route.path + JSON.stringify(route.query)}
              data={data}
              limit={60}
              title={`구루 도감 · ${data.gurus.length}곳`}
              initialStyle={route.query.style || "all"}
              initialAction={route.query.action || "all"}
              initialView={route.query.view === "feed" ? "feed" : "cards"}
            />
          ) : null}
        </div>
      );
      break;
    case "ranking":
      page = <RankingView key={JSON.stringify(route.query)} data={data} prices={prices} initialTab={route.query.tab || "aum"} initialStyle={route.query.style || "all"} />;
      break;
    case "season":
      page = <SeasonView data={data} />;
      break;
    case "guru":
      page =
        route.params[1] === "stock" && route.params[2] ? (
          <StockHistoryView key={route.path} data={data} guruId={route.params[0]} ticker={route.params[2]} />
        ) : QUARTER_SLUG_RE.test(route.params[1] || "") ? (
          // v27: 지난 분기 기록 (/guru/warren-buffett/2026q2)
          <GuruQuarterView key={route.path} data={data} guruId={route.params[0]} slug={route.params[1]} />
        ) : (
          <GuruDetailV4 key={route.params[0]} data={data} guruId={route.params[0]} signals={signals} />
        );
      break;
    case "quarters": // v27: 분기 기록실
      page = <QuartersView key={route.path} data={data} slug={route.params[0] || null} />;
      break;
    case "read": // v28: 읽을거리
      page = route.params[0] ? <ReadArticle key={route.path} slug={route.params[0]} /> : <ReadIndex />;
      break;
    case "feed":
      page = <Live13fScreen theme={BRAND_THEME} />;
      break;
    case "mbti":
      page = renderMbti(route.params[0]);
      break;
    case "match":
      // v14: 내 종목으로 닮은 구루 찾기. /match/<거장 id> 는 공유받은 결과(배너) + 같은 도구
      page = <GuruMatchView key={route.params[0] || "match"} data={data} prices={prices} sharedGuruId={route.params[0] || null} />;
      break;
    case "styles":
      page = <StylesScreen theme={BRAND_THEME} />;
      break;
    case "korea-funds": // v14: 국민연금·한국투자공사 미국주식
      page = <KoreaFundsView data={data} />;
      break;
    case "seohak": // v19: 서학개미 vs 월가 구루
      page = <SeohakView data={data} />;
      break;
    case "about":
      page = <ServiceAboutPage />;
      break;
    case "guide":
      page = <GuidePage />;
      break;
    case "privacy":
      page = <PrivacyPage />;
      break;
    case "unsubscribe":
      page = <UnsubscribePage token={route.query.t || ""} />;
      break;
    case "home":
      page = <HomeView data={data} savedMbti={resultCode} prices={prices} signals={signals} />;
      break;
    default: // v30: 없는 주소에 홈을 보여 주지 않는다
      page = <NotFoundView />;
  }

  return (
    <>
      <AppShell theme={BRAND_THEME} route={route} user={user} onLogOut={handleLogOut} savedMbti={resultCode}>
        <ErrorBoundary resetKey={route.path} onHome={() => navigate("home")}>
          <Suspense fallback={<div className="min-h-[50vh]" aria-busy="true" />}>{page}</Suspense>
        </ErrorBoundary>
      </AppShell>
      {/* v8: Vercel Web Analytics — X 등 유입 경로·인기 페이지 추적 (쿠키 없음). v10: 실제 경로 기준 */}
      <Analytics route={analyticsRoute(route)} path={analyticsPath(route)} beforeSend={beforeSendAnalytics} />
    </>
  );
}

export default App;
