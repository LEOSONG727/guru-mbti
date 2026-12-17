// 상단 네비게이션 셸 (v5 13F ARCADE): 구루 데이터 탐색이 메인, MBTI는 START 버튼으로 강조
import React from 'react';
import { Icon } from './ui.jsx';
import { navigate, buildPath } from '../lib/router.js';
import { CONTACT_EMAIL } from '../lib/site.js';

const NAV = [
  { key: 'home', label: '홈', icon: 'home', match: ['home'] },
  { key: 'gurus', label: '구루 도감', icon: 'users', match: ['gurus', 'guru'] },
  { key: 'ranking', label: '전체 순위', arcade: 'RANKING', icon: 'trophy', match: ['ranking'] },
  { key: 'consensus', label: '컨센서스', icon: 'bar-chart', match: ['consensus'] },
  { key: 'season', label: '공시 시즌', icon: 'calendar', match: ['season'] },
  { key: 'search', label: '종목 검색', icon: 'search', match: ['search', 'stock'] },
  { key: 'feed', label: '13F 피드', icon: 'list', match: ['feed'] },
  { key: 'match', label: '닮은 구루', icon: 'target', match: ['match'] }, // v14 내 종목으로 닮은 구루 찾기
];

export function AppShell({ theme, route, user, onLogOut, savedMbti, children }) {
  const isMbti = route.name === 'mbti' || route.name === 'styles';
  const goMbti = () => navigate('mbti', savedMbti ? ['result'] : []);

  return (
    <div className="min-h-screen w-full flex flex-col font-sans" style={{ color: theme.textStrong }}>
      <header className="sticky top-0 z-40 bg-[#F6F2E9]/95 backdrop-blur-sm border-b-2 border-[#18181B]">
        <div className="max-w-[1150px] mx-auto px-4 md:px-6 h-[62px] md:h-[68px] flex items-center justify-between gap-3">
          <a href="/" className="flex items-center gap-2.5 shrink-0" aria-label="13F ARCADE 홈">
            <span className="w-9 h-9 rounded-md bg-[#18181B] flex items-center justify-center" style={{ boxShadow: '2px 2px 0 #F43F5E' }}>
              <span className="font-arcade text-[11px] text-[#FDE68A] leading-none">13F</span>
            </span>
            <span className="flex flex-col items-start leading-none gap-1">
              <span className="font-arcade text-[15px] md:text-[17px] text-zinc-900">13F ARCADE</span>
              <span className="flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-[#F43F5E] arcade-blink" aria-hidden="true" />
                <span className="font-arcade text-[9px] text-zinc-600">SEC LIVE</span>
              </span>
            </span>
          </a>

          <nav className="hidden md:flex items-center gap-1 2xl:gap-2 min-w-0 overflow-x-auto no-scrollbar text-[13px] font-extrabold" aria-label="주요 메뉴">
            {NAV.map((n) => {
              const active = n.match.includes(route.name);
              return (
                <a
                  key={n.key}
                  href={buildPath(n.key)}
                  aria-current={active ? 'page' : undefined}
                  className={`flex items-center gap-1.5 h-9 px-2 2xl:px-3 rounded-lg border-2 whitespace-nowrap transition ${active ? 'bg-[#FDE68A] border-[#18181B] text-zinc-900' : 'border-transparent text-zinc-600 hover:text-zinc-900 hover:border-[#18181B]'}`}
                >
                  <Icon name={n.icon} size={14} />
                  {n.arcade && <span className="font-arcade text-[11px]">{n.arcade}</span>}
                  {/* v14: 메뉴가 8개라 (전체 순위) 보조 글자·넓은 여백은 아주 넓은 화면에서만 */}
                  {n.arcade ? <span className="hidden 2xl:inline">({n.label})</span> : n.label}
                </a>
              );
            })}
          </nav>

          <div className="flex items-center gap-2 md:gap-3 shrink-0">
            <button onClick={goMbti} aria-pressed={isMbti} className="arcade-btn h-10 px-3 bg-[#E11D48] text-white text-[12.5px]" aria-label={savedMbti ? `내 유형 ${savedMbti}` : '내 구루 찾기 (MBTI)'}>
              <span className="font-arcade text-[11px]">{savedMbti ? savedMbti : 'START'}</span>
              <span className="hidden sm:inline">{savedMbti ? '내 구루 보기' : '내 구루 찾기 (MBTI)'}</span>
              <span className="sm:hidden">{savedMbti ? '' : 'MBTI'}</span>
            </button>
            {user && (
              <button onClick={onLogOut} className="hidden sm:flex text-[12px] font-bold text-zinc-500 hover:text-zinc-800 items-center gap-1" title={user.email}>
                <Icon name="log-out" size={13} />
                <span>로그아웃</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* 모바일 하위 네비 */}
      <nav className="md:hidden sticky top-[62px] z-30 bg-[#F6F2E9]/95 backdrop-blur-sm border-b-2 border-[#18181B] px-3 py-2 flex gap-1.5 overflow-x-auto no-scrollbar text-[12.5px] font-extrabold" aria-label="주요 메뉴">
        {NAV.map((n) => {
          const active = n.match.includes(route.name);
          return (
            <a
              key={n.key}
              href={buildPath(n.key)}
              aria-current={active ? 'page' : undefined}
              className={`shrink-0 flex items-center gap-1 px-3 h-8 rounded-lg border-2 ${active ? 'bg-[#FDE68A] border-[#18181B] text-zinc-900' : 'border-transparent text-zinc-600'}`}
            >
              <Icon name={n.icon} size={13} />
              {n.arcade && <span className="font-arcade text-[10.5px]">{n.arcade}</span>}
              {n.arcade ? null : n.label}
            </a>
          );
        })}
      </nav>

      <main className="flex-1 w-full">{children}</main>

      <footer className="py-10 border-t-2 border-[#18181B] bg-[#FBF8F1]">
        <div className="max-w-[1150px] mx-auto px-6 flex flex-col md:flex-row md:items-center justify-between text-[11.5px] gap-4 text-zinc-600">
          <div className="space-y-1">
            <b className="font-arcade text-[11px] text-zinc-900">© 2026 13F ARCADE · 구루 도감</b>
            <p>데이터 출처: 미국 SEC EDGAR 공식 13F-HR 공시 (CUSIP→티커 변환: OpenFIGI). 13F는 분기 종료 후 최대 45일 뒤 공시되며 미국 상장 롱 포지션·옵션만 포함합니다.</p>
            <p>본 서비스는 정보 제공 목적이며 특정 종목의 매매를 권유하는 투자 조언이 아닙니다.</p>
            {CONTACT_EMAIL ? (
              <p>
                문의: <a href={`mailto:${CONTACT_EMAIL}`} className="underline hover:text-zinc-900">{CONTACT_EMAIL}</a>
              </p>
            ) : null}
          </div>
          <nav className="flex flex-wrap gap-x-4 gap-y-2 font-bold shrink-0" aria-label="안내 페이지">
            <a href="/guide" className="hover:text-zinc-900">13F 공시 가이드</a>
            <a href="/about" className="hover:text-zinc-900">서비스 소개</a>
            <a href="/privacy" className="text-zinc-900 hover:underline">개인정보처리방침 · 면책 조항</a>
            <a href="/styles" className="hover:text-zinc-900">16가지 투자성향</a>
          </nav>
        </div>
      </footer>
    </div>
  );
}
