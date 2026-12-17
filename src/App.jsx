import React, { useState, useEffect, lazy, Suspense } from "react";
import { Analytics } from "@vercel/analytics/react";
import {
  LandingScreen,
  TestScreen,
  ResultScreen,
  AuthScreen,
  ReportScreen,
  StylesScreen,
  Live13fScreen,
} from "./components/MbtiScreens";
import { MbtiShareView } from "./components/MbtiShareView";
import { GuruMatchView } from "./components/GuruMatchView";
import { ConsensusView, StockSearchView } from "./components/DataromaViews";
import { HomeView, GuruDexGrid } from "./components/GuruDex";
import { RankingView } from "./components/RankingView";
import { SeasonView } from "./components/SeasonView";
import { GuruDetailV4, StockHistoryView } from "./components/GuruDetailV4";
import { AppShell } from "./components/AppShell";
import { calculateType, TYPES } from "./data/mbtiData";
import { supabase, isSupabaseConfigured, fallbackAuth } from "./utils/supabase";
import { useGuruDataset } from "./lib/dataSource";
import { useRoute, navigate } from "./lib/router";
import { useDocumentMeta } from "./lib/useDocumentMeta";
import { analyticsPath, analyticsRoute, beforeSendAnalytics } from "./lib/analytics";
import { normalizeTypeCode } from "./lib/mbtiShare";

// v8: 안내 페이지(텍스트 위주)는 처음 열 때만 불러온다 — 메인 번들 크기 유지
const GuidePage = lazy(() => import("./components/InfoPages").then((m) => ({ default: m.GuidePage })));
const PrivacyPage = lazy(() => import("./components/InfoPages").then((m) => ({ default: m.PrivacyPage })));
const UnsubscribePage = lazy(() => import("./components/UnsubscribePage").then((m) => ({ default: m.UnsubscribePage })));
const KoreaFundsView = lazy(() => import("./components/KoreaFundsView").then((m) => ({ default: m.KoreaFundsView })));
const ServiceAboutPage = lazy(() => import("./components/InfoPages").then((m) => ({ default: m.ServiceAboutPage })));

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
      .then(() => localStorage.removeItem("guru_mbti_temp_result"));
  } else {
    fallbackAuth.updateProfileMbti(code);
  }
}

/** 저장된 4축 점수 (유형과 맞을 때만 사용 — 다르면 리포트가 유형 기준 추정치로 표시) */
function savedScores(code) {
  try {
    const sc = JSON.parse(localStorage.getItem("guru_mbti_scores") || "null");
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
  useDocumentMeta(route, data); // v10: 화면마다 제목·설명·대표 주소
  const [answers, setAnswers] = useState(null);
  const [resultCode, setResultCode] = useState(
    () => localStorage.getItem("guru_mbti_result") || localStorage.getItem("guru_mbti_temp_result") || null,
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
      const cached = localStorage.getItem("guru_mbti_temp_result");
      if (loggedInUser && cached) {
        saveProfileMbti(loggedInUser, cached);
        goMbti("report");
      }
    };
    supabase.auth.getSession().then(({ data: { session } }) => {
      setUser(session?.user ?? null);
      syncCachedResult(session?.user);
    });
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
    localStorage.setItem("guru_mbti_temp_result", calculated.code);
    localStorage.setItem("guru_mbti_result", calculated.code);
    localStorage.setItem("guru_mbti_scores", JSON.stringify(calculated.scores)); // v7: 4축 스탯 바를 새로고침 후에도 유지
    if (user) {
      saveProfileMbti(user, calculated.code);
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
    if (isSupabaseConfigured) await supabase.auth.signOut();
    else await fallbackAuth.signOut();
    localStorage.removeItem("guru_mbti_temp_result");
    setUser(null);
    navigate("home");
  }

  function restart() {
    setAnswers(null);
    setResultCode(null);
    localStorage.removeItem("guru_mbti_temp_result");
    localStorage.removeItem("guru_mbti_result");
    localStorage.removeItem("guru_mbti_scores");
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
        return <TestScreen onComplete={completeTest} onBack={() => goMbti()} theme={BRAND_THEME} />;
      case "result":
        return <ResultScreen result={activeResult} onContinue={() => goMbti("auth")} theme={BRAND_THEME} />;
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
      page = <StockSearchView data={data} query={route.query.q || ""} />;
      break;
    case "stock":
      page = <StockSearchView data={data} ticker={route.params[0]} />;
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
      page = <RankingView key={JSON.stringify(route.query)} data={data} initialTab={route.query.tab || "latest"} initialStyle={route.query.style || "all"} />;
      break;
    case "season":
      page = <SeasonView data={data} />;
      break;
    case "guru":
      page =
        route.params[1] === "stock" && route.params[2] ? (
          <StockHistoryView key={route.path} data={data} guruId={route.params[0]} ticker={route.params[2]} />
        ) : (
          <GuruDetailV4 key={route.params[0]} data={data} guruId={route.params[0]} />
        );
      break;
    case "feed":
      page = <Live13fScreen theme={BRAND_THEME} />;
      break;
    case "mbti":
      page = renderMbti(route.params[0]);
      break;
    case "match":
      // v14: 내 종목으로 닮은 구루 찾기. /match/<거장 id> 는 공유받은 결과(배너) + 같은 도구
      page = <GuruMatchView key={route.params[0] || "match"} data={data} sharedGuruId={route.params[0] || null} />;
      break;
    case "styles":
      page = <StylesScreen theme={BRAND_THEME} />;
      break;
    case "korea-funds": // v14: 국민연금·한국투자공사 미국주식
      page = <KoreaFundsView data={data} />;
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
    default:
      page = <HomeView data={data} savedMbti={resultCode} />;
  }

  return (
    <>
      <AppShell theme={BRAND_THEME} route={route} user={user} onLogOut={handleLogOut} savedMbti={resultCode}>
        <Suspense fallback={<div className="min-h-[50vh]" aria-busy="true" />}>{page}</Suspense>
      </AppShell>
      {/* v8: Vercel Web Analytics — X 등 유입 경로·인기 페이지 추적 (쿠키 없음). v10: 실제 경로 기준 */}
      <Analytics route={analyticsRoute(route)} path={analyticsPath(route)} beforeSend={beforeSendAnalytics} />
    </>
  );
}

export default App;
