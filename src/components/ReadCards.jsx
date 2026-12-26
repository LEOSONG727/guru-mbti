// v28 읽을거리로 가는 카드 (홈·거장·종목 화면)
import React from 'react';
import { ARTICLES, HOME_PICKS, READ_PATH, articlePath, findArticle } from '../data/articles/index.js';

export function ArticleRow({ article, level = 'h3' }) {
  return (
    <a href={articlePath(article.slug)} className="block px-4 md:px-5 py-3.5 border-b border-dashed border-zinc-300 last:border-0 hover:bg-arcade-cream">
      <span className="inline-block text-[11px] font-extrabold px-1.5 py-0.5 rounded border border-arcade-ink bg-arcade-cream text-zinc-800">{article.tag}</span>
      {React.createElement(level, { className: 'mt-1.5 text-[15px] md:text-[16px] font-black text-zinc-900 leading-snug break-keep [text-wrap:balance]' }, article.title)}
      <span className="mt-1 block text-[13px] text-zinc-600 leading-relaxed break-keep">{article.desc}</span>
    </a>
  );
}

/** list 가 비면 아무것도 그리지 않는다 */
export function ReadCards({ list, title, testId = 'read-cards' }) {
  if (!list?.length) return null;
  return (
    <section className="arcade-card overflow-hidden" data-testid={testId}>
      <div className="arcade-subbar">
        <h2 className="text-[15.5px] font-black text-zinc-900">{title}</h2>
        <a href={READ_PATH} className="text-[12px] font-bold text-zinc-600 hover:text-zinc-900 shrink-0 whitespace-nowrap">
          읽을거리 {ARTICLES.length}편 →
        </a>
      </div>
      {list.map((a) => (
        <ArticleRow key={a.slug} article={a} />
      ))}
    </section>
  );
}

export const HomeReads = () => <ReadCards list={HOME_PICKS.map(findArticle)} title="공시로 확인한 이야기" testId="home-reads" />;
