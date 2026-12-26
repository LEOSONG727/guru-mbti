// v30: 없는 주소. 전에는 홈 화면을 보여 줘서 검색 로봇이 '내용이 같은 페이지'로 봤다
import React from 'react';
import { HomeReads } from './ReadCards.jsx';

export function NotFoundView() {
  return (
    <div className="w-full max-w-[760px] mx-auto px-4 py-10 md:py-14 space-y-6">
      <section className="arcade-card p-8 text-center space-y-4" data-testid="not-found">
        <p className="font-arcade text-[15px] text-arcade-rose">404 · GAME OVER</p>
        <h1 className="text-[22px] md:text-[26px] font-black text-zinc-900 break-keep">찾으시는 페이지가 없어요</h1>
        <p className="text-[14px] text-zinc-600 break-keep">주소가 바뀌었거나 잘못 입력된 것 같아요. 아래에서 다시 시작해 보세요.</p>
        <div className="flex flex-wrap justify-center gap-2.5">
          <a href="/" className="arcade-btn h-11 px-4 bg-arcade-gold text-zinc-900 text-[13.5px]">홈으로</a>
          <a href="/gurus" className="arcade-btn h-11 px-4 bg-white text-zinc-900 text-[13.5px]">구루 도감</a>
          <a href="/search" className="arcade-btn h-11 px-4 bg-white text-zinc-900 text-[13.5px]">종목 검색</a>
        </div>
      </section>
      <HomeReads />
    </div>
  );
}
