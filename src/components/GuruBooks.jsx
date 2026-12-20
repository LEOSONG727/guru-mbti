// v8: 구루 상세 하단 "이 거장의 필독서" 제휴 슬롯
// affiliateUrl 이 채워진 책만 보이고, 하나라도 보이면 공정위 필수 문구가 자동으로 함께 나온다.
import React from 'react';
import { Icon } from './ui.jsx';
import { COUPANG_DISCLOSURE, GENERIC_AFFILIATE_DISCLOSURE, GURU_BOOKS, affiliateProvider, visibleGuruBooks } from '../data/guruBooks.js';

export function GuruBooks({ guruId, guruName, books = GURU_BOOKS }) {
  const list = visibleGuruBooks(guruId, books);
  if (!list.length) return null;
  const hasCoupang = list.some((b) => affiliateProvider(b.affiliateUrl).key === 'coupang');
  const disclosureText = hasCoupang ? COUPANG_DISCLOSURE : GENERIC_AFFILIATE_DISCLOSURE;
  return (
    <section className="arcade-card overflow-hidden" aria-labelledby="guru-books-title" data-testid="guru-books">
      <div className="flex items-center gap-2 px-5 h-11 border-b-2 border-arcade-ink bg-arcade-gold">
        <Icon name="book-open" size={15} />
        <span className="font-arcade text-[11px] text-zinc-800">BONUS ITEM</span>
        <h2 id="guru-books-title" className="text-[14px] font-black text-zinc-900">이 거장의 필독서</h2>
      </div>
      <ul className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-4 md:p-5">
        {list.map((b) => {
          const provider = affiliateProvider(b.affiliateUrl);
          return (
            <li key={b.title} className="arcade-inset p-4 flex flex-col gap-2 min-w-0">
              <div className="min-w-0">
                <h3 className="text-[15px] font-black text-zinc-900 leading-snug break-keep">{b.title}</h3>
                <p className="text-[12px] font-semibold text-zinc-600 break-words">
                  {b.author}
                  {b.originalTitle && b.originalTitle !== b.title ? ` · 원제 ${b.originalTitle}` : ''}
                </p>
              </div>
              <p className="text-[13px] leading-relaxed text-zinc-700 flex-1 break-keep">{b.reason}</p>
              <a
                href={b.affiliateUrl}
                target="_blank"
                rel="sponsored noopener noreferrer"
                className="arcade-btn self-start h-9 px-3 bg-arcade-rose text-white text-[12.5px]"
                aria-label={`${b.title} ${provider.label} (새 창)`}
              >
                {provider.label} <Icon name="external-link" size={13} />
              </a>
            </li>
          );
        })}
      </ul>
      <p className="px-5 pb-4 text-[11.5px] leading-relaxed text-zinc-600 break-keep" data-testid="coupang-disclosure">
        {disclosureText}
        {guruName ? <span className="sr-only"> ({guruName} 관련 도서)</span> : null}
      </p>
    </section>
  );
}
