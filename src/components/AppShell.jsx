// 상단 네비게이션 셸: 구루 데이터 탐색이 메인, MBTI 테스트는 강조 탭/버튼으로 배치
import React from 'react';
import { Icon } from './ui.jsx';
import { navigate } from '../lib/router.js';

const NAV = [
  { key: 'consensus', label: '컨센서스', icon: 'bar-chart', match: ['consensus'] },
  { key: 'search', label: '종목 검색', icon: 'search', match: ['search', 'stock'] },
  { key: 'gurus', label: '구루', icon: 'users', match: ['gurus', 'guru'] },
  { key: 'feed', label: '13F 피드', icon: 'list', match: ['feed'] },
];

export function AppShell({ theme, route, user, onLogOut, savedMbti, children }) {
  const isMbti = route.name === 'mbti' || route.name === 'styles';
  const goMbti = () => navigate('mbti', savedMbti ? ['result'] : []);

  return (
    <div className="min-h-screen w-full flex flex-col bg-slate-50 font-sans" style={{ color: theme.textStrong }}>
      <header className="sticky top-0 z-40 backdrop-blur-md border-b bg-white/95 border-slate-200">
        <div className="max-w-[1150px] mx-auto px-4 md:px-6 h-[60px] md:h-[64px] flex items-center justify-between gap-4">
          <button onClick={() => navigate('consensus')} className="flex items-center gap-2.5 active:scale-[0.98] transition-transform shrink-0">
            <div className="w-8 h-8 rounded-xl flex items-center justify-center" style={{ background: `linear-gradient(135deg, ${theme.accent}, ${theme.accent2})` }}>
              <span className="text-white text-[15px]">🧬</span>
            </div>
            <span className="text-[17px] md:text-[18px] font-black tracking-tight">GURU DNA</span>
          </button>

          <nav className="hidden md:flex items-center gap-1 text-[13.5px] font-bold text-slate-500" aria-label="주요 메뉴">
            {NAV.map((n) => {
              const active = n.match.includes(route.name);
              return (
                <button
                  key={n.key}
                  onClick={() => navigate(n.key)}
                  aria-current={active ? 'page' : undefined}
                  className={`flex items-center gap-1.5 h-9 px-3.5 rounded-xl transition ${active ? 'bg-indigo-50 text-indigo-700' : 'hover:text-slate-800 hover:bg-slate-50'}`}
                >
                  <Icon name={n.icon} size={14} />
                  {n.label}
                </button>
              );
            })}
          </nav>

          <div className="flex items-center gap-2 md:gap-3 shrink-0">
            <button
              onClick={goMbti}
              className={`h-9 px-3.5 rounded-xl text-[12.5px] font-extrabold transition-all active:scale-[0.98] flex items-center gap-1.5 ${
                isMbti ? 'ring-2 ring-offset-1 ring-indigo-300' : ''
              } text-white shadow-sm hover:shadow`}
              style={{ background: `linear-gradient(135deg, ${theme.accent}, ${theme.accent2})` }}
            >
              <span>🧬</span>
              <span>{savedMbti ? `내 유형 ${savedMbti}` : '투자성향 테스트'}</span>
            </button>
            {user && (
              <button onClick={onLogOut} className="hidden sm:flex text-[12px] font-bold text-slate-400 hover:text-slate-600 items-center gap-1" title={user.email}>
                <Icon name="log-out" size={13} />
                <span>로그아웃</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* 모바일 하위 네비 */}
      <nav className="md:hidden sticky top-[60px] z-30 bg-white/95 backdrop-blur-md border-b border-slate-200 px-3 py-2 flex gap-1.5 overflow-x-auto text-[12.5px] font-bold" aria-label="주요 메뉴">
        {NAV.map((n) => {
          const active = n.match.includes(route.name);
          return (
            <button
              key={n.key}
              onClick={() => navigate(n.key)}
              className={`shrink-0 flex items-center gap-1 px-3 h-8 rounded-xl transition ${active ? 'bg-indigo-50 text-indigo-700' : 'text-slate-500'}`}
            >
              <Icon name={n.icon} size={13} />
              {n.label}
            </button>
          );
        })}
      </nav>

      <main className="flex-1 w-full">{children}</main>

      <footer className="py-10 border-t bg-white border-slate-200">
        <div className="max-w-[1150px] mx-auto px-6 flex flex-col md:flex-row md:items-center justify-between text-[11.5px] gap-4 text-slate-500">
          <div className="space-y-1">
            <b>© 2026 GURU DNA Lab.</b>
            <p>데이터 출처: 미국 SEC EDGAR 공식 13F-HR 공시 (CUSIP→티커 변환: OpenFIGI). 13F는 분기 종료 후 최대 45일 뒤 공시되며 미국 상장 롱 포지션·옵션만 포함합니다.</p>
            <p>본 서비스는 정보 제공 목적이며 특정 종목의 매매를 권유하는 투자 조언이 아닙니다.</p>
          </div>
          <div className="flex gap-4 font-bold shrink-0">
            <button onClick={() => navigate('about')} className="hover:text-slate-800">서비스 소개</button>
            <button onClick={() => navigate('styles')} className="hover:text-slate-800">16가지 투자성향</button>
          </div>
        </div>
      </footer>
    </div>
  );
}
