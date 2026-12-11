import React, { useState, useEffect } from "react";
import {
  LandingScreen,
  TestScreen,
  ResultScreen,
  AuthScreen,
  ReportScreen,
  AboutScreen,
  StylesScreen,
  Live13fScreen,
} from "./components/MbtiScreens";
import { ConsensusView, StockSearchView, GuruDirectoryView, GuruDetailView } from "./components/DataromaViews";
import { AppShell } from "./components/AppShell";
import { calculateType, TYPES } from "./data/mbtiData";
import { supabase, isSupabaseConfigured, fallbackAuth } from "./utils/supabase";
import { useGuruDataset } from "./lib/dataSource";
import { useHashRoute, navigate } from "./lib/router";

// Brand theme: Premium Fintech Indigo & Deep Slate
const BRAND_THEME = {
  name: "Indigo",
  bg: "#F9FAFB",
  bg2: "#E2E8F0",
  surface: "#FFFFFF",
  accent: "#4F46E5",
  accent2: "#7C3AED",
  accentSoft: "#EEF2FF",
  accent2Soft: "#F5F3FF",
  accentLite: "#818CF8",
  textStrong: "#1F2937",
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

function App() {
  const route = useHashRoute();
  const data = useGuruDataset();
  const [answers, setAnswers] = useState(null);
  const [resultCode, setResultCode] = useState(
    () => localStorage.getItem("guru_mbti_result") || localStorage.getItem("guru_mbti_temp_result") || null,
  );
  const [user, setUser] = useState(null);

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
    navigate("consensus");
  }

  function restart() {
    setAnswers(null);
    setResultCode(null);
    localStorage.removeItem("guru_mbti_temp_result");
    localStorage.removeItem("guru_mbti_result");
    goMbti();
  }

  const activeResult =
    !answers && resultCode && TYPES[resultCode]
      ? { code: resultCode, scores: {}, ...TYPES[resultCode] }
      : calculateType(answers || Array(12).fill("a"));

  function renderMbti(step) {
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
    case "search":
      page = <StockSearchView data={data} query={route.query.q || ""} />;
      break;
    case "stock":
      page = <StockSearchView data={data} ticker={route.params[0]} />;
      break;
    case "gurus":
      page = <GuruDirectoryView data={data} mbtiFilter={route.query.mbti || ""} />;
      break;
    case "guru":
      page = <GuruDetailView key={route.params[0]} data={data} guruId={route.params[0]} />;
      break;
    case "feed":
      page = <Live13fScreen theme={BRAND_THEME} />;
      break;
    case "mbti":
      page = renderMbti(route.params[0]);
      break;
    case "styles":
      page = <StylesScreen theme={BRAND_THEME} />;
      break;
    case "about":
      page = <AboutScreen theme={BRAND_THEME} onStart={() => goMbti("test")} />;
      break;
    default:
      page = <ConsensusView data={data} theme={BRAND_THEME} savedMbti={resultCode} />;
  }

  return (
    <AppShell theme={BRAND_THEME} route={route} user={user} onLogOut={handleLogOut} savedMbti={resultCode}>
      {page}
    </AppShell>
  );
}

export default App;
