// 상단 네비게이션 셸 (v16 13F ARCADE): 핵심 탐색 허브 + 퀴즈·START CTA + 전체 디렉토리 푸터
import React from 'react';
import { Icon } from './ui.jsx';
import { navigate, buildPath } from '../lib/router.js';
import { CONTACT_EMAIL } from '../lib/site.js';
import { newYearPhase } from '../lib/newYear.js';
import { todayKst } from '../lib/season.js';

const NAV = [
  { key: 'home', label: '홈', icon: 'home', match: ['home'] },
  { key: 'gurus', label: '구루 도감', icon: 'users', match: ['gurus', 'guru'] },
  { key: 'read', label: '읽을거리', icon: 'book-open', match: ['read'] },
  { key: 'timemachine', label: '타임머신', icon: 'clock', match: ['timemachine'] },
  { key: 'predict', label: '예측', icon: 'crown', match: ['predict'] },
  { key: 'radar', label: '레이더', icon: 'crosshair', match: ['radar'] },
  { key: 'ranking', label: '순위', icon: 'trophy', match: ['ranking'] },
  { key: 'consensus', label: '컨센서스', icon: 'bar-chart', match: ['consensus', 'themes', 'season', 'feed', 'quarters'] },
  { key: 'vs', label: 'VS 대결', icon: 'scale', match: ['vs'] },
  { key: 'match', label: '내 종목', icon: 'target', match: ['match', 'search', 'stock'] },
];

export function AppShell({ theme, route = { name: 'home' }, user, onLogOut, savedMbti, children }) {
  const isMbti = route.name === 'mbti' || route.name === 'styles' || route.name === 'duo';
  const isQuiz = route.name === 'quiz';
  const goMbti = () => navigate('mbti', savedMbti ? ['result'] : []);

  return (
    <div className="min-h-screen w-full flex flex-col font-sans" style={{ color: theme?.textStrong || '#18181B' }}>
      <header className="sticky top-0 z-40 bg-[#F6F2E9]/95 backdrop-blur-sm border-b-2 border-arcade-ink">
        <div className="max-w-[1150px] mx-auto px-4 md:px-6 h-[62px] md:h-[68px] flex items-center justify-between gap-2 md:gap-3">
          <a href="/" className="flex items-center gap-2.5 shrink-0" aria-label="13F ARCADE 홈">
            <span className="w-9 h-9 rounded-md bg-arcade-ink flex items-center justify-center" style={{ boxShadow: '2px 2px 0 #E11D48' }}>
              <span className="font-arcade text-[11px] text-arcade-gold leading-none">13F</span>
            </span>
            <span className="flex flex-col items-start leading-none gap-1">
              <span className="font-arcade text-[15px] md:text-[17px] text-zinc-900">13F ARCADE</span>
              <span className="flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-arcade-rose arcade-blink" aria-hidden="true" />
                <span className="font-arcade text-[9px] text-zinc-600">SEC LIVE</span>
              </span>
            </span>
          </a>

          <nav className="hidden md:flex items-center gap-1 lg:gap-1.5 min-w-0 overflow-x-auto no-scrollbar text-[13px] font-extrabold" aria-label="주요 메뉴">
            {NAV.map((n) => {
              const active = n.match.includes(route.name);
              return (
                <a
                  key={n.key}
                  href={buildPath(n.key)}
                  aria-current={active ? 'page' : undefined}
                  className={`flex items-center gap-1.5 h-9 px-2 lg:px-2.5 rounded-lg border-2 whitespace-nowrap transition ${
                    active
                      ? 'bg-arcade-ink border-arcade-ink text-arcade-gold'
                      : 'border-transparent text-zinc-700 hover:text-zinc-900 hover:border-arcade-ink hover:bg-white'
                  }`}
                >
                  <span>{n.label}</span>
                </a>
              );
            })}
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <a
              href={buildPath('quiz')}
              aria-current={isQuiz ? 'page' : undefined}
              className={`arcade-btn h-10 px-2.5 sm:px-3 text-[12px] whitespace-nowrap ${
                isQuiz ? 'bg-arcade-ink text-arcade-gold' : 'bg-arcade-gold text-zinc-900'
              }`}
              aria-label="30초 구루 퀴즈"
            >
              <Icon name="zap" size={14} />
              <span className="font-arcade text-[10px] hidden sm:inline">QUIZ</span>
              <span>퀴즈</span>
            </a>
            <button
              type="button"
              onClick={goMbti}
              aria-pressed={isMbti}
              className="arcade-btn h-10 px-3 bg-arcade-rose text-white text-[12.5px] whitespace-nowrap"
              aria-label={savedMbti ? `내 유형 ${savedMbti}` : '내 구루 찾기 (MBTI)'}
            >
              <span className="font-arcade text-[11px]">{savedMbti ? savedMbti : 'START'}</span>
              <span className="hidden lg:inline">{savedMbti ? '내 구루 보기' : 'MBTI'}</span>
              <span className="lg:hidden">{savedMbti ? '' : 'MBTI'}</span>
            </button>
            {user && (
              <button type="button" onClick={onLogOut} className="hidden sm:flex text-[12px] font-bold text-zinc-600 hover:text-zinc-900 items-center gap-1" title={user.email}>
                <Icon name="log-out" size={13} />
                <span>로그아웃</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* 모바일 하위 네비 */}
      <nav className="md:hidden sticky top-[62px] z-30 bg-[#F6F2E9]/95 backdrop-blur-sm border-b-2 border-arcade-ink px-3 py-2 flex gap-1.5 overflow-x-auto no-scrollbar text-[12.5px] font-extrabold" aria-label="모바일 주요 메뉴">
        {NAV.map((n) => {
          const active = n.match.includes(route.name);
          return (
            <a
              key={n.key}
              href={buildPath(n.key)}
              aria-current={active ? 'page' : undefined}
              className={`shrink-0 flex items-center gap-1 px-3 h-8 rounded-lg border-2 ${
                active ? 'bg-arcade-ink border-arcade-ink text-arcade-gold' : 'border-transparent text-zinc-700 bg-white/70'
              }`}
            >
              <Icon name={n.icon} size={13} />
              <span>{n.label}</span>
            </a>
          );
        })}
      </nav>

      <main className="flex-1 w-full">{children}</main>

      <footer className="py-10 border-t-2 border-arcade-ink bg-arcade-cream">
        <div className="max-w-[1150px] mx-auto px-4 md:px-6 space-y-6 text-[12px] text-zinc-600">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
            <div className="md:col-span-5 space-y-2">
              <div className="inline-flex items-center gap-2">
                <span className="font-arcade text-[11px] bg-arcade-ink text-arcade-gold px-2 py-0.5 rounded">13F ARCADE</span>
                <b className="text-[12.5px] font-black text-zinc-900">월가 거장 13F 데이터 · 투자 DNA</b>
              </div>
              <p className="leading-relaxed break-keep">
                데이터 출처: 미국 SEC EDGAR 공식 13F-HR 공시 (CUSIP→티커 변환: OpenFIGI). 13F는 분기 종료 후 최대 45일 뒤 공시되며 미국 상장 롱 포지션·옵션만 포함합니다.
              </p>
              <p className="leading-relaxed break-keep">
                본 서비스는 정보 제공 목적이며 특정 종목의 매매를 권유하는 투자 조언이 아닙니다.
              </p>
              {CONTACT_EMAIL ? (
                <p>
                  문의: <a href={`mailto:${CONTACT_EMAIL}`} className="underline hover:text-zinc-900">{CONTACT_EMAIL}</a>
                </p>
              ) : null}
            </div>

            <nav className="md:col-span-7 grid grid-cols-2 sm:grid-cols-3 gap-4" aria-label="전체 허브 디렉토리">
              <div className="space-y-2">
                <div className="font-arcade text-[10px] text-zinc-500">13F HUBS</div>
                <ul className="space-y-1.5 font-bold text-zinc-700">
                  <li><a href="/radar" className="hover:text-zinc-900 hover:underline">할인주·옵션 레이더</a></li>
                  <li><a href="/ranking" className="hover:text-zinc-900 hover:underline">거장 수익률·규모 순위</a></li>
                  <li><a href="/consensus" className="hover:text-zinc-900 hover:underline">거장 컨센서스</a></li>
                  <li><a href="/themes" className="hover:text-zinc-900 hover:underline">테마별 월가 픽</a></li>
                  <li><a href="/season" className="hover:text-zinc-900 hover:underline">공시 시즌 캘린더</a></li>
                  <li><a href="/feed" className="hover:text-zinc-900 hover:underline">13F 매매 피드</a></li>
                  <li><a href="/quarters" className="hover:text-zinc-900 hover:underline">분기 기록실</a></li>
                </ul>
              </div>

              <div className="space-y-2">
                <div className="font-arcade text-[10px] text-zinc-500">ARCADE TOOLS</div>
                <ul className="space-y-1.5 font-bold text-zinc-700">
                  {newYearPhase(todayKst()) === 'on' && <li><a href="/newyear" className="hover:text-zinc-900 hover:underline">2027 새해 투자 카드</a></li>}
                  <li><a href="/duo" className="hover:text-zinc-900 hover:underline">투자 MBTI 궁합</a></li>
                  <li><a href="/predict" className="hover:text-zinc-900 hover:underline">13F 예측 게임</a></li>
                  <li><a href="/timemachine" className="hover:text-zinc-900 hover:underline">따라사기 타임머신</a></li>
                  <li><a href="/vs" className="hover:text-zinc-900 hover:underline">구루 VS 구루 대결</a></li>
                  <li><a href="/match" className="hover:text-zinc-900 hover:underline">내 종목 팩폭 심사·닮은 구루</a></li>
                  <li><a href="/search" className="hover:text-zinc-900 hover:underline">종목 역검색</a></li>
                  <li><a href="/korea-funds" className="hover:text-zinc-900 hover:underline">국민연금·KIC 미국주식</a></li>
                  <li><a href="/seohak" className="hover:text-zinc-900 hover:underline">서학개미 vs 구루</a></li>
                  <li><a href="/quiz" className="hover:text-zinc-900 hover:underline">30초 구루 퀴즈</a></li>
                  <li><a href="/styles" className="hover:text-zinc-900 hover:underline">16가지 투자성향</a></li>
                </ul>
              </div>

              <div className="space-y-2">
                <div className="font-arcade text-[10px] text-zinc-500">GUIDE &amp; POLICY</div>
                <ul className="space-y-1.5 font-bold text-zinc-700">
                  <li><a href="/read" className="hover:text-zinc-900 hover:underline">읽을거리</a></li>
                  <li><a href="/guide" className="hover:text-zinc-900 hover:underline">13F 공시 가이드</a></li>
                  <li><a href="/about" className="hover:text-zinc-900 hover:underline">서비스 소개</a></li>
                  <li><a href="/privacy" className="text-zinc-900 hover:underline">개인정보처리방침 · 면책 조항</a></li>
                </ul>
              </div>
            </nav>
          </div>
          <div className="pt-4 border-t border-zinc-300 flex flex-wrap items-center justify-between gap-2 text-[11px] font-bold text-zinc-500">
            <span className="font-arcade text-[10px] text-zinc-700">© {new Date().getFullYear()} 13F ARCADE</span>
            <span>SEC EDGAR 13F-HR · MARKET DATA FOR INFORMATION ONLY</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
